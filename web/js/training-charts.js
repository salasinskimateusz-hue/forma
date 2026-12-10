import {dayKey, daysBetween, MON, numDate, numDateShort, shortDate, startOfDay} from './util.js';
import {monday, shiftDay, weekHistory} from './training.js';
import {ICON} from './icons.js';

const oneDecimal=new Intl.NumberFormat('pl-PL',{useGrouping:'always',maximumFractionDigits:1});
const integer=new Intl.NumberFormat('pl-PL',{useGrouping:'always',maximumFractionDigits:0});
const axisNumber=new Intl.NumberFormat('pl-PL',{useGrouping:'always',maximumFractionDigits:2});
export const massText=(v,whole=false)=>(whole?integer:oneDecimal).format(v);
const percent=(value,prior)=>prior>0?Math.round(100*(value-prior)/prior):null;
const sign=v=>v>0?'+':'';
const monthStart=(d,offset=0)=>new Date(d.getFullYear(),d.getMonth()+offset,1);
const monthLabel=d=>d.toLocaleDateString('pl-PL',{month:'long',year:'numeric'});
const shortRange=(a,b)=>a.getMonth()===b.getMonth()&&a.getFullYear()===b.getFullYear()
  ? a.getDate()+'–'+shortDate(b) : shortDate(a)+' – '+shortDate(b);
const avg=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;

export function volumePeriods(log,count,now=new Date()) {
  const today=startOfDay(now), first=log.days[0]?.date;
  let periods,mean=null,sameDays=null;
  if(count===52) {
    // Normalize calendar months to the same seven-day unit, including logged rest days.
    periods=Array.from({length:13},(_,i)=>{
      const date=monthStart(today,i-12), end=shiftDay(monthStart(date,1),-1);
      const coveredFrom=first&&first>date?first:date;
      const elapsed=first?Math.max(0,daysBetween(coveredFrom,end<today?end:today)+1):0;
      const days=log.days.filter(d=>d.date>=date && d.date<=end);
      const kg=days.reduce((s,d)=>s+d.kg,0);
      return {date,key:dayKey(date),end,days:days.length,kg,value:elapsed?kg*7/elapsed:null,
        complete:elapsed>0 && coveredFrom<=date && end<today,ongoing:i===12,
        label:monthLabel(date),short:MON[date.getMonth()],elapsed};
    });
  } else {
    const stats=weekHistory(log,count+4,today);
    periods=stats.buckets.map((week,i)=>({...week,value:first&&week.end>=first?week.kg:null,
      complete:!!first&&week.date>=first&&i<stats.buckets.length-1,ongoing:i===stats.buckets.length-1,
      label:'T'+week.week+' · '+shortRange(week.date,week.end),short:'T'+week.week}));
    sameDays=stats.previousDays?percent(periods.at(-1).kg,stats.previousToDate):null;
    mean=avg(periods.slice(-count).filter(b=>b.complete).map(b=>b.value));
  }
  for(const [i,b] of periods.entries()){
    const prior=periods[i-1];
    b.change=b.complete&&prior?.complete?percent(b.value,prior.value):null;
    b.priorLabel=prior?.short;
    if(count===26 && i>=3) {
      const window=periods.slice(i-3,i+1);
      b.moving=window.every(w=>w.complete)?avg(window.map(w=>w.value)):null;
    }
  }
  return {periods:periods.slice(count===52?-12:-count),mean,sameDays};
}

function pickerButton(action,key,label,icon){
  return '<button class="chart-step" aria-label="'+label+'" data-act="'+action+'" data-v="'+(key||'')+'" '+(key?'':'disabled')+'>'+icon(16)+'</button>';
}

export function volumeChart(log,count,now,selection,factor,unit) {
  const {periods,mean,sameDays}=volumePeriods(log,count,now);
  const monthly=count===52;
  const lastClosed=periods.at(-2);
  const active=periods.find(p=>p.key===selection) || (lastClosed.value===null?periods.at(-1):lastClosed);
  const idx=periods.indexOf(active);
  const shown=v=>massText(v*factor,true);
  const exact=v=>massText(v*factor)+' '+unit;
  const peak=Math.max(1,...periods.flatMap(p=>[p.value||0,p.moving||0]));
  const rise=v=>v/peak*94;
  const bars=periods.map((b,i)=>{
    const compactMonth=i===0||periods[i-1].date.getMonth()!==b.date.getMonth();
    const label=count===8?b.short:monthly?(i%2===0||i===11?b.short:''):(compactMonth&&(i===0||i>=3)?MON[b.date.getMonth()]:'');
    const description=b.label+' · '+(b.value==null?'brak historii':exact(b.value)+(monthly?' na tydzień':''))+(b.ongoing?' · w toku':'');
    return '<button class="work-week'+(b.ongoing?' current':'')+'" data-act="wkPick" data-v="'+b.key+'" aria-label="'+description+
      '" aria-pressed="'+(b===active)+'"><span class="work-column">'+(b.value==null?'':'<i style="height:'+rise(b.value).toFixed(2)+'%"></i>')+
      '</span><small>'+label+'</small></button>';
  }).join('');
  let guide='',legend='';
  if(count===26) {
    let path='',connected=false;
    periods.forEach((p,i)=>{
      if(p.moving==null){ connected=false; return; }
      path+=(connected?'L':'M')+((i+.5)*100/periods.length).toFixed(2)+' '+(100-rise(p.moving)).toFixed(2);
      connected=true;
    });
    if(path.includes('L')){
      guide='<svg class="volume-guide" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden="true"><path d="'+path+'"/></svg>';
      legend='<span class="chart-key guide">Średnia z 4 tyg.</span>';
    }
  } else if(!monthly&&mean!=null) {
    const level=(100-rise(mean)).toFixed(2);
    guide='<svg class="volume-guide" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden="true"><path d="M0 '+level+'H100"/></svg>';
    legend='<span class="chart-key guide">Średnia '+shown(mean)+' '+unit+'</span>';
  }
  const noun=monthly?'miesiąc':'tydzień';
  const unitLabel=unit+(monthly?' / tydz.':'');
  const stat=active.value==null?'Brak historii':'Dni treningowe · '+active.days;
  const comparable=active.change==null?'':'<span class="work-tag">'+sign(active.change)+active.change+'% <small>vs '+active.priorLabel+'</small></span>';
  const context=active.ongoing&&!monthly&&sameDays!=null?'<p class="work-note">'+sign(sameDays)+sameDays+'% względem tych samych dni poprzedniego tygodnia.</p>':'';
  const help=monthly?'Suma z miesiąca × 7 / liczba dni kalendarzowych w historii. Pierwszy miesiąc liczymy od pierwszego wpisu, bieżący do dzisiaj.':
    'Sumujemy ciężar × powtórzenia z serii roboczych. Procent porównuje dwa kolejne pełne tygodnie z historią.';
  const groupName=monthly?'Miesięczny tonaż w przeliczeniu na tydzień':'Tonaż tygodniowy';
  return '<section class="work-card volume-card"><h2 class="work-caption">'+(monthly?'Średni tonaż tygodniowy':'Tonaż tygodnia')+'</h2>'+
    '<div class="work-hero" aria-live="polite"><strong>'+(active.value==null?'—':shown(active.value)+' <small>'+unitLabel+'</small>')+'</strong>'+comparable+'</div>'+
    '<div class="work-readout">'+pickerButton('wkPick',periods[idx-1]?.key,'Poprzedni '+noun,ICON.back)+
    '<div aria-live="polite"><b>'+active.label+'</b><span>'+(active.ongoing?'W toku · ':'')+stat+'</span></div>'+
    pickerButton('wkPick',periods[idx+1]?.key,'Następny '+noun,ICON.chevron)+'</div>'+context+
    '<div class="work-bars range-'+count+'" role="group" aria-label="'+groupName+'">'+bars+guide+'</div>'+
    '<div class="chart-legend">'+legend+'<span class="chart-key pending">W toku</span></div>'+
    '<details data-keep="workCount"><summary>Jak liczymy tonaż</summary><p class="work-note">'+help+'</p>'+
    (active.value==null?'':'<p class="work-note">Suma w okresie · '+exact(active.kg)+
      (monthly?' · dni w historii: '+active.elapsed:' · serie robocze: '+active.work+' · rozgrzewki: '+active.warm+' · bez szczegółów: '+active.unassigned)+'.</p>')+'</details></section>';
}

export function exerciseSeries(ex,field,count,now,byDay=false) {
  const start=count===52?monthStart(now,-11):shiftDay(monday(now),-7*(count-1));
  const groups=new Map();
  for(const s of ex.sessions) {
    if(s.date<start || s.date>now || s[field]==null) continue;
    const date=byDay||count===8?s.date:count===26?monday(s.date):monthStart(s.date);
    const key=dayKey(date);
    const old=groups.get(key);
    const record=s.prs.some(r=>r.metric===field);
    if(!old) groups.set(key,{date,key,value:s[field],bestDate:s.date,record,sessions:[s]});
    else {
      old.sessions.push(s); old.record ||= record;
      if(['tonnage','seconds','reps','days'].includes(field)) old.value+=s[field];
      else if(s[field]>old.value) {old.value=s[field];old.bestDate=s.date;}
    }
  }
  return [...groups.values()];
}

// Choose human-readable ticks in the displayed unit, also for flat or single-point series.
export function numericAxis(values) {
  const min=Math.min(...values),max=Math.max(...values);
  const range=Math.max(max-min,Math.abs(max)*.025,0.2);
  const target=range/3, power=10**Math.floor(Math.log10(target));
  const step=[1,2,2.5,5,10].find(n=>n*power>=target)*power;
  const lo=Math.max(0,Math.floor(min/step)*step);
  let hi=Math.ceil(max/step)*step;
  if(hi-lo<step*1.5) hi=lo+step*2;
  const ticks=Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>+(lo+step*i).toFixed(6));
  return {lo,hi,ticks};
}

function pointLabel(p,count) {
  if(count===8) return numDate(p.date);
  if(count===52) return monthLabel(p.date);
  return shortRange(p.date,shiftDay(p.date,6));
}

function timeTicks(first,last,count) {
  const crossesYear=first.getFullYear()!==last.getFullYear();
  const gap=daysBetween(first,last);
  const number=gap===0?1:Math.min(gap+1,gap<12||crossesYear&&gap<60?3:4);
  const useMonth=count!==8 && gap>=120;
  return Array.from({length:number},(_,i)=>{
    const x=number===1?.5:i/(number-1);
    const date=shiftDay(first,Math.round(x*gap));
    let label=useMonth?MON[date.getMonth()]:numDateShort(date);
    if(crossesYear&&(i===0||i===number-1)) label+=(useMonth?' ':'.')+String(date.getFullYear()).slice(-2);
    return '<span class="'+(number===1?'':i===0?'first':i===number-1?'last':'')+'" style="left:'+100*x+'%">'+label+'</span>';
  }).join('');
}

export function exerciseChart(ex,field,count,now,selection,factor,unit,mode='session',coverageStart) {
  const additive=['tonnage','seconds','reps','days'].includes(field);
  const byDay=count===8 || mode==='session';
  const totals=additive && !byDay;
  const points=exerciseSeries(ex,field,count,now,byDay);
  if(!points.length) return '<p class="work-empty">Brak wyniku dla tej miary w wybranym okresie.</p>';
  const first=points[0],last=points.at(-1),selected=points.find(p=>p.key===selection);
  const currentKey=dayKey(count===26?monday(now):monthStart(now));
  const open=p=>!byDay && p.key===currentKey;
  const active=selected||(totals && open(last)?points.at(-2):null)||last;
  const label=p=>pointLabel(p,byDay?8:count);
  const show=(v,whole=false)=>massText(v*factor,whole);
  const axis=numericAxis([...(totals?[0]:[]),...points.map(p=>p.value*factor)]);
  const span=daysBetween(first.date,last.date);
  const x=p=>span?100*daysBetween(first.date,p.date)/span:50;
  const y=value=>100-(value-axis.lo)/(axis.hi-axis.lo)*100;
  const path=points.map((p,i)=>(i && daysBetween(points[i-1].date,p.date)<=45?'L':'M')+x(p).toFixed(3)+' '+y(p.value*factor).toFixed(3)).join('');
  const grid=axis.ticks.map(v=>'<i style="top:'+y(v)+'%"></i>').join('');
  const scale=axis.ticks.map(v=>'<span style="top:'+y(v)+'%">'+axisNumber.format(v)+'</span>').join('');
  const targets=points.map((p,i)=>{
    const left=i?(x(points[i-1])+x(p))/2:0,right=i===points.length-1?100:(x(p)+x(points[i+1]))/2;
    return '<button class="plot-target" style="left:'+left+'%;width:'+(right-left)+'%" data-act="exercisePoint" data-v="'+p.key+
      '" aria-pressed="'+(p===selected)+'" aria-label="'+label(p)+' · '+show(p.value,false)+' '+unit+'"></button>';
  }).join('');
  const marks=points.map(p=>{
    if(totals) return '<i class="exercise-bar'+(open(p)?' partial':'')+(p===active?' active':'')+'" style="left:'+x(p)+'%;height:'+(100-y(p.value*factor))+'%;width:'+Math.min(4,45/points.length)+'%"></i>';
    const cls=p===selected?' selected':p===last?' latest':'';
    return '<i class="plot-dot'+cls+'" style="left:'+x(p)+'%;top:'+y(p.value*factor)+'%"></i>';
  }).join('');
  const previous=points[points.indexOf(active)-1];
  const previousStart=count===26?shiftDay(active.date,-7):monthStart(active.date,-1);
  const comparable=previous && (byDay || (!open(active) && previous.key===dayKey(previousStart) && (!coverageStart || previous.date>=coverageStart)));
  const difference=comparable?active.value-previous.value:null;
  const change=difference==null?'':'<span class="exercise-change">'+(difference===0?'Bez zmiany':sign(difference)+show(difference)+' '+unit)+
    (byDay?' względem ':' wobec wyniku za ')+label(previous)+'</span>';
  const pointInfo=byDay||additive?'':' · najlepszy wynik '+numDateShort(active.bestDate);
  const detail=selected?'<div class="point-info" aria-live="polite"><span>'+label(active)+' · <b>'+show(active.value,false)+' '+unit+'</b>'+pointInfo+
    '</span><button aria-label="Zamknij szczegóły punktu" data-act="exercisePoint" data-v="">×</button></div>':'';
  const history=selected && !byDay?'<details class="point-sessions"><summary>Dni treningowe ('+active.sessions.length+')</summary><dl>'+
    active.sessions.map(s=>'<div><dt>'+numDate(s.date)+'</dt><dd>'+show(s[field],false)+' '+unit+'</dd></div>').join('')+'</dl></details>':'';
  return '<div class="exercise-number" aria-live="polite"><strong>'+show(active.value)+' <small>'+unit+'</small></strong>'+change+'</div>'+
    '<div class="strength-chart" role="group" aria-label="Wyniki ćwiczenia w '+unit+'">'+
    '<div class="strength-plot"><div class="plot-grid">'+grid+'</div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+
    (totals?'':'<path class="exercise-curve" d="'+path+'"/>')+'</svg>'+marks+targets+'</div><div class="plot-scale" aria-hidden="true">'+scale+'</div>'+
    '<div class="plot-dates" aria-hidden="true">'+timeTicks(first.date,last.date,count)+'</div></div>'+
    '<p class="period-state">'+label(active)+(byDay?'':' · dni z wynikiem: '+active.sessions.length)+
    (open(active)?' · okres w toku':'')+'</p>'+
    (totals && open(last)?'<p class="work-note">Słupek z obrysem · '+label(last)+' w toku</p>':'')+detail+history;
}
