import { DAY, dayKey, esc, fmt, fmtSigned, hm, numDate, shortDate } from './util.js';
import { calendarDate, volumeCard } from './volume.js';

const metrics = {
  waist: ['Talia', 'cm'], abdomen: ['Brzuch', 'cm'], hip: ['Biodra', 'cm'],
  chest: ['Klatka', 'cm'], arm: ['Ramię', 'cm'], thigh: ['Udo', 'cm'],
  calf: ['Łydka', 'cm'], neck: ['Szyja', 'cm'], kg: ['Masa', 'kg'],
};
const note = text => '<p class="trend-note">'+text+'</p>';
const dateLabel = key => numDate(calendarDate(key));
function select(label, field, choices, current) {
  return '<label class="field trend-field">'+label+'<select data-explore="'+field+'">'+
    choices.map(([key,name]) => '<option value="'+esc(key)+'"'+(key===current?' selected':'')+'>'+esc(name)+'</option>').join('')+
    '</select></label>';
}

export function measures(girths, daily) {
  const values = new Map();
  for (const g of girths) {
    const date = calendarDate(g.date);
    if (!date) continue;
    const key = dayKey(date);
    const row = values.get(key) || { date:key };
    for (const metric of Object.keys(metrics)) if (+g[metric] > 0) row[metric] = +g[metric];
    if (g.note) row.note = g.note;
    values.set(key, row);
  }
  for (const d of daily) {
    const key = dayKey(d.date);
    values.set(key, {...values.get(key), date:key, kg:d.kg});
  }
  return [...values.values()].sort((a,b) => a.date.localeCompare(b.date));
}
export function lineSeries(rows, key) {
  return rows.filter(r => r[key] > 0).map(r => ({ t:+calendarDate(r.date), v:r[key] }));
}

function linesChart(lines, unit, start, end) {
  const points = lines.flatMap(l => l.points);
  if (!points.length) return '';
  const min = Math.min(...points.map(p=>p.v)), max = Math.max(...points.map(p=>p.v));
  const pad = Math.max(.5, (max-min)*.12);
  const low = Math.floor(min-pad), high = Math.ceil(max+pad);
  const left=48, right=345, top=18, bottom=112;
  const x = t => left+(right-left)*(t-start)/Math.max(1,end-start);
  const y = v => bottom-(v-low)/(high-low)*(bottom-top);
  const axis = [low,(low+high)/2,high].map(v=>'<path class="c-grid" d="M'+left+' '+y(v)+'H'+right+
    '"/><text class="c-lbl" x="'+(left-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+fmt(v,Number.isInteger(v)?0:1)+'</text>').join('');
  const marks = lines.map(({points},i)=>{
    let path='';
    const dots=points.map((p,j)=>{
      path+=(j && p.t-points[j-1].t<=45*DAY?'L':'M')+x(p.t).toFixed(2)+' '+y(p.v).toFixed(2);
      return '<circle cx="'+x(p.t)+'" cy="'+y(p.v)+'" r="3.4"/>';
    }).join('');
    return '<g class="measure-line line-'+i+'"><path d="'+path+'" fill="none" stroke-width="2"/>'+dots+'</g>';
  }).join('');
  return '<svg class="chart measure-chart" viewBox="0 0 360 142" role="img" aria-label="'+
    esc(lines.map(l=>l.name).join(' i ')+', '+unit)+'"><text class="c-lbl" x="0" y="12">'+unit+'</text>'+axis+marks+
    '<text class="c-lbl" x="'+left+'" y="139">'+shortDate(new Date(start))+'</text>'+
    '<text class="c-lbl" x="'+right+'" y="139" text-anchor="end">'+shortDate(new Date(end))+'</text></svg>';
}

function waistCard(allRows, start, end, training) {
  const records = allRows.filter(r=>r.waist>0 && +calendarDate(r.date)<=end);
  const current = records.at(-1), previous = records.at(-2);
  if (!current || +calendarDate(current.date)<start) return '';
  let content = '<h2 class="h-card">Zmiana talii</h2>';
  if (!previous) return '<section class="trend-panel">'+content+
    '<p class="trend-value">'+fmt(current.waist)+' cm</p>'+note(dateLabel(current.date)+' · pierwszy pomiar')+'</section>';
  const days = training.map(d=>({date:calendarDate(d.date),sets:d.sets}));
  function interval(a,b) {
    const first = calendarDate(a.date), last = calendarDate(b.date);
    const sessions = days.filter(d=>d.date && d.date > first && d.date <= last);
    return 'dni: '+sessions.length+' · serie: '+sessions.reduce((sum,d)=>sum+d.sets,0);
  }
  const point = r => '<div><span>'+dateLabel(r.date)+'</span><strong>'+fmt(r.waist)+' <small>cm</small></strong></div>';
  content += '<div class="waist-pair">'+point(previous)+'<span aria-hidden="true">→</span>'+point(current)+'</div>'+
    '<p class="waist-delta">Zmiana <b>'+fmtSigned(current.waist-previous.waist)+' cm</b></p>'+
    note('Treningi między pomiarami · '+interval(previous,current))+
    (current.note ? note(esc(current.note)) : '');
  const earlier = records.slice(1,-1).map((b,i) => {
    if (+calendarDate(b.date)<start) return '';
    const a=records[i];
    return '<li><span>'+dateLabel(a.date)+' → '+dateLabel(b.date)+'<small>'+interval(a,b)+
      '</small></span><strong>'+fmtSigned(b.waist-a.waist)+' cm</strong></li>';
  }).reverse().join('');
  if (earlier) content += '<details data-keep="waist"><summary>Wcześniejsze zmiany talii</summary><ul class="metric-list">'+earlier+'</ul></details>';
  return '<section class="trend-panel">'+content+'</section>';
}

export function compositionRows(m, muscleLabel = fmt(m.muscleKg)+' kg') {
  const fields = [['Tkanka tłuszczowa',m.fatPct,fmt(m.fatPct)+'%'],['Masa mięśniowa',m.muscleKg,muscleLabel],
    ['Woda w organizmie',m.waterPct,fmt(m.waterPct)+'%']];
  return '<dl class="composition-rows">'+fields.map(([name,v,text])=>
    '<div><dt>'+name+'</dt><dd>'+(v==null?'—':text)+'</dd></div>').join('')+'</dl>';
}

function compositionCard(ms, start, end, ui) {
  const history=ms.filter(m=>m.valid && +m.ts>=start && +m.ts<=end &&
    [m.fatPct,m.muscleKg,m.waterPct].some(v=>v!=null)).sort((a,b)=>b.ts-a.ts);
  if (!history.length) return '';
  const current = history.find(m=>String(+m.ts)===ui.reading) || history[0];
  const stamp = m => numDate(m.ts)+' · '+hm(m.ts);
  return '<section class="trend-panel"><h2 class="h-card">Skład ciała</h2>'+note(stamp(current)+' · szacunki z S400')+
    compositionRows(current)+(history.length>1 ? '<details data-keep="composition"><summary>Inne pomiary</summary>'+
      select('Data i godzina','reading',history.map(m=>[String(+m.ts),stamp(m)]),String(+current.ts))+'</details>' : '')+'</section>';
}

function bodyHistory(rows, ui, start, end) {
  const keys=Object.keys(metrics).filter(k=>rows.some(r=>r[k]>0));
  if (!keys.some(k=>k!=='kg')) return '';
  const primary=keys.includes(ui.measure)?ui.measure:keys[0];
  const second=keys.includes(ui.compare) && ui.compare!==primary ? ui.compare : '';
  const choices=keys.map(k=>[k,metrics[k][0]]);
  const series=[primary,second].filter(Boolean).map(k=>({name:metrics[k][0], unit:metrics[k][1], points:lineSeries(rows,k)}));
  const relative=!!second && series[0].unit!==series[1].unit;
  const display=relative ? series.map(l=>({...l,points:l.points.map(p=>({...p,v:(p.v/l.points[0].v-1)*100}))})) : series;
  const unit=relative?'%':series[0].unit;
  const visibleRows=rows.filter(r=>r[primary]>0 || (second && r[second]>0)).reverse();
  const latest=rows.filter(r=>r[primary]>0).at(-1);
  const value = (r,k) => r[k]>0 ? fmt(r[k])+' '+metrics[k][1] : '—';
  return '<section class="trend-panel"><a class="link" href="#/pomiary">Zobacz wykresy masy i obwodów →</a>'+
    '<details data-keep="bodyOverlay"><summary>Porównanie miar na jednym wykresie</summary>'+
    select('Pomiar','measure',choices,primary)+
    note('Ostatni pomiar · '+dateLabel(latest.date)+' · '+value(latest,primary))+
    (second || series[0].points.length>1 ? linesChart(display,unit,start,end) : note('Jeden pomiar w tym zakresie. Wybierz dłuższy okres, aby zobaczyć przebieg.'))+
    (second?'<div class="measure-legend"><span>'+series[0].name+'</span><span>'+series[1].name+'</span></div>':'')+
    (relative?note('Każda linia pokazuje zmianę procentową od swojego pierwszego pomiaru w okresie.'):'')+
    '<details data-keep="compare"'+(second?' open':'')+'><summary>Porównaj z drugim pomiarem</summary>'+
    select('Drugi pomiar','compare',[['','Brak'],...choices.filter(([k])=>k!==primary)],second)+'</details>'+
    '<details data-keep="dates"><summary>Daty i wartości</summary><ul class="metric-list">'+visibleRows.map(r=>
      '<li><span>'+dateLabel(r.date)+(r.note?'<small>'+esc(r.note)+'</small>':'')+'</span><strong>'+
      value(r,primary)+(second?'<small>'+value(r,second)+'</small>':'')+'</strong></li>').join('')+'</ul></details></details></section>';
}

function exerciseHistory(days, ui, start, end) {
  const names=[...new Set(days.flatMap(d=>Object.keys(d.lifts||{}).filter(k=>d.lifts[k].length)))].sort((a,b)=>a.localeCompare(b,'pl'));
  if (!names.length) return '';
  const name=names.includes(ui.exercise)?ui.exercise:names[0];
  const sessions=days.filter(d=>d.lifts?.[name]?.length).sort((a,b)=>a.date.localeCompare(b.date));
  const loads=new Map();
  for (const d of sessions) for (const w of new Set(d.lifts[name].map(p=>p[0]))) loads.set(w,1+(loads.get(w)||0));
  const weights=[...loads.keys()].sort((a,b)=>loads.get(b)-loads.get(a)||b-a);
  const kg=weights.includes(ui.load)?ui.load:weights[0];
  const points=sessions.flatMap(d=>{
    const reps=d.lifts[name].filter(p=>p[0]===kg).map(p=>p[1]);
    return reps.length?[{t:+calendarDate(d.date),v:Math.max(...reps)}]:[];
  });
  return '<details class="trend-panel secondary-panel" data-keep="exercise"><summary>Powtórzenia w ćwiczeniu</summary>'+
    select('Ćwiczenie','exercise',names.map(n=>[n,n]),name)+
    select('Obciążenie','load',weights.map(w=>[w,fmt(w)+' kg']),kg)+
    note('Najwięcej powtórzeń w jednej serii przy wybranym obciążeniu.')+
    linesChart([{points,name}],'powt.',start,end)+'<ul class="metric-list">'+points.slice().reverse().map(p=>
      '<li><span>'+numDate(new Date(p.t))+'</span><strong>'+p.v+' powt.</strong></li>').join('')+'</ul></details>';
}

export function explore(raw, daily, ms, ui, start, end, bodyOnly=false) {
  const training=raw?.training || [];
  const all=measures(raw?.girths || [],daily);
  const inRange=value=>{ const date=calendarDate(value); return date && +date>=start && +date<=end; };
  const rows=all.filter(r=>inRange(r.date));
  const days=training.filter(d=>inRange(d.date));
  return (training.length && !bodyOnly ? volumeCard(days,start,end,ui.bucket)+exerciseHistory(days,ui,start,end) : '')+
    waistCard(all,start,end,training)+compositionCard(ms,start,end,ui)+bodyHistory(rows,ui,start,end);
}
