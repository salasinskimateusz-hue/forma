// Wyliczenia: serie dzienne, średnie kroczące, tempo, stagnacja, prognoza, BMI, BMR
// oraz model składu ciała Xiaomi Home S400 (port formuł z arkusza, Bodymiscale 2026.10.5).
import { DAY, startOfDay, dayKey } from './util.js';

export const complete = m => m.kg > 0 && m.z50 > 0 && m.z250 > 0 && m.bpm > 0;

export function flagsOf(m, active) {
  const f = [];
  if (m.excluded) f.push('wykluczony');
  if (m.profile === 'unknown') f.push('profil unknown');
  else if (m.profile !== active) f.push('profil ' + m.profile);
  if (m.incomplete) f.push('niepełny pomiar');
  if (m.note) f.push(m.note);
  if (m.kg != null && !m.incomplete) {
    if (!m.z50 && !m.z250) f.push('bez BIA');
    else if (!m.z50 || !m.z250) f.push(!m.z50 ? 'brak 50 kHz' : 'brak 250 kHz');
    if (!m.bpm) f.push('brak tętna');
  }
  return f;
}

/** Jeden punkt na dzień: najwcześniejszy poprawny pomiar (ważenie poranne). Rosnąco. */
export function daily(ms) {
  const map = new Map();
  for (const m of ms.filter(x => x.valid).sort((a, b) => a.ts - b.ts)) {
    const k = dayKey(m.ts);
    if (!map.has(k)) map.set(k, { date: startOfDay(m.ts), kg: m.kg, m });
  }
  return [...map.values()];
}

/** Średnia z okna kalendarzowego `w` dni kończącego się na każdym punkcie. */
export function rollingMean(days, w) {
  return days.map((d, i) => {
    let s = 0, n = 0;
    for (let j = i; j >= 0; j--) {
      if ((d.date - days[j].date) / DAY >= w) break;
      s += days[j].kg; n++;
    }
    return s / n;
  });
}

/** Średnia z dni (end − offset − w, end − offset]. */
export function windowMean(days, end, w, offset = 0) {
  const hi = startOfDay(end).getTime() - offset * DAY;
  const lo = hi - w * DAY;
  const v = days.filter(d => d.date.getTime() > lo && d.date.getTime() <= hi).map(d => d.kg);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Tempo w kg/tydzień z regresji liniowej po ostatnich `w` dniach. */
export function slopePerWeek(days, end, w) {
  const e = startOfDay(end).getTime();
  const pts = days.filter(d => (e - d.date.getTime()) / DAY < w);
  if (pts.length < 3) return null;
  const xs = pts.map(p => p.date.getTime() / DAY), ys = pts.map(p => p.kg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return den ? (num / den) * 7 : null;
}

/** Stagnacja: od ilu dni średnia 7-dniowa mieści się w przedziale węższym niż `threshold` kg. */
export function stagnation(days, { threshold = 0.2, minDays = 10 } = {}) {
  if (days.length < 2) return null;
  const ma = rollingMean(days, 7);
  let lo = ma[ma.length - 1], hi = lo, from = ma.length - 1;
  for (let j = ma.length - 2; j >= 0; j--) {
    const nlo = Math.min(lo, ma[j]), nhi = Math.max(hi, ma[j]);
    if (Math.round((days[j + 1].date - days[j].date) / DAY) > 3 || nhi - nlo >= threshold) break;
    lo = nlo; hi = nhi; from = j;
  }
  const span = Math.round((days[days.length - 1].date - days[from].date) / DAY) + 1;
  return span >= minDays && days.length - from >= Math.ceil(span / 2) ? { days: span, since: days[from].date, threshold, minDays } : null;
}

export function forecast(current, goal, tempo, now = new Date()) {
  if (current == null || goal == null || tempo == null || tempo > -0.05 || current <= goal) return null;
  const weeks = (current - goal) / -tempo;
  if (weeks > 520) return null;
  return new Date(now.getTime() + weeks * 7 * DAY);
}

export function ageAt(birth, date) {
  if (!birth) return null;
  let a = date.getFullYear() - birth.getFullYear();
  const m = date.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && date.getDate() < birth.getDate())) a--;
  return a;
}

export const bmi = (kg, cm) => (kg && cm ? kg / (cm / 100) ** 2 : null);

/** Spoczynkowy wydatek energetyczny wg Mifflina–St Jeora (kcal/dobę). */
export function bmr(kg, cm, age, sex) {
  if (!kg || !cm || age == null || !sex) return null;
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'f' ? -161 : 5);
}

// ---------- Model Xiaomi Home S400 (identyczny z formułami w kolumnach G–I arkusza) ----------

/** ROUND z Arkuszy Google: połówki od zera. */
const r1 = v => Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9) / 10;
const clamp = (lo, hi, v) => Math.max(lo, Math.min(hi, v));

/**
 * @param {{kg:number, z50:number, z250?:number, heightCm:number, age:number, sex:'m'|'f'}} p
 * @returns {{fatPct:number|null, muscleKg:number|null, waterPct:number|null}} procenty jako 28.1 (nie 0.281)
 */
export function xiaomiS400(p) {
  const { kg: m, z50: low, z250: high, heightCm: h, age, sex } = p;
  const out = { fatPct: null, muscleKg: null, waterPct: null };
  if (!(m > 0) || !(low > 0) || !(h > 0) || age == null || !sex) return out;
  const fatmass = sex === 'f'
    ? (-3332 * h + 7509 * m + 196 * age + 72 * low + 227193) / 10000
    : (-3315 * h + 6216 * m + 183 * age + 85 * low + 225540) / 10000;
  const fatFrac = clamp(3, 55, r1(100 * fatmass / m)) / 100;
  out.fatPct = Math.round(fatFrac * 1000) / 10;
  if (!(high > 0)) return out;
  const sh = Math.sqrt(h), sm = Math.sqrt(m), sl = Math.sqrt(low), sH = Math.sqrt(high);
  const lean = r1(m - r1(fatFrac * m));
  const bone = r1((118543 * h + 26106 * m - 45544 * low + 48749 * high - 2271994 * sh - 155662 * sm + 2151182 * sl - 2248649 * sH + 12272558) / 1e6);
  out.muscleKg = clamp(7, 141.5, r1(lean - (bone < 0.3 ? 0 : Math.min(5, bone))));
  const solids = r1((160696 * h + 28769 * m - 60093 * low + 65412 * high - 3163648 * sh - 169504 * sm + 2860478 * sl - 3043837 * sH + 18045896) / 1e6);
  const firstwater = r1(r1((2935892 * h + 149065 * m - 468183 * low + 589094 * high - 63286091 * sh - 778045 * sm + 23941529 * sl - 29784715 * sH + 424044966) / 1e6) + 3 * m / 100);
  const waterkg = r1(clamp(20, 85, r1(firstwater / m * 100)) * m / 100);
  const proteinpct = clamp(5, 32, r1((lean - solids - waterkg) / m * 100));
  const protein = r1(proteinpct * m / 100);
  out.waterPct = r1(r1(lean - solids - protein) / m * 100);
  return out;
}
