import { bmi, forecast, slopePerWeek } from './calc.js';
import { measures } from './explore.js';
import { calendarDate } from './volume.js';
import { DAY, dayKey, daysBetween, esc, fmt, fmtSigned, numDate, numDateShort, pad, shortDate, startOfDay } from './util.js';

const metrics = {
  kg: ['Masa ciała','kg'], neck: ['Szyja / kark','cm'], chest: ['Klatka piersiowa','cm'],
  waist: ['Talia','cm'], abdomen: ['Brzuch','cm'], hip: ['Biodra','cm'], thigh: ['Udo','cm'],
  calf: ['Łydka','cm'], arm: ['Ramię / biceps','cm'], fatPct: ['Zawartość tłuszczu','%'],
  bmi: ['BMI',''], muscleKg: ['Masa mięśniowa','kg'], waterPct: ['Woda','%'],
};
const periods = [['all','Od początku'],['12','1 rok'],['6','6 miesięcy'],['3','3 miesiące'],['1','1 miesiąc'],['custom','Wybierz daty']];
const positive = n => Number.isFinite(n) && n > 0;

export function measurementHistory(girths, daily, readings, height) {
  const rows = new Map(measures(girths, daily).map(row => [row.date,row]));
  // Dla każdej miary z BIA wybierz pierwszy dostępny odczyt dnia z aktywnego profilu.
  for (const m of readings.filter(m=>m.valid).sort((a,b)=>a.ts-b.ts)) {
    const key = dayKey(m.ts);
    const row = rows.get(key) || {date:key};
    for (const name of ['fatPct','muscleKg','waterPct']) {
      if (row[name] == null && positive(m[name])) row[name] = m[name];
    }
    rows.set(key,row);
  }
  for (const row of rows.values()) row.bmi = positive(height) ? bmi(row.kg,height) : null;
  return [...rows.values()].sort((a,b)=>a.date.localeCompare(b.date));
}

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
      const date = new Date(first);
      date.setDate(first.getDate()+Math.round(i*days/(count-1)));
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

function measurementChart(points, target, label, unit) {
  const first=points[0], last=points.at(-1);
  let min=first.value, max=min;
  for (const p of points) { min=Math.min(min,p.value); max=Math.max(max,p.value); }
  if (target!=null) { min=Math.min(min,target); max=Math.max(max,target); }
  const rough=Math.max(.4, max-min)/4;
  const scale=10 ** Math.floor(Math.log10(rough));
  const step=([1,2,2.5,5,10].find(n=>n*scale>=rough) || 10)*scale;
  let low=Math.floor(min/step)*step, high=Math.ceil(max/step)*step;
  if (high-low < step/2) { low-=step; high+=step; }
  const left=47, right=343, top=24, bottom=186;
  const x = t => +last.date === +first.date ? (left+right)/2 : left+(t-first.date)/(last.date-first.date)*(right-left);
  const y = v => bottom-(v-low)/(high-low)*(bottom-top);
  const whole = v => Number.isInteger(v) ? fmt(v,0) : fmt(v,step<.2?2:1);
  const ticks = [];
  for (let i=0;i<=Math.round((high-low)/step);i++) {
    const v=Math.round((low+i*step)*1000)/1000;
    ticks.push('<path class="measurement-grid" d="M'+left+' '+y(v)+'H'+right+'"/><text x="'+(left-10)+'" y="'+(y(v)+4)+'" text-anchor="end">'+whole(v)+'</text>');
  }
  const point = p => x(p.date).toFixed(2)+' '+y(p.value).toFixed(2);
  let path='M'+point(first), bridges='';
  for (let i=1;i<points.length;i++) {
    const a=points[i-1], b=points[i];
    if (daysBetween(a.date,b.date)>45) {
      bridges+='<path class="measurement-gap" d="M'+point(a)+'L'+point(b)+'"/>';
      path+='M'+point(b);
    } else path+='L'+point(b);
  }
  const ends = [...new Set([first,last])].map(p=>'<circle class="measurement-end" cx="'+x(p.date)+'" cy="'+y(p.value)+'" r="5.6"/>').join('');
  const axis = timeTicks(first.date,last.date).map(t=>'<text x="'+x(t.at)+'" y="214" text-anchor="middle">'+t.label+'</text>').join('');
  const goal = target==null ? '' : '<path class="measurement-goal" d="M'+left+' '+y(target)+'H'+right+'"/>';
  return '<figure class="measurement-figure"><svg viewBox="0 0 370 222" role="img" aria-label="'+esc(label+' · '+numDate(first.date)+' – '+numDate(last.date))+
    '"><rect class="measurement-surface" x="39" y="9" width="313" height="191" rx="8"/>'+
    ticks.join('')+goal+bridges+'<path class="measurement-result" d="'+path+'"/>'+ends+axis+'</svg>'+
    '<figcaption><span class="m-key">Wynik'+(unit?' · '+unit:'')+'</span>'+
    (target!=null?'<span class="m-key goal-key">Cel · '+fmt(target)+' '+unit+'</span>':'')+
    (bridges?'<span class="m-key gap-key">Przerwa ponad 45 dni</span>':'')+'</figcaption></figure>';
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
  if (period==='custom') {
    body+='<form class="measurement-dates" data-form="measureDates"><label>Od<input type="date" name="from" required value="'+esc(from)+'" max="'+today+'"></label>'+
      '<label>Do<input type="date" name="to" required value="'+esc(to)+'" max="'+today+'"></label>'+
      '<button class="btn tonal" type="submit">Zastosuj</button></form>';
  }
  const history=rows.filter(r=>positive(r[key]) && r.date<=today);
  const all=history.map((r,i)=>({key:r.date,date:calendarDate(r.date),value:r[key]*factor,
    delta:i?(r[key]-history[i-1][key])*factor:null}));
  const points=all.filter(p=>p.key>=from && p.key<=to);
  if (!points.length) {
    const message = key==='bmi' && !positive(height) ? 'Uzupełnij wzrost w <a class="link" href="#/ustawienia">ustawieniach</a>, aby zobaczyć BMI.' :
      'Brak pomiarów w tym okresie.';
    return '<section class="measurements-view">'+body+'<p class="measurement-empty">'+label+' · '+message+'</p></section>';
  }
  const target=key==='kg' && positive(goalKg) ? goalKg*factor : null;
  const first=points[0], last=points.at(-1);
  body+=measurementChart(points,target,label,unit);
  const diff=points.length>1 ? 'Zmiana w okresie <strong>'+fmtSigned(last.value-first.value)+' '+changeUnit+'</strong>' :
    'Jeden pomiar <strong>'+fmt(last.value)+' '+unit+'</strong>';
  body+='<div class="measurement-summary">'+diff+'<small>'+numDate(first.date)+(points.length>1?' – '+numDate(last.date):'')+'</small>';
  if (target!=null && last===all.at(-1) && daysBetween(last.date,now)<=7) {
    const recent=history.filter(r=>r.date>=dayKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()-29)))
      .map(r=>({date:calendarDate(r.date),kg:r.kg}));
    if (recent.length>=3 && daysBetween(recent[0].date,recent.at(-1).date)>=7) {
      const projected=forecast(last.value/factor,goalKg,slopePerWeek(recent,now,30),now);
      if (projected) body+='<small>Przy tempie z 30 dni cel wypada około '+numDate(projected)+'.</small>';
    }
  }
  body+='</div>';
  const limit=ui.bodyLimit||20;
  const tableRows=points.slice().reverse().slice(0,limit).map(p=>'<tr><td><time datetime="'+p.key+'">'+shortDate(p.date)+' '+p.date.getFullYear()+'</time></td>'+
    '<td>'+fmt(p.value)+'</td><td>'+(p.delta==null?'—':fmtSigned(p.delta))+'</td></tr>').join('');
  body+='<table class="measurements-table" aria-label="Historia: '+label+'"><thead><tr><th scope="col">Data</th><th scope="col">Pomiar'+
    (unit?' ('+unit+')':'')+'</th><th scope="col">Zmiana'+(changeUnit?' ('+changeUnit+')':'')+'</th></tr></thead><tbody>'+tableRows+'</tbody></table>';
  if(points.length>limit) body+='<button type="button" class="text-btn" data-act="bodyMore">Pokaż starsze pomiary</button>';
  return '<section class="measurements-view">'+body+'</section>';
}
