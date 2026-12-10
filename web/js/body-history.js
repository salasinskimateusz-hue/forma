import {bmi} from './calc.js';
import {dayKey} from './util.js';
import {calendarDate} from './volume.js';

const positive=n=>Number.isFinite(n) && n>0;

export function measures(girths, daily) {
  const values = new Map();
  for (const g of girths) {
    const date = calendarDate(g.date);
    if (!date) continue;
    const key = dayKey(date);
    const row = values.get(key) || { date:key };
    for (const metric of ['waist','abdomen','hip','chest','arm','thigh','calf','neck','kg']) if (+g[metric] > 0) row[metric] = +g[metric];
    if (g.note) row.note = g.note;
    values.set(key, row);
  }
  for (const d of daily) {
    const key = dayKey(d.date);
    values.set(key, {...values.get(key), date:key, kg:d.kg});
  }
  return [...values.values()].sort((a,b) => a.date.localeCompare(b.date));
}
export function measurementHistory(girths, daily, readings, height) {
  const rows = new Map(measures(girths, daily).map(row => [row.date,row]));
  // Dla każdej miary z BIA wybierz pierwszy dostępny odczyt dnia z aktywnego profilu.
  for (const m of readings.filter(m=>m.valid).sort((a,b)=>a.ts-b.ts)) {
    const key = dayKey(m.ts);
    const row = rows.get(key) || {date:key};
    (row.readings ||= []).push(m);
    for (const name of ['fatPct','muscleKg','waterPct']) {
      if (row[name] == null && positive(m[name])) row[name] = m[name];
    }
    rows.set(key,row);
  }
  for (const row of rows.values()) row.bmi = positive(height) ? bmi(row.kg,height) : null;
  return [...rows.values()].sort((a,b)=>a.date.localeCompare(b.date));
}

export function observationPoints(rows,key,factor=1,height) {
  return rows.flatMap(r=>{
    const readings=(r.readings||[]).flatMap(m=>{
      const value=key==='bmi'?(positive(height) && positive(m.kg)?bmi(m.kg,height):null):m[key];
      return positive(value)?[{key:r.date,date:m.ts,value:value*factor,timed:true}]:[];
    });
    return readings.length?readings:positive(r[key])?[{key:r.date,date:calendarDate(r.date),value:r[key]*factor}]:[];
  });
}
