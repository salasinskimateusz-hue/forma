import { dayKey, esc, numDate, numDateShort, shortDate } from './util.js';
import { calendarDate } from './volume.js';
import { groups, monday, nextTraining, shiftDay, weekHistory } from './training.js';
import { ICON } from './icons.js';

const number=new Intl.NumberFormat('pl-PL',{maximumFractionDigits:1});
const n=v=>number.format(v);
const signed=v=>(v>0?'+':'')+n(v);
const dateText=key=>numDateShort(calendarDate(key));
const exerciseUrl=name=>'#/cwiczenie?e='+encodeURIComponent(name);
const dateRange=(a,b)=>shortDate(a)+' – '+shortDate(b);
const weekName=w=>'T'+w.week;
const metrics={rm:'Szac. 1RM',load:'Ciężar',tonnage:'Tonaż'};
const recordTitles={rm:'Szac. 1RM',load:'Największy ciężar',tonnage:'Tonaż treningu',reps:'Powtórzenia przy ciężarze'};
const note=s=>'<p class="work-note">'+s+'</p>';
const empty=s=>'<p class="work-empty">'+s+'</p>';

function switches(choices,current,action,label) {
  return '<div class="work-segments" role="group" aria-label="'+label+'">'+choices.map(([key,text])=>
    '<button data-act="'+action+'" data-v="'+key+'" aria-pressed="'+(String(key)===String(current))+'">'+text+'</button>'
  ).join('')+'</div>';
}
const titleRow=(title,extra='')=>'<div class="work-heading"><h2>'+title+'</h2>'+extra+'</div>';
function weeksCard(stats, selected, w) {
  const {buckets,previousToDate,previousDays,mean}=stats;
  const current=buckets.at(-1), active=buckets.find(b=>b.key===selected)||current;
  const peak=Math.max(1,...buckets.map(b=>b.kg));
  const pct=previousToDate>0 && previousDays && current.days ? 100*(current.kg/previousToDate-1):null;
  const bar=(b,i)=>{
    const description=weekName(b)+' · '+dateRange(b.date,b.end)+' · '+(b.days?w(b.kg):'brak wpisów');
    return '<button class="work-week'+(b===current?' current':'')+'" data-act="wkPick" data-v="'+b.key+
      '" aria-pressed="'+(b===active)+'" aria-label="'+description+'"><span class="work-column"><i style="height:'+
      (b.kg/peak*96).toFixed(2)+'%"></i></span><small>'+(buckets.length===8 || i%Math.ceil(buckets.length/7)===0 && i<buckets.length-2 || b===current ? weekName(b):'')+'</small></button>';
  };
  const idx=buckets.indexOf(active);
  const move=(offset,label,icon)=>'<button class="week-step" aria-label="'+label+'" data-act="wkPick" data-v="'+(buckets[idx+offset]?.key || '')+'" '+(!buckets[idx+offset]?'disabled':'')+'>'+icon(16)+'</button>';
  return '<section class="work-card"><div class="work-hero"><div><h2>Tonaż tygodnia</h2><strong>'+w(current.kg)+'</strong></div>'+
    (pct!=null?'<span class="work-tag">'+signed(Math.round(pct))+'%</span>':'')+'</div>'+
    (pct!=null?note('Względem tych samych dni poprzedniego tygodnia.'):'')+
    '<div class="work-readout">'+move(-1,'Poprzedni tydzień',ICON.back)+'<div aria-live="polite"><b>'+weekName(active)+' · '+dateRange(active.date,active.end)+'</b><span>'+
    (active.days?w(active.kg)+' · dni treningowe: '+active.days:'Brak wpisów')+'</span></div>'+move(1,'Następny tydzień',ICON.chevron)+'</div>'+
    '<div class="weeks-scroll"><div class="work-bars" style="--weeks:'+buckets.length+'">'+
    (mean!=null?'<i class="weekly-mean" style="bottom:calc(26px + '+(mean/peak*96*.01*124).toFixed(1)+'px)"></i>':'')+
    buckets.map(bar).join('')+'</div></div>'+
    (mean!=null?note('Linia przerywana · średnia pełnych tygodni w zakresie: '+w(mean)+'.'):'')+
    '<details data-keep="workCount"><summary>Jak liczymy tonaż</summary>'+note('Suma ciężaru × powtórzenia. Oznaczone rozgrzewki są pomijane. GymRun grupuje zapis według dnia. Wybrany tydzień: '+active.work+
    ' serii z ciężarem i powtórzeniami (w tym ciężar 0), '+active.warm+' rozgrzewkowych, '+active.unassigned+' bez danych o serii.')+'</details></section>';
}

function prRow(r,w) {
  const value=r.metric==='reps'?w(r.kg)+' × '+r.value:w(r.value);
  const gain=r.metric==='reps'?'+'+r.gain+' powt.':'+'+w(r.gain);
  return '<a class="record-row" href="'+esc(exerciseUrl(r.name))+'"><span class="pr-mark">PR</span><span class="record-name"><b>'+esc(r.name)+'</b><small>'+
    recordTitles[r.metric]+' · '+dateText(r.key)+'</small></span><span class="record-value"><b>'+value+'</b><small>'+gain+'</small></span></a>';
}

function musclesCard(week,log) {
  const counts=groups.map(g=>[g,week.groups.get(g)||0]);
  const max=Math.max(24,...counts.map(([,v])=>v));
  const rows=counts.map(([g,v])=>'<div class="muscle-row'+(v<10?' below':'')+'"><span>'+g+'</span><span class="muscle-track" aria-hidden="true"><i style="left:'+
    1000/max+'%;width:'+1000/max+'%"></i><b style="width:'+100*v/max+'%"></b></span><strong aria-label="'+v+' serii">'+v+'</strong></div>').join('');
  const unknown=week.groups.get('Inne')||0;
  const available=[...log.exercises.values()].filter(ex=>ex.group==='Inne' && ex.sessions.some(s=>s.key>=week.key && s.work.length));
  return '<section class="work-card">'+titleRow('Serie na partię')+note('Ten tydzień · pas odniesienia: 10–20 serii na partię.')+
    '<div class="muscle-bars">'+rows+'</div>'+note('Każda seria liczy się do jednej głównej partii.')+
    (unknown||week.unassigned?note('Poza podziałem: '+(unknown+week.unassigned)+' serii'+(week.unassigned?' (w tym '+week.unassigned+' bez szczegółów).':'.')):'')+
    (available.length?'<details data-keep="muscleSettings"><summary>Przypisz partię do ćwiczenia</summary>'+available.map(ex=>'<a class="work-option" href="'+esc(exerciseUrl(ex.name))+'">'+esc(ex.name)+ICON.chevron(16)+'</a>').join('')+'</details>':'')+'</section>';
}

export function progressView({log,ui,now=new Date(),formatWeight:w,bodyLink,syncedAt}) {
  const count=[8,26,52].includes(ui.weeks)?ui.weeks:8;
  const stats=weekHistory(log,count,now), current=stats.buckets.at(-1);
  const cut=dayKey(shiftDay(now,-13));
  const records=log.records.filter(r=>r.key>=cut).sort((a,b)=>b.key.localeCompare(a.key)||
    ['rm','load','reps','tonnage'].indexOf(a.metric)-['rm','load','reps','tonnage'].indexOf(b.metric));
  const firstByExercise=new Map();
  for(const record of records) if(!firstByExercise.has(record.name)) firstByExercise.set(record.name,record);
  const featured=[...firstByExercise.values()].slice(0,3);
  for(const record of records) if(featured.length<3 && !featured.includes(record)) featured.push(record);
  const more=records.filter(r=>!featured.includes(r));
  const names=[...log.exercises.values()].sort((a,b)=>b.sessions.at(-1).key.localeCompare(a.sessions.at(-1).key) || a.name.localeCompare(b.name,'pl'));
  const detail=names.length?'<a class="work-option exercise-entry" href="'+esc(exerciseUrl(names[0].name))+'">Przeglądaj ćwiczenia'+ICON.chevron(18)+'</a>':'';
  return '<div class="work-screen"><p class="work-subtitle">Tydzień '+current.week+' · '+dateRange(current.date,current.end)+'</p>'+
    switches([[8,'8 tygodni'],[26,'6 mies.'],[52,'Rok']],count,'wkRange','Zakres treningów')+
    (log.days.length?weeksCard(stats,ui.weekPick,w):'<section class="work-card">'+titleRow('Tonaż tygodnia')+empty('Brak treningów GymRun w tym źródle danych.')+'</section>')+
    '<section class="work-card">'+titleRow('Nowe rekordy','<span>ostatnie 14 dni</span>')+
    (featured.length?featured.map(r=>prRow(r,w)).join(''):empty('Brak nowych rekordów w tym okresie.'))+
    (more.length?'<details data-keep="allPR"><summary>Pozostałe rekordy ('+more.length+')</summary>'+
      more.map(r=>prRow(r,w)).join('')+'</details>':'')+detail+'</section>'+
    (log.days.length?musclesCard(current,log):'')+bodyLink+
    (syncedAt?note('Dane odświeżone '+numDate(syncedAt)+' o '+syncedAt.toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'})+'.'):'')+'</div>';
}

function repPair(s,w) {return s.kg>0?w(s.kg)+' × '+s.reps:s.reps+' powt. bez obciążenia';}
function recordGrid(ex,w) {
  const ref=ex.sessions.filter(s=>s.heavy).at(-1)?.heavy;
  const best=ref?ex.repRecords.get(ref.kg):null;
  const cards=['rm','load','reps','tonnage'].map(k=>{
    const r=k==='reps'?best:ex.best[k];
    const value=!r?'—':k==='reps'?repPair(r,w):k==='load'&&r.heavy?repPair(r.heavy,w):w(r.value);
    const label=k==='reps'&&best?'Rekord przy '+w(best.kg):recordTitles[k];
    return '<div class="work-record"><span>'+label+'</span><strong>'+value+'</strong><small>'+(r?numDate(calendarDate(r.key)):'Brak wyniku')+'</small></div>';
  });
  return '<section aria-label="Rekordy ćwiczenia" class="work-records">'+cards.join('')+'</section>';
}

function lineChart(points,field,chosen,w) {
  if(!points.length) return '';
  const first=points[0],last=points.at(-1);
  const vals=points.map(p=>p[field]), min=Math.min(...vals),max=Math.max(...vals);
  const margin=Math.max(.5,(max-min)*.12), lo=Math.max(0,min-margin), hi=max+margin;
  const x=p=>points.length===1?150:12+(p.date-first.date)/Math.max(1,last.date-first.date)*266;
  const y=p=>120-100*(p[field]-lo)/(hi-lo);
  const grid=[hi,(hi+lo)/2,lo].map((v,i)=>'<path d="M12 '+(20+i*50)+'H278" class="c-grid"/><text x="284" y="'+(24+i*50)+'">'+w(v,false)+'</text>').join('');
  const dots=points.map(p=>'<circle cx="'+x(p)+'" cy="'+y(p)+'" r="'+(p===chosen?5:3)+'" class="'+(p===chosen?'chosen':'')+'"/>').join('');
  const path=points.map((p,i)=>(i?'L':'M')+x(p).toFixed(1)+' '+y(p).toFixed(1)).join('');
  const targets=points.map((p,i)=>{
    const left=i?(x(points[i-1])+x(p))/2:0;
    const right=i<points.length-1?(x(p)+x(points[i+1]))/2:282;
    return '<rect data-act="exercisePoint" data-v="'+p.key+'" x="'+left+'" y="0" width="'+(right-left)+'" height="132" fill="transparent"/>';
  }).join('');
  const ticks=points.length===1?[first]:[first,last];
  const idx=points.indexOf(chosen);
  return '<svg class="exercise-chart" viewBox="0 0 350 148" role="img" aria-label="'+metrics[field]+' · '+dateRange(first.date,last.date)+'" data-chart-from="'+first.key+'" data-chart-to="'+last.key+'">'+
    grid+'<path class="exercise-curve" d="'+path+'"/>'+dots+targets+ticks.map(p=>'<text x="'+x(p)+'" y="144" text-anchor="'+(ticks.length===1?'middle':p===first?'start':'end')+'">'+numDate(p.date)+'</text>').join('')+'</svg>'+
    '<div class="point-info"><button aria-label="Poprzedni trening" data-act="exercisePoint" data-v="'+(points[idx-1]?.key||'')+'" '+(idx===0?'disabled':'')+'>'+ICON.back(16)+'</button>'+
    '<span aria-live="polite">'+numDate(chosen.date)+' · <b>'+w(chosen[field])+'</b></span>'+
    '<button aria-label="Następny punkt" data-act="exercisePoint" data-v="'+(points[idx+1]?.key||'')+'" '+(idx===points.length-1?'disabled':'')+'>'+ICON.chevron(16)+'</button></div>';
}

function planCard(ex,plan,w) {
  const next=nextTraining(ex,plan);
  const ref=next?'<strong class="next-value">'+(next.next>0?w(next.next)+' · ':'')+next.sets+' × '+next.reps+'</strong>':'';
  const reason=!next?'Brak serii z liczbą powtórzeń.':!next.configured?'Punkt wyjścia z ostatniego dnia. Ustaw cel serii i powtórzeń, aby włączyć progresję.':
    next.completed?'Cel zaliczony '+dateText(next.key)+'. Proponowany krok: +'+w(next.step)+'.':'Powtórz obciążenie i dąż do zapisanego celu.';
  return '<section class="work-card plan-card">'+titleRow('Następny trening')+ref+note(reason)+
  '<details data-keep="exercisePlan"><summary>Cel i partia ćwiczenia</summary><form data-form="exercisePlan" data-ex="'+esc(ex.name)+'">'+
  '<label>Główna partia<select name="group"><option value="">Automatycznie</option>'+[...groups,'Inne'].map(g=>'<option'+(plan.group===g?' selected':'')+'>'+g+'</option>').join('')+'</select></label>'+
  '<div class="plan-fields"><label>Serie<input type="number" name="sets" min="1" max="50" value="'+(plan.sets||'')+'"></label><label>Powtórzenia<input type="number" name="reps" min="1" max="100" value="'+(plan.reps||'')+'"></label>'+
  '<label>Krok (kg)<input type="number" name="step" min="0.1" max="25" step="0.1" value="'+(plan.step||next?.step||1)+'"></label></div>'+
  '<button class="btn filled" type="submit">Zapisz na tym urządzeniu</button></form></details></section>';
}

export function exerciseView({log,name,ui,plan,now=new Date(),formatWeight:w}) {
  const exercises=[...log.exercises.values()].sort((a,b)=>b.sessions.at(-1).key.localeCompare(a.sessions.at(-1).key)||a.name.localeCompare(b.name,'pl'));
  const ex=log.exercises.get(name)||exercises[0];
  if(!ex) return empty('Brak ćwiczeń w tym źródle danych.');
  const field=Object.hasOwn(metrics,ui.metric)?ui.metric:'rm';
  const count=[8,26,52].includes(ui.weeks)?ui.weeks:8;
  const start=shiftDay(monday(now),-7*(count-1));
  const points=ex.sessions.filter(s=>s.date>=start && s[field]!=null);
  const latest=points.at(-1);
  const chosen=points.find(p=>p.key===ui.point)||latest;
  const caption={rm:'Szacowany maks na jedno powtórzenie',load:'Najcięższa seria treningu',tonnage:'Tonaż ćwiczenia w dniu treningu'}[field];
  const explain={rm:'Wzór Epleya dla najlepszej serii z 1–10 powtórzeniami. Przy jednym powtórzeniu wynikiem jest użyty ciężar.',
    load:'Największy zapisany ciężar w dniu treningu.',tonnage:'Suma ciężaru × powtórzenia. Opisuje wykonaną pracę, także gdy zmienia się liczba serii.'}[field];
  const hist=ex.sessions.slice().reverse();
  function historyRow(s) {
    return '<div class="session-row"><div class="work-heading"><b>'+numDate(s.date)+'</b><span>'+(s.rm!=null?'1RM '+w(s.rm):'')+
      (s.prs.length?' <b class="pr-text">PR</b>':'')+'</span></div><div class="set-chips">'+
      s.sets.map(set=>'<button class="'+(set.warm?'warm':set.kg===s.heavy?.kg?'top-set':'')+'" data-act="toggleWarm" data-ex="'+esc(ex.name)+
        '" data-v="'+set.id+'" aria-pressed="'+!!set.warm+'" title="Oznacz lub odznacz rozgrzewkę">'+repPair(set,w)+(set.warm?' · rozgrz.':'')+'</button>').join('')+
      (!s.sets.length?note('GymRun zapisał ćwiczenie bez par ciężar–powtórzenia.'):'')+'</div></div>';
  }
  return '<div class="work-screen"><div class="exercise-chips" aria-label="Ćwiczenia">'+exercises.map(e=>'<a href="'+esc(exerciseUrl(e.name))+'"'+
    (e===ex?' aria-current="true"':'')+'>'+esc(e.name)+'</a>').join('')+'</div><section class="work-card">'+
    switches(Object.entries(metrics),field,'exerciseMetric','Miara ćwiczenia')+'<p class="work-caption">'+caption+'</p>'+
    (latest?'<div class="exercise-number"><strong>'+w(latest[field])+'</strong>'+(points.length>1?'<span>'+(latest[field]>points[0][field]?'+':'')+w(latest[field]-points[0][field])+
      ' w zakresie</span>':'')+'</div>'+lineChart(points,field,chosen,w):empty('Brak wyniku w tym okresie.'))+
    note(explain)+'<details data-keep="exerciseRange"><summary>Okres wykresu · '+({8:'8 tygodni',26:'6 miesięcy',52:'rok'}[count])+'</summary>'+
    switches([[8,'8 tygodni'],[26,'6 mies.'],[52,'Rok']],count,'wkRange','Okres wykresu ćwiczenia')+'</details></section>'+
    planCard(ex,plan,w)+recordGrid(ex,w)+'<section class="work-card">'+titleRow('Ostatnie treningi')+note('Dotknij serii, aby oznaczyć ją jako rozgrzewkę lub przywrócić do obliczeń.')+
    hist.slice(0,3).map(historyRow).join('')+(hist.length>3?'<details data-keep="workSessions"><summary>Cała historia ('+hist.length+')</summary>'+
    hist.slice(3).map(historyRow).join('')+'</details>':'')+'</section></div>';
}
