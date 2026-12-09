/** Osobny prywatny projekt Apps Script. Ustaw BASE_ID, GYMRUN_FOLDER i TAPE_ID w jego właściwościach. */
function installFormaSync() {
  syncFormaCloud();
  if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='syncFormaCloud'))
    ScriptApp.newTrigger('syncFormaCloud').timeBased().everyHours(1).create();
}
function syncFormaCloud() {
  const keys=PropertiesService.getScriptProperties().getProperties();
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss=SpreadsheetApp.openById(keys.BASE_ID);
    const sheet=ss.getSheetByName('Serie GymRun');
    const [header,...stored]=sheet.getDataRange().getValues();
    const columns=header.slice(0,18);
    const freq=new Map(), ids=new Map(), incoming=new Map(), variants=new Map();
    const id=r=>JSON.stringify([r[0],r[1],r[3],String(r[4])]);
    const key=r=>JSON.stringify(r.slice(0,18));
    function record(map,key,value) {
      if(!map.has(key)) map.set(key,new Set());
      map.get(key).add(value);
    }
    for (const raw of stored) {
      if(!raw[0]) continue;
      const r=raw.slice(0,18);
      if(r[0] instanceof Date) r[0]=Utilities.formatDate(r[0],'Europe/Warsaw','yyyy-MM-dd');
      if(r[1] instanceof Date) r[1]=Utilities.formatDate(r[1],'Europe/Warsaw','HH:mm:ss');
      const sig=key(r); freq.set(sig,(freq.get(sig)||0)+1); record(ids,id(r),sig);
    }
    const files=DriveApp.getFolderById(keys.GYMRUN_FOLDER).getFiles();
    let exports=0, latest=0;
    while(files.hasNext()) {
      const file=files.next(), name=file.getName();
      if(!/^GymRun_.*\.csv$/i.test(name)) continue;
      const csv=Utilities.parseCsv(file.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/,''),';');
      if(csv[0]?.[0]!=='Date') continue;
      if(JSON.stringify(csv.shift())!==JSON.stringify(columns)) throw Error('Niezgodne kolumny: '+name);
      exports++; latest=Math.max(latest,+file.getLastUpdated());
      const fileCounts=new Map();
      for(const row of csv) {
        if(row.every(v=>v==='')) continue;
        const d=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(row[0]);
        if(row.length!==18 || !d || !/^\d{2}:\d{2}:\d{2}$/.test(row[1])) throw Error('Niepoprawna seria: '+name);
        row[0]=d[3]+'-'+d[2]+'-'+d[1];
        for(let i=4;i<=8;i++) if(row[i]!=='' && Number.isFinite(Number(row[i].replace(',','.')))) row[i]=Number(row[i].replace(',','.'));
        const sig=key(row), count=(fileCounts.get(sig)||0)+1;
        fileCounts.set(sig,count); record(variants,id(row),sig);
        if(count>(incoming.get(sig)?.count||0)) incoming.set(sig,{row,count,name});
      }
    }
    if(!exports) throw Error('Brak eksportu CSV GymRun w folderze');
    const add=[], conflicts=new Set();
    for(const [sig,item] of incoming) {
      const need=item.count-(freq.get(sig)||0);
      if(need<=0) continue;
      const ident=id(item.row);
      if(variants.get(ident).size>1 || (ids.has(ident) && !ids.get(ident).has(sig))) { conflicts.add(ident); continue; }
      for(let n=0;n<need;n++) add.push([...item.row,item.name]);
    }
    add.sort((a,b)=>a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    const tape=ss.getSheetByName('Obwody');
    const src=SpreadsheetApp.openById(keys.TAPE_ID).getSheetByName('Arkusz2');
    const [sh,...rows]=src.getDataRange().getDisplayValues(), [th,...existing]=tape.getDataRange().getDisplayValues();
    if(JSON.stringify(sh)!==JSON.stringify(th)) throw Error('Niezgodne kolumny obwodów');
    const known=new Map(existing.map(r=>[r[0],r])), extra=[], tapeConflicts=[];
    for(const r of rows.filter(r=>r[0])) {
      if(known.has(r[0])) { if(JSON.stringify(known.get(r[0]))!==JSON.stringify(r)) tapeConflicts.push(r[0]); continue; }
      const values=r.map((v,i)=>i>0&&i<11&&v!==''?Number(v.replace(',','.')):v);
      if(values.some(v=>typeof v==='number'&&!Number.isFinite(v))) throw Error('Niepoprawny obwód');
      extra.push(values); known.set(r[0],r);
    }
    // RAW preserves time strings and treats user notes literally, including a leading equals sign.
    const writes=[[sheet,add],[tape,extra]].filter(([,r])=>r.length);
    for(const [tab,data] of writes) {
      const n=tab.getLastRow()+1, last=n+data.length-1;
      if(last>tab.getMaxRows()) tab.insertRowsAfter(tab.getMaxRows(),last-tab.getMaxRows());
      Sheets.Spreadsheets.Values.update({values:data},keys.BASE_ID,"'"+tab.getName()+"'!A"+n,{valueInputOption:'RAW'});
    }
    const status=ss.getSheetByName('Import GymRun') || ss.insertSheet('Import GymRun');
    status.getRange(1,1,2,6).setValues([['Kontrola w chmurze','Najnowszy CSV','Pliki CSV','Nowe serie','Konflikty serii','Konflikty obwodów'],
      [new Date(),new Date(latest),exports,add.length,conflicts.size,tapeConflicts.length]]);
    status.getRange('A2:B2').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
}
