import { dayKey, esc, numDate, numDateShort } from './util.js';
import { calendarDate } from './volume.js';
import { groups, nextTraining, shiftDay, weekHistory } from './training.js';
import { exerciseChart, massText, volumeChart } from './training-charts.js';
import { ICON } from './icons.js';

const dateText=key=>numDateShort(calendarDate(key));
const exerciseUrl=name=>'#/cwiczenie?e='+encodeURIComponent(name);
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
function prRow(r,w) {
  const value=r.metric==='reps'?w(r.kg)+' × '+r.value:w(r.value,true,r.metric==='tonnage');
  const gain=r.metric==='reps'?'+'+r.gain+' powt.':'+'+w(r.gain,true,r.metric==='tonnage');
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

export function progressView({log,ui,now=new Date(),formatWeight:w,factor=1,unit='kg',bodyLink,syncedAt}) {
  const count=[8,26,52].includes(ui.weeks)?ui.weeks:8;
  const current=weekHistory(log,1,now).buckets[0];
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
  return '<div class="work-screen">'+
    switches([[8,'8 tygodni'],[26,'6 mies.'],[52,'Rok']],count,'wkRange','Zakres treningów')+
    (log.days.length?volumeChart(log,count,now,ui.weekPick,factor,unit):'<section class="work-card">'+titleRow('Tonaż tygodnia')+empty('Brak treningów GymRun w tym źródle danych.')+'</section>')+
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
    const value=!r?'—':k==='reps'?repPair(r,w):k==='load'&&r.heavy?repPair(r.heavy,w):w(r.value,true,k==='tonnage');
    const label=k==='reps'&&best?'Rekord przy '+w(best.kg):recordTitles[k];
    return '<div class="work-record"><span>'+label+'</span><strong>'+value+'</strong><small>'+(r?numDate(calendarDate(r.key)):'Brak wyniku')+'</small></div>';
  });
  return '<section aria-label="Rekordy ćwiczenia" class="work-records">'+cards.join('')+'</section>';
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

export function exerciseView({log,name,ui,plan,now=new Date(),formatWeight:w,factor=1,unit='kg'}) {
  const exercises=[...log.exercises.values()].sort((a,b)=>b.sessions.at(-1).key.localeCompare(a.sessions.at(-1).key)||a.name.localeCompare(b.name,'pl'));
  const ex=log.exercises.get(name)||exercises[0];
  if(!ex) return empty('Brak ćwiczeń w tym źródle danych.');
  const choices=Object.entries(metrics).filter(([k])=>ex.sessions.some(s=>s[k]!=null));
  if(ex.sessions.some(s=>s.seconds!=null)) choices.push(['seconds','Czas']);
  if(!choices.length && ex.sessions.some(s=>s.reps!=null)) choices.push(['reps','Powtórzenia']);
  const field=choices.some(([key])=>key===ui.metric)?ui.metric:(choices.find(([key])=>key==='tonnage')||choices[0]||[])[0];
  const count=[8,26,52].includes(ui.weeks)?ui.weeks:8;
  const canSum=['tonnage','seconds','reps'].includes(field) && count!==8;
  const total=canSum && ui.exerciseMode==='total';
  const period=count===26?'tygodnia':'miesiąca';
  const caption={rm:'Szacowany maks na jedno powtórzenie',load:'Największy ciężar',tonnage:total?'Tonaż '+period:'Tonaż na dzień treningowy',seconds:total?'Czas ćwiczenia w okresie':'Czas ćwiczenia na dzień treningowy',reps:total?'Powtórzenia w okresie':'Powtórzenia na dzień treningowy'}[field];
  const explain={tonnage:'Suma ciężaru × powtórzenia z serii roboczych.',rm:'Szacunek z najlepszej serii 1–10 powtórzeń (wzór Epleya).',load:'Największe obciążenie z serii roboczych.',seconds:'Łączny czas zarejestrowanych serii w sekundach.',reps:'Łączna liczba powtórzeń z serii roboczych.'}[field];
  const chartUnit=field==='seconds'?'s':field==='reps'?'powt.':unit;
  const hist=ex.sessions.slice().reverse();
  function historyRow(s) {
    return '<div class="session-row"><div class="work-heading"><b>'+numDate(s.date)+'</b><span>'+(s.rm!=null?'1RM '+w(s.rm):'')+
      (s.prs.length?' <b class="pr-text">PR</b>':'')+'</span></div><div class="set-chips">'+
      s.sets.map(set=>'<button class="'+(set.warm?'warm':set.kg===s.heavy?.kg?'top-set':'')+'" data-act="toggleWarm" data-ex="'+esc(ex.name)+
        '" data-v="'+set.id+'" aria-pressed="'+!!set.warm+'" title="Oznacz lub odznacz rozgrzewkę">'+repPair(set,w)+(set.warm?' · rozgrz.':'')+'</button>').join('')+
      s.times.map(t=>'<span class="timed-set">'+massText(t)+' s</span>').join('')+'</div></div>';
  }
  return '<div class="work-screen"><div class="exercise-chips" aria-label="Ćwiczenia">'+exercises.map(e=>'<a href="'+esc(exerciseUrl(e.name))+'"'+
    (e===ex?' aria-current="true"':'')+'>'+esc(e.name)+'</a>').join('')+'</div><section class="work-card">'+
    (choices.length>1?switches(choices,field,'exerciseMetric','Miara ćwiczenia'):'')+
    (canSum?switches([['session','Na trening'],['total','Suma okresu']],total?'total':'session','exerciseMode','Sposób liczenia'):'')+
    (field?'<p class="work-caption">'+caption+'</p>'+exerciseChart(ex,field,count,now,ui.point,['seconds','reps'].includes(field)?1:factor,chartUnit,total?'total':'session',log.days[0]?.date)+
    switches([[8,'8 tygodni'],[26,'6 mies.'],[52,'Rok']],count,'wkRange','Okres wykresu ćwiczenia')+
    note(explain):titleRow('Historia ćwiczenia')+note('Źródło potwierdza dni wykonania. Szczegóły serii są niedostępne w tym odczycie.'))+'</section>'+
    (ex.sessions.some(s=>s.work.length)?planCard(ex,plan,w)+recordGrid(ex,w):'')+'<section class="work-card">'+titleRow('Ostatnie treningi')+
    (ex.sessions.some(s=>s.sets.length)?note('Dotknij serii, aby oznaczyć ją jako rozgrzewkę lub przywrócić do obliczeń.'):'')+
    hist.slice(0,3).map(historyRow).join('')+(hist.length>3?'<details data-keep="workSessions"><summary>Cała historia ('+hist.length+')</summary>'+
    hist.slice(3).map(historyRow).join('')+'</details>':'')+'</section></div>';
}
