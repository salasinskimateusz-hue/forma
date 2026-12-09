import { dayKey, daysBetween, esc, fmt, fmtInt, fmtSigned, MON, numDate, shortDate, startOfDay } from './util.js';

const warsawDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit',
});

// Obwody z arkusza mogą przyjść jako północ w Warszawie zapisana w UTC.
export function calendarDate(value) {
  if (!value) return null;
  const text = String(value);
  let key = text;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const instant = new Date(value);
    if (!Number.isFinite(+instant)) return null;
    key = warsawDate.format(instant);
  }
  const date = new Date(key + 'T00:00:00');
  return Number.isFinite(+date) ? date : null;
}

function shift(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function bucketStart(date, unit) {
  if (unit === 'week') return shift(date, -(date.getDay() + 6) % 7);
  if (unit === 'month') return new Date(date.getFullYear(), date.getMonth(), 1);
  if (unit === 'year') return new Date(date.getFullYear(), 0, 1);
  return startOfDay(date);
}

function nextBucket(date, unit) {
  if (unit === 'month') return new Date(date.getFullYear(), date.getMonth() + 1, 1);
  if (unit === 'year') return new Date(date.getFullYear() + 1, 0, 1);
  return shift(date, unit === 'week' ? 7 : 1);
}

export function trainingVolume(days, start, end) {
  const from = startOfDay(new Date(start)), to = startOfDay(new Date(end));
  const span = daysBetween(from, to) + 1;
  const unit = span <= 7 ? 'day' : span <= 91 ? 'week' : span <= 730 ? 'month' : 'year';
  const buckets = new Map();
  for (let date = bucketStart(from, unit); date <= to; date = nextBucket(date, unit)) {
    const next = nextBucket(date, unit);
    const first = new Date(Math.max(+date, +from));
    const last = new Date(Math.min(+shift(next, -1), +to));
    buckets.set(dayKey(date), { key: dayKey(date), first, last, partial: date < from || next > to,
      kg: 0, counted: 0, sets: 0, days: 0 });
  }
  for (const day of days) {
    const date = calendarDate(day.date);
    if (!date || date < from || date > to) continue;
    const bucket = buckets.get(dayKey(bucketStart(date, unit)));
    bucket.days++;
    bucket.sets += day.sets || 0;
    for (const sets of Object.values(day.lifts || {})) {
      for (const [weight, reps] of sets) {
        if (Number.isFinite(weight) && weight > 0 && Number.isFinite(reps) && reps > 0) {
          bucket.kg += weight * reps;
          bucket.counted++;
        }
      }
    }
  }
  return { unit, buckets: [...buckets.values()] };
}

const unitNames = {day:'Dziennie', week:'Tygodniowo', month:'Miesięcznie', year:'Rocznie'};
function period(b) {
  return +b.first === +b.last ? numDate(b.first) : shortDate(b.first) +
    (b.first.getFullYear() !== b.last.getFullYear() ? ' ' + b.first.getFullYear() : '') +
    ' – ' + shortDate(b.last) + ' ' + b.last.getFullYear();
}
function tick(b, unit) {
  if (unit === 'year') return String(b.first.getFullYear());
  if (unit === 'month') return MON[b.first.getMonth()] + ' ' + String(b.first.getFullYear()).slice(-2);
  return shortDate(b.first);
}
const result = b => b.counted ? fmtInt(b.kg) + ' kg' : b.days ? 'Brak serii z ciężarem' : 'Brak wpisów';

export function volumeCard(days, start, end, selection) {
  const { unit, buckets } = trainingVolume(days, start, end);
  const active = buckets.find(b => b.key === selection) || buckets.filter(b => b.days).at(-1);
  const title = '<h2 class="h-card">Objętość treningowa</h2>';
  if (!active) return '<section class="trend-panel">'+title+'<p class="trend-note">Brak wpisów GymRun w tym okresie.</p></section>';
  const peak = Math.max(...buckets.map(b => b.kg));
  const chartUnit = peak >= 1000 ? 't' : 'kg';
  const factor = chartUnit === 't' ? 1000 : 1;
  const ceiling = Math.max(2, Math.ceil(peak / factor / 2) * 2);
  const bars = buckets.map(b => {
    const name = period(b) + ' · ' + result(b);
    return '<button type="button" class="volume-bar" aria-pressed="'+(b === active)+'" aria-label="'+
      esc(name)+'" title="'+esc(name)+'" data-act="volume" data-v="'+b.key+'"><span style="height:'+
      (100*b.kg/factor/ceiling).toFixed(2)+'%"></span></button>';
  }).join('');
  const complete = buckets.filter(b => !b.partial);
  const prev = complete.at(-2), last = complete.at(-1);
  const ticks = [...new Set([0,Math.floor(buckets.length/2),buckets.length-1])];
  const comparison = prev?.counted && last?.counted && unit === 'week'
    ? '<p class="trend-note">Dwa ostatnie pełne tygodnie: '+fmt(prev.kg/1000)+' → '+fmt(last.kg/1000)+
      ' t ('+fmtSigned((last.kg/prev.kg-1)*100,0)+'%).</p>' : '';
  return '<section class="trend-panel volume-panel">'+title+
    '<p class="trend-note">'+unitNames[unit]+' · ciężar × powtórzenia, suma wszystkich ćwiczeń</p>'+
    '<div class="volume-plot"><div class="volume-scale" aria-hidden="true"><span>'+ceiling+' '+chartUnit+
    '</span><span>'+ceiling/2+'</span><span>0</span></div><div class="volume-bars">'+bars+'</div></div>'+
    '<div class="volume-axis" aria-hidden="true">'+ticks.map(i=>'<span>'+tick(buckets[i],unit)+'</span>').join('')+'</div>'+
    '<div class="volume-readout" aria-live="polite"><div><strong>'+period(active)+'</strong><span>'+
    (active.partial ? 'Okres niepełny · ' : '')+'Dni treningowe: '+active.days+' · serie: '+active.sets+
    '</span></div><b>'+result(active)+'</b></div>'+comparison+
    '<details data-keep="volume"><summary>Historia objętości</summary><p class="trend-note">Tonaż obejmuje serie z zapisanym dodatnim ciężarem i liczbą powtórzeń.</p>'+
    '<ul class="metric-list">'+[...buckets].reverse().map(b=>'<li><span>'+period(b)+
    (b.partial?' · część okresu':'')+'<small>Serie uwzględnione: '+b.counted+' z '+b.sets+
    '</small></span><strong>'+result(b)+'</strong></li>').join('')+'</ul></details></section>';
}
