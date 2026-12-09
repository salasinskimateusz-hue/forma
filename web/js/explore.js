import {DAY, dayKey, esc, fmt, numDate, shortDate} from './util.js';

const metrics = {
  kg:['Masa','kg'], waist:['Talia','cm'], abdomen:['Brzuch','cm'], hip:['Biodra','cm'],
  chest:['Klatka','cm'], arm:['Ramię','cm'], thigh:['Udo','cm'], calf:['Łydka','cm'], neck:['Szyja','cm']
};
const palette=['#4285bd','#c66a24','#00887c','#a26db3'];
function dateOf(s) { return new Date(String(s).slice(0,10)+'T00:00:00'); }
function option(value,label,current) {
  return '<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
}
export function measures(girths,daily) {
  const values = new Map();
  for (const g of girths) values.set(dayKey(dateOf(g.date)),{...g,source:'ręcznie'});
  for (const d of daily) {
    const key=dayKey(d.date);
    values.set(key,{...values.get(key),date:key,kg:d.kg,source:'S400'});
  }
  return [...values.values()].sort((a,b)=>dateOf(a.date)-dateOf(b.date));
}
export function lineSeries(rows,key) {
  return rows.filter(r=>Number(r[key])>0).map(r=>({t:+dateOf(r.date),v:Number(r[key]),source:key==='kg'?r.source:'taśma'}));
}
const empty = text => '<p class="muted fs13">'+text+'</p>';
function plot(lines,bars,start,end,unit) {
  const left=34,right=343,top=14,bottom=116,base=163;
  const x=t=>left+(right-left)*(t-start)/Math.max(DAY,end-start);
  const all=lines.flatMap(l=>l.points.map(p=>p.v));
  const lo=Math.min(...all),hi=Math.max(...all);
  const low=Number.isFinite(lo)?Math.floor(lo-(hi===lo?1:0)):0;
  const high=Number.isFinite(hi)?Math.ceil(hi+(hi===lo?1:0)):1;
  const y=v=>bottom-(v-low)*(bottom-top)/Math.max(.01,high-low);
  const svg=['<svg class="chart" viewBox="0 0 360 184" role="img" aria-label="'+esc(lines.map(l=>l.name).join(', ')+' · '+unit)+'">'];
  for (let i=0;i<3 && all.length;i++) {
    const v=low+(high-low)*i/2;
    svg.push('<path d="M'+left+' '+y(v)+'H'+right+'" class="c-grid"/><text x="0" y="'+(y(v)+4)+'" class="c-lbl">'+fmt(v,1)+'</text>');
  }
  for(const [idx,l] of lines.entries()) {
    let path='',prev=null;
    for(const p of l.points) {
      const px=x(p.t), py=y(p.v);
      path+=(prev!==null && p.t-prev<=45*DAY?'L':'M')+px.toFixed(2)+' '+py.toFixed(2);
      svg.push('<circle cx="'+px+'" cy="'+py+'" r="2.8" fill="'+palette[idx]+'"><title>'+esc(l.name+' · '+numDate(new Date(p.t))+' · '+fmt(p.raw??p.v)+' '+l.unit)+'</title></circle>');
      prev=p.t;
    }
    svg.push('<path d="'+path+'" stroke="'+palette[idx]+'" fill="none" stroke-width="1.8"/>');
  }
  const peak=Math.max(1,...bars.map(b=>b.sets));
  for (const b of bars) {
    const h=b.sets/peak*27;
    svg.push('<rect x="'+(x(b.t)-1)+'" y="'+(base-h)+'" width="2.5" height="'+h+'" fill="var(--outline)"><title>'+esc(numDate(new Date(b.t))+' · '+b.sets+' serii')+'</title></rect>');
  }
  svg.push('<text x="'+left+'" y="181" class="c-lbl">'+numDate(new Date(start))+'</text><text x="'+right+'" text-anchor="end" y="181" class="c-lbl">'+numDate(new Date(end))+'</text></svg>');
  return svg.join('');
}
export function explore(raw,daily,ms,ui,start,end) {
  if (!raw.training?.length && !raw.girths?.length) return '';
  const between=t=>t>=start && t<=end;
  const rows=measures(raw.girths||[],daily).filter(r=>between(+dateOf(r.date)));
  const days=(raw.training||[]).filter(d=>between(+dateOf(d.date)));
  const chosen=ui.series||['kg','waist','abdomen'];
  const controls=Object.entries(metrics).map(([k,[name]])=>'<button class="chip '+(chosen.includes(k)?'tonal':'outline')+'" data-act="series" data-v="'+k+'" aria-pressed="'+chosen.includes(k)+'">'+name+'</button>').join('');
  const series=chosen.map(key=>({key,name:metrics[key][0],unit:metrics[key][1],points:lineSeries(rows,key)}));
  const lines=series.map(l=>({...l,points:l.points.map(p=>({...p,raw:p.v,v:100*(p.v/l.points[0].v-1)}))}));
  const bars=days.map(d=>({t:+dateOf(d.date),sets:d.sets}));
  let out='<section class="card"><h2 class="h-card">Ciało na tle treningów</h2><p class="muted fs13">Zmiana w % od pierwszej wartości każdej wybranej serii. Wybierz do czterech miar.</p><div class="chips">'+controls+'</div>';
  if (rows.length||days.length) {
    out+=plot(lines,bars,start,end,'%');
    out+=series.map((l,i)=>{const a=l.points[0],b=l.points.at(-1);return '<p class="fs13"><strong style="color:'+palette[i]+'">● '+l.name+'</strong> · '+(a?shortDate(new Date(a.t))+' '+fmt(a.v)+' → '+shortDate(new Date(b.t))+' '+fmt(b.v)+' '+l.unit+' · '+l.points.length+' pom.':'brak pomiarów')+'</p>';}).join('');
    out+=empty('Słupki pod liniami pokazują serie w dni treningowe. Przerwy ponad 45 dni pozostają otwarte. Masa pochodzi z historii ręcznej i S400.');
  } else out+=empty('Brak zapisów w tym okresie.');
  out+='</section><section class="card"><h2 class="h-card">Trening i siła</h2><p>'+days.length+' dni treningowych · '+days.reduce((a,d)=>a+d.sets,0)+' serii</p>';
  const names=[...new Set(days.flatMap(d=>Object.keys(d.lifts||{})))].sort((a,b)=>a.localeCompare(b,'pl'));
  const name=names.includes(ui.exercise)?ui.exercise:names[0];
  if (name) {
    const exercises=days.filter(d=>d.lifts?.[name]);
    const freq=new Map();
    for(const d of exercises) for(const kg of new Set(d.lifts[name].map(p=>p[0]))) freq.set(kg,1+(freq.get(kg)||0));
    const loads=[...freq.keys()].sort((a,b)=>freq.get(b)-freq.get(a)||b-a);
    const kg=loads.includes(ui.load)?ui.load:loads[0];
    const points=exercises.flatMap(d=>{const reps=d.lifts[name].filter(p=>p[0]===kg).map(p=>p[1]);return reps.length?[{t:+dateOf(d.date),v:Math.max(...reps)}]:[];});
    out+='<label class="field">Ćwiczenie<select data-explore="exercise">'+names.map(n=>option(n,n,name)).join('')+'</select></label><label class="field">Obciążenie<select data-explore="load">'+loads.map(n=>option(n,fmt(n)+' kg',kg)).join('')+'</select></label>';
    out+=plot([{name,unit:'powt.',points}],[],start,end,'powtórzenia');
    out+=empty('Najlepsza seria przy '+fmt(kg)+' kg · '+points.map(p=>shortDate(new Date(p.t))+' ('+p.v+')').slice(-5).join(' → '));
  } else out+=empty('Brak serii z ciężarem i powtórzeniami w wybranym zakresie.');
  out+='</section>';
  const bia=ms.filter(m=>m.valid && between(+m.ts) && m.z50);
  if (bia.length) {
    out+='<section class="card"><h2 class="h-card">Skład ciała · S400</h2><details><summary>'+bia.length+' odczytów z impedancją · '+new Set(bia.map(m=>dayKey(m.ts))).size+' dni</summary><div style="overflow-x:auto"><table><thead><tr><th>Termin</th><th>Tłuszcz %</th><th>Mięśnie kg</th><th>Woda %</th><th>Tętno</th></tr></thead><tbody>'+bia.map(m=>'<tr><td>'+numDate(m.ts)+' '+m.ts.toLocaleTimeString('pl',{hour:'2-digit',minute:'2-digit'})+'</td>'+[m.fatPct,m.muscleKg,m.waterPct,m.bpm].map(v=>'<td>'+fmt(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details></section>';
  }
  const recorded=rows.filter(r=>r.waist>0);
  if(recorded.length>1) {
    const intervals=recorded.slice(1).map((b,i)=>{
      const a=recorded[i], sessions=days.filter(d=>d.date>a.date && d.date<=b.date);
      return '<tr><td>'+shortDate(dateOf(a.date))+' → '+shortDate(dateOf(b.date))+'</td><td>'+fmt(b.waist-a.waist)+' cm</td><td>'+sessions.length+'</td><td>'+sessions.reduce((n,d)=>n+d.sets,0)+'</td></tr>';
    });
    out+='<section class="card"><h2 class="h-card">Między pomiarami talii</h2><table><thead><tr><th>Okres</th><th>Zmiana</th><th>Dni ćwiczeń</th><th>Serie</th></tr></thead><tbody>'+intervals.reverse().join('')+'</tbody></table>'+empty('Od dnia po pierwszym pomiarze do dnia drugiego włącznie. Zestawienie pokazuje współwystępowanie zmian.')+'</section>';
  }
  if(recorded.length) out+='<section class="card"><details><summary>Historia obwodów · '+recorded.length+' dat</summary>'+recorded.slice().reverse().map(r=>'<p class="fs13"><strong>'+numDate(dateOf(r.date))+'</strong> · '+Object.entries(metrics).filter(([k])=>k!=='kg'&&r[k]>0).map(([k,[label]])=>label+' '+fmt(r[k])+' cm').join(' · ')+(r.note?' · '+esc(r.note):'')+'</p>').join('')+'</details></section>';
  return out;
}
