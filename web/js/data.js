// Źródła danych: arkusz Google (przez Apps Script), import pliku .xlsx, mapowanie kolumn na model pomiaru.
import { dayKey, parseNum, parseDate } from './util.js';
import { ageAt, xiaomiS400 } from './calc.js';

// ---------- Mapowanie arkusza ----------

const norm = s => String(s ?? '').trim().toLowerCase();

function pick(headers, test, fallback) {
  const i = headers.findIndex(test);
  return i >= 0 ? i : fallback;
}

/** Profil: pary klucz–wartość (pionowo, jak w zakładce „Profil”) albo nagłówki w 1. wierszu. */
export function parseProfile(rows) {
  rows = (rows || []).filter(r => r && r.length);
  const vertical = rows.map(r => [r[0], r[1]]);
  const horizontal = rows.length >= 2 ? rows[0].map((k, i) => [k, rows[1][i]]) : [];
  const score = pairs => pairs.filter(([k]) => /wzrost|height|urodz|birth|płeć|plec|sex/.test(norm(k))).length;
  const pairs = score(horizontal) > score(vertical) ? horizontal : vertical;
  const p = { heightCm: null, birthDate: null, sex: null, weightProfile: null, method: null, raw: [] };
  for (const [k, v] of pairs) {
    const key = norm(k);
    if (!key) continue;
    p.raw.push([String(k), v]);
    if (key === 'korekty w bazie' && /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+\/edit#gid=\d+$/.test(String(v))) p.reviewUrl = String(v);
    if (/wzrost|height/.test(key)) { let h = parseNum(v); if (h && h < 3) h *= 100; p.heightCm = h; }
    else if (/urodz|birth/.test(key)) p.birthDate = parseDate(v);
    else if (/płeć|plec|sex|gender/.test(key)) p.sex = /^(k|f|w)/i.test(String(v).trim()) ? 'f' : 'm';
    else if (/profil wagi|profil|profile/.test(key)) p.weightProfile = parseNum(v);
    else if (/metoda|method/.test(key)) p.method = String(v);
  }
  return p;
}

/**
 * @param {any[][]} table wiersze zakładki „Pomiary”, pierwszy to nagłówki
 * @param {any[][]} profileRows wiersze zakładki „Profil”
 * @param {{profileName:string}} opts
 */
export function parseTables(table, profileRows, opts = {}) {
  const name = opts.profileName || 'Ja';
  const H = (table[0] || []).map(norm);
  const iTs = pick(H, h => /data|date|czas/.test(h), 0);
  const iKg = pick(H, h => /^(masa|waga|weight)/.test(h) && !/mięś|mies|musc/.test(h), 1);
  const iId = pick(H, h => /\bid\b|identyfikator/.test(h), 2);
  const iBpm = pick(H, h => /tętno|tetno|bpm|puls|heart/.test(h), 3);
  const i50 = pick(H, h => /\b50\s*khz/.test(h), /250\s*khz/.test(H[4]) ? -1 : 4);
  const i250 = pick(H, h => /\b250\s*khz/.test(h), /\b50\s*khz/.test(H[5]) ? -1 : 5);
  const excludedIndex = H.indexOf('wyklucz z analiz');
  const iFat = pick(H, h => /tłuszcz|tluszcz|\bfat\b/.test(h), 6);
  const iMus = pick(H, h => /mięś|mies|musc/.test(h), 7);
  const iWat = pick(H, h => /wod|water/.test(h), 8);

  const profile = parseProfile(profileRows);
  const wp = profile.weightProfile ?? 1;
  const pct = v => { const n = parseNum(v); return n == null ? null : (n <= 1 ? Math.round(n * 1000) / 10 : n); };
  const pos = v => { const n = parseNum(v); return n && n > 0 ? n : null; };

  const ms = [];
  for (const r of table.slice(1)) {
    if (!r || r.every(c => c === '' || c == null)) continue;
    const ts = parseDate(r[iTs]);
    if (!ts) continue;
    const kg = pos(r[iKg]);
    const id = String(r[iId] ?? '').trim();
    const pm = /^s400-(\d+)-/.exec(id);
    const m = {
      id: id || 'row-' + ts.getTime(),
      ts, kg,
      profile: pm && Number(pm[1]) === wp ? name : 'unknown',
      excludedInBase: r[excludedIndex] === true || /^(true|prawda)$/i.test(String(r[excludedIndex])),
      incomplete: kg == null,
      note: null,
      bpm: pos(r[iBpm]), z50: pos(r[i50]), z250: pos(r[i250]),
      fatPct: pct(r[iFat]), muscleKg: pos(r[iMus]), waterPct: pct(r[iWat]),
      estSource: 'sheet',
    };
    // Gdy arkusz nie ma jeszcze wyliczeń (np. eksport bez przeliczonych formuł), liczymy tym samym modelem lokalnie.
    if (m.z50 && m.kg && (m.fatPct == null || (m.z250 && (m.muscleKg == null || m.waterPct == null)))) {
      const est = xiaomiS400({ kg: m.kg, z50: m.z50, z250: m.z250, heightCm: profile.heightCm, age: ageAt(profile.birthDate, ts), sex: profile.sex });
      let used = false;
      for (const k of ['fatPct', 'muscleKg', 'waterPct']) if (m[k] == null && est[k] != null) { m[k] = est[k]; used = true; }
      if (used) m.estSource = 'app';
    }
    ms.push(m);
  }
  return {
    source: 'sheet',
    measurements: ms,
    profiles: [{ name, heightCm: profile.heightCm }],
    profile,
    device: null,
    generated: new Date(),
  };
}

// ---------- Apps Script (Odczyt.gs) ----------

export async function fetchSheet(url, token, request = {action:'read'}) {
  const u = new URL(url.trim());
  if (u.origin !== 'https://script.google.com' || !/^\/macros\/s\/[\w-]+\/exec$/.test(u.pathname) || u.search || u.hash) throw new Error('niepoprawny adres Apps Script');
  let res;
  try { res = await fetch(u, { method: 'POST', body: JSON.stringify({ ...request, token: token.trim() }), redirect: 'follow', cache: 'no-store' }); }
  catch { throw new Error('brak połączenia z Apps Script'); }
  if (!res.ok) throw new Error('HTTP ' + res.status);
  let j;
  try { j = await res.json(); } catch { throw new Error('odpowiedź nie jest JSON — czy Odczyt.gs jest wdrożony?'); }
  if (!j.ok) {
    const err = new Error(j.error === 'DENIED' ? 'złe hasło'
      : j.error === 'LOCKED' ? 'za dużo błędnych prób — spróbuj za godzinę'
      : (j.error || 'błąd odczytu'));
    err.code = j.error;
    throw err;
  }
  return j;
}

/** Odpowiedź Odczyt.gs → tabele jak w arkuszu. */
export function fromScriptJson(j) {
  const pending = Array.isArray(j.pending) ? j.pending.filter(r => r && /^s400-0-\d{10}-\d{1,4}$/.test(r.id)
    && typeof r.kg === 'number' && r.kg > 0 && r.kg <= 150 && Number.isFinite(Date.parse(r.at))) : [];
  return { table: [j.pomiary.headers, ...j.pomiary.rows], profile: j.profil || [], status: j.status || null,
    training: j.training || [], girths: j.girths || [], reviewVersion:j.reviewVersion, pending };
}

/** Hasło → token wysyłany do Odczyt.gs. Skrypt trzyma tylko SHA-256 tego tokenu. */
export const tokenFromPassword = pw => sha256hex('forma:' + String(pw).trim().normalize('NFC'));

export async function sha256hex(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

// ---------- Import .xlsx (pobrany z Arkuszy Google: Plik › Pobierz › Microsoft Excel) ----------

async function unzip(buf) {
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('to nie jest plik .xlsx');
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const files = {};
  const dec = new TextDecoder();
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
    const nlen = dv.getUint16(off + 28, true), elen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
    const lho = dv.getUint32(off + 42, true);
    files[dec.decode(new Uint8Array(buf, off + 46, nlen))] = { method, csize, lho };
    off += 46 + nlen + elen + clen;
  }
  return async name => {
    const f = files[name];
    if (!f) return null;
    const start = f.lho + 30 + dv.getUint16(f.lho + 26, true) + dv.getUint16(f.lho + 28, true);
    const data = new Uint8Array(buf, start, f.csize);
    if (f.method === 0) return dec.decode(data);
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return dec.decode(await new Response(stream).arrayBuffer());
  };
}

const colIndex = ref => {
  const letters = /^[A-Z]+/.exec(ref)[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
};

function sheetRows(xml, shared) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const rows = [];
  for (const row of doc.getElementsByTagName('row')) {
    const ri = Number(row.getAttribute('r')) - 1;
    const out = [];
    for (const c of row.getElementsByTagName('c')) {
      const t = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      let val;
      if (t === 's') val = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
      else if (t === 'str' || t === 'e') val = v;
      else if (t === 'b') val = v === '1';
      else val = v === '' ? '' : Number(v);
      out[colIndex(c.getAttribute('r'))] = val;
    }
    rows[ri] = Array.from(out, x => x ?? '');
  }
  return Array.from(rows, x => x ?? []);
}

export function trainingFromRows(rows = []) {
  const [header=[],...items]=rows;
  const columns=['Date','Routine','Exercise','Weight','Reps','Note'].map(k=>header.indexOf(k));
  const [date,routine,exercise,kg,reps,note]=columns;
  const duration=header.indexOf('Duration');
  if ([date,exercise,kg,reps].some(i=>i<0)) return [];
  const days=new Map();
  for (const row of items) {
    const raw=row[date];
    const d=parseDate(raw), name=String(row[exercise]||'').trim();
    if (!d || !name) continue;
    const key=/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw:dayKey(d);
    if (!days.has(key)) days.set(key,{date:key,sets:0,exercises:new Set(),routines:new Set(),lifts:Object.create(null)});
    const entry=days.get(key);
    entry.sets++;
    entry.exercises.add(name);
    const seconds=Number(String(row[duration] ?? '').replace(',','.'));
    if (Number.isFinite(seconds) && seconds>0) {
      entry.durations ||= Object.create(null);
      (entry.durations[name] ||= []).push(seconds);
    }
    if (row[routine]) entry.routines.add(String(row[routine]));
    const weight=parseNum(row[kg]), count=parseNum(row[reps]);
    if (weight!=null && weight>=0 && Number.isInteger(count) && count>0) {
      (entry.lifts[name] ||= []).push([weight,count,row[note] || '']);
    }
  }
  return [...days.values()].map(d=>({...d,exercises:[...d.exercises],routines:[...d.routines]}));
}

export async function readXlsx(file) {
  const get = await unzip(await file.arrayBuffer());
  const parse = s => new DOMParser().parseFromString(s, 'application/xml');
  const ssXml = await get('xl/sharedStrings.xml');
  const shared = ssXml ? [...parse(ssXml).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const wb = parse(await get('xl/workbook.xml'));
  const rels = parse(await get('xl/_rels/workbook.xml.rels'));
  const target = {};
  for (const r of rels.getElementsByTagName('Relationship')) target[r.getAttribute('Id')] = r.getAttribute('Target');
  const sheets = {};
  for (const s of wb.getElementsByTagName('sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let path = target[rid] || '';
    path = path.startsWith('/') ? path.slice(1) : 'xl/' + path;
    sheets[s.getAttribute('name')] = sheetRows(await get(path), shared);
  }
  const names = Object.keys(sheets);
  const pom = sheets['Pomiary'] || sheets[names[0]];
  const prof = sheets['Profil'] || [];
  if (!pom) throw new Error('nie znaleziono zakładki „Pomiary”');
  return { table: pom, profile: prof, training: trainingFromRows(sheets['Serie GymRun']) };
}
