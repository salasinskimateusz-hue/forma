import { forecast, slopePerWeek } from './calc.js';
import { observationPoints } from './body-history.js';
import { calendarDate } from './volume.js';
import { dayKey, daysBetween, esc, fmt, fmtSigned, hm, numDate, numDateShort, pad, shortDate } from './util.js';

const metrics = {
  kg: ['Masa ciała','kg'], neck: ['Szyja / kark','cm'], chest: ['Klatka piersiowa','cm'],
  waist: ['Talia','cm'], abdomen: ['Brzuch','cm'], hip: ['Biodra','cm'], thigh: ['Udo','cm'],
  calf: ['Łydka','cm'], arm: ['Ramię / biceps','cm'], fatPct: ['Zawartość tłuszczu','%'],
  bmi: ['BMI',''], muscleKg: ['Masa mięśniowa','kg'], waterPct: ['Woda','%'],
};
const periods = [['all','Od początku'],['12','1 rok'],['6','6 miesięcy'],['3','3 miesiące'],['1','1 miesiąc'],['custom','Wybierz daty']];
const positive = n => Number.isFinite(n) && n > 0;

export { measurementHistory } from './body-history.js';

export function monthStartKey(now, months) {
  const last = new Date(now.getFullYear(), now.getMonth() - months + 1, 0);
  last.setDate(Math.min(last.getDate(), now.getDate()));
  return dayKey(last);
}

function chips(items, selected, action, label) {
  return '<div class="measure-pills" role="group" aria-label="'+label+'">'+items.map(([id,text])=>
    '<button type="button" aria-pressed="'+(id===selected)+'" data-act="'+action+'" data-v="'+id+'">'+text+'</button>'
  ).join('')+'</div>';
}

function timeTicks(first, last) {
  if (+first === +last) return [{ at:+first, label:numDate(first) }];
  const days = daysBetween(first,last);
  const ticks = [];
  if (days < 90) {
    const count = Math.min(days+1, 4);
    for (let i=0; i<count; i++) {
      const date = i===count-1 ? last : new Date(first.getFullYear(),first.getMonth(),first.getDate()+Math.round(i*days/(count-1)),first.getHours(),first.getMinutes());
      ticks.push({at:+date,label:numDateShort(date)});
    }
  } else {
    const months = (last.getFullYear()-first.getFullYear())*12+last.getMonth()-first.getMonth();
    const step = Math.max(1, Math.ceil(months / 4));
    for (let i=0; i<=months; i+=step) {
      const date = i ? new Date(first.getFullYear(),first.getMonth()+i,1) : first;
      const label = pad(date.getMonth()+1)+'.'+String(date.getFullYear()).slice(-2);
      ticks.push({at:+date,label});
    }
  }
  return ticks;
}

function rangeTicks(start,end) {
  const days=daysBetween(start,end);
  if (!days) {
    const noon=new Date(start);
    noon.setHours(12,0,0,0);
    return [start,noon,end].map(d=>({at:+d,label:hm(d)}));
  }
  const count=Math.min(days+1,3);
  return Array.from({length:count},(_,i)=>{
    const date=new Date(start);
    date.setDate(start.getDate()+Math.round(i*days/(count-1)));
    const year=start.getFullYear()!==end.getFullYear()?'.'+String(date.getFullYear()).slice(-2):'';
    return {at:i===count-1?+end:+date,label:numDateShort(date)+year};
  });
}

function measurementChart(points, target, label, unit, ordered, range) {
  const first=points[0], last=points.at(-1);
  let min=first.value, max=min;
  for (const p of points) { min=Math.min(min,p.value); max=Math.max(max,p.value); }
  const margin=Math.max(max-min,Math.abs(max)*.02);
  const goalVisible=target!=null && target>=min-margin && target<=max+margin;
  if (goalVisible) { min=Math.min(min,target); max=Math.max(max,target); }
  const rough=Math.max(.4, max-min)/4;
  const scale=10 ** Math.floor(Math.log10(rough));
  const step=([1,2,2.5,5,10].find(n=>n*scale>=rough) || 10)*scale;
  let low=Math.floor(min/step)*step, high=Math.ceil(max/step)*step;
  if (high-low < step/2) { low-=step; high+=step; }
  const left=47, right=343, top=24, bottom=186;
  const useRange=range && !ordered && (+range.start!==+range.lastDay || points.some(p=>p.timed));
  const start=useRange?range.start:first.date;
  const end=useRange?range.end:last.date;
  const timeX = t => +end===+start ? (left+right)/2 : left+(t-start)/(end-start)*(right-left);
  const x = (p,i) => ordered && points.length>1 ? left+i/(points.length-1)*(right-left) : timeX(p.date);
  const y = v => bottom-(v-low)/(high-low)*(bottom-top);
  const whole = v => Number.isInteger(v) ? fmt(v,0) : fmt(v,step<.2?2:1);
  const ticks = [];
  for (let i=0;i<=Math.round((high-low)/step);i++) {
    const v=Math.round((low+i*step)*1000)/1000;
    ticks.push('<path class="measurement-grid" d="M'+left+' '+y(v)+'H'+right+'"/><text x="'+(left-10)+'" y="'+(y(v)+4)+'" text-anchor="end">'+whole(v)+'</text>');
  }
  const path=points.map((p,i)=>(i===0?'M':'L')+x(p,i).toFixed(2)+' '+y(p.value).toFixed(2)).join('');
  const dense=points.length>70;
  const dots=points.map((p,i)=>'<circle class="measurement-end'+(dense?' dense':'')+'" cx="'+x(p,i)+'" cy="'+y(p.value)+'" r="'+(dense?1.2:3.5)+'"><title>'+
    numDate(p.date)+(p.timed?' '+hm(p.date):'')+' · '+fmt(p.value)+' '+unit+'</title></circle>').join('');
  const sameDay=first.key===last.key;
  let labels;
  if (useRange) {
    labels=rangeTicks(start,end).map(t=>({x:timeX(t.at),label:t.label}));
  } else if (ordered || sameDay) {
    const n=Math.min(points.length,4);
    labels=Array.from({length:n},(_,j)=>{
      const i=n===1?0:Math.round(j*(points.length-1)/(n-1)), p=points[i];
      const year=first.date.getFullYear()!==last.date.getFullYear() && (i===0||i===points.length-1);
      return {x:x(p,i),label:sameDay && p.timed?hm(p.date):numDateShort(p.date)+(year?'.'+String(p.date.getFullYear()).slice(-2):'')};
    });
    if (!ordered && sameDay && n>1) labels=[labels[0],labels.at(-1)];
  } else labels=timeTicks(first.date,last.date).map(t=>({x:timeX(t.at),label:t.label}));
  const axis=labels.map(t=>'<text x="'+t.x+'" y="214" text-anchor="middle">'+t.label+'</text>').join('');
  const goal = !goalVisible ? '' : '<path class="measurement-goal" d="M'+left+' '+y(target)+'H'+right+'"/>';
  return '<figure class="measurement-figure"><svg viewBox="0 0 370 222" role="img" aria-label="'+esc(label+' · '+numDate(start)+' – '+numDate(end))+
    '"><rect class="measurement-surface" x="39" y="9" width="313" height="191" rx="8"/>'+
    ticks.join('')+goal+'<path class="measurement-result" d="'+path+'"/>'+dots+axis+'</svg>'+
    '<figcaption><span class="m-key">Wynik'+(unit?' · '+unit:'')+'</span>'+
    (target!=null?'<span'+(goalVisible?' class="m-key goal-key"':'')+'>Cel · '+fmt(target)+' '+unit+(goalVisible?'':' (poza skalą)')+'</span>':'')+
    '</figcaption></figure>';
}

export function measurementsView({rows, ui, now=new Date(), goalKg, weightUnit='kg', weightFactor=1, height}) {
  const key=Object.hasOwn(metrics,ui.bodyMetric)?ui.bodyMetric:'kg';
  const [label,baseUnit]=metrics[key];
  const unit=baseUnit==='kg'?weightUnit:baseUnit;
  const factor=baseUnit==='kg'?weightFactor:1;
  const changeUnit=unit==='%'?'p.p.':unit;
  const period=ui.bodyPeriod || '12', today=dayKey(now);
  const choices=Object.entries(metrics).map(([k,[name]])=>[k,name]);
  let body=chips(choices,key,'bodyMetric','Rodzaj pomiaru')+chips(periods,period,'bodyPeriod','Okres pomiarów');
  const from=period==='all'?'':period==='custom'?(ui.bodyFrom || monthStartKey(now,12)):monthStartKey(now,Number(period));
  const to=period==='custom'?(ui.bodyTo || today):today;
  let range=null, rangeLabel='';
  if (period==='custom') {
    const start=calendarDate(from), lastDay=calendarDate(to), end=new Date(lastDay);
    end.setHours(23,59,59,999);
    range={start,lastDay,end};
    rangeLabel=numDate(start)+(from===to?'':' – '+numDate(lastDay));
    body+='<form class="measurement-dates" data-form="measureDates"><label>Od<input type="date" name="from" required value="'+esc(ui.dateDraft?.from ?? from)+'" max="'+today+'"></label>'+
      '<label>Do<input type="date" name="to" required value="'+esc(ui.dateDraft?.to ?? to)+'" max="'+today+'"></label>'+
      '<button class="btn tonal" type="submit">Zastosuj</button></form>';
  }
  const history=rows.filter(r=>r.date<=today);
  const all=observationPoints(history,key,factor,height);
  const points=all.filter(p=>p.key>=from && p.key<=to);
  if (!points.length) {
    const message = key==='bmi' && !positive(height) ? 'Uzupełnij wzrost w <a class="link" href="#/ustawienia">ustawieniach</a>, aby zobaczyć BMI.' :
      (range?'Brak pomiarów w zakresie '+rangeLabel+'.':'Brak pomiarów w tym okresie.');
    return '<section class="measurements-view">'+body+'<p class="measurement-empty">'+label+' · '+message+'</p></section>';
  }
  const target=key==='kg' && positive(goalKg) ? goalKg*factor : null;
  const first=points[0], last=points.at(-1);
  const ordered=ui.bodyAxis==='order';
  if(points.length>1) body+=chips([['time','Oś czasu'],['order','Kolejne pomiary']],ordered?'order':'time','bodyAxis','Rozstaw punktów');
  body+=measurementChart(points,target,label,unit,ordered,range);
  const diff=points.length>1 ? 'Zmiana w okresie <strong>'+fmtSigned(last.value-first.value)+' '+changeUnit+'</strong>' :
    'Jeden pomiar <strong>'+fmt(last.value)+' '+unit+'</strong>';
  body+='<div class="measurement-summary">'+diff+'<small>'+(range?'Zakres · '+rangeLabel:numDate(first.date)+(points.length>1?' – '+numDate(last.date):''))+'</small>';
  if (target!=null && last===all.at(-1) && daysBetween(last.date,now)<=7) {
    const recent=history.filter(r=>positive(r.kg) && r.date>=dayKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()-29)))
      .map(r=>({date:calendarDate(r.date),kg:r.kg}));
    if (recent.length>=3 && daysBetween(recent[0].date,recent.at(-1).date)>=7) {
      const projected=forecast(last.value/factor,goalKg,slopePerWeek(recent,now,30),now);
      if (projected) body+='<small>Przy tempie z 30 dni cel wypada około '+numDate(projected)+'.</small>';
    }
  }
  body+='</div>';
  const limit=ui.bodyLimit||20;
  const tableRows=points.slice(-limit).reverse().map((p,j)=>{
    const prior=points[points.length-2-j];
    return '<tr><td><time datetime="'+(p.timed?p.date.toISOString():p.key)+'">'+shortDate(p.date)+' '+p.date.getFullYear()+
      (p.timed?' · '+hm(p.date):'')+'</time></td><td>'+fmt(p.value)+'</td><td>'+(prior?fmtSigned(p.value-prior.value):'—')+'</td></tr>';
  }).join('');
  body+='<table class="measurements-table" aria-label="Historia: '+label+'"><thead><tr><th scope="col">Data</th><th scope="col">Pomiar'+
    (unit?' ('+unit+')':'')+'</th><th scope="col">Zmiana'+(changeUnit?' ('+changeUnit+')':'')+'</th></tr></thead><tbody>'+tableRows+'</tbody></table>';
  if(points.length>limit) body+='<button type="button" class="text-btn" data-act="bodyMore">Pokaż starsze pomiary</button>';
  return '<section class="measurements-view">'+body+'</section>';
}
