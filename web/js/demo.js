// Dane demonstracyjne odtwarzające mockup (ostatnie 30 dni + rok historii), liczone względem dzisiejszej daty.
import { DAY, dayKey } from './util.js';

// Ostatnie 30 dni: spadek, potem ok. 2 tygodnie plateau (stan „stagnacja” z mockupu).
const TAIL = [93.6, 93.4, 93.7, 93.2, 93.1, 92.8, 92.5, 92.2, 92.0, 91.8, 91.6, 91.7, 91.5, 91.8, 91.6, 91.4, 91.7, 91.5, 91.6, 91.4, 91.7, 91.5, 91.6, 91.4, 91.3, 91.5, 91.4, 91.7, 91.7, 91.4];

function series() {
  const all = [];
  for (let i = 0; i < 335; i++) {
    const t = i / 334, s = Math.sin(i * 12.9898) * 43758.5453, r = s - Math.floor(s);
    const plateau = i > 150 && i < 185 ? (i - 150) * 0.05 : (i >= 185 ? 1.75 : 0);
    all.push(Math.round((100.4 + (93.9 - 100.4) * t + plateau * (1 - t) + (r - 0.5) * 0.8) * 10) / 10);
  }
  return all.concat(TAIL);
}

const comp = kg => ({
  z50: Math.round((512 + (kg - 91.4) * 3) * 10) / 10,
  z250: Math.round((468 + (kg - 91.4) * 2.6) * 10) / 10,
  bpm: 64,
  fatPct: Math.round((27.8 + (kg - 91.4) * 0.35) * 10) / 10,
  muscleKg: Math.round((62.3 + (kg - 91.4) * 0.1) * 10) / 10,
  waterPct: Math.round((51 - (kg - 91.4) * 0.15) * 10) / 10,
});

export function demoData(scenario = 'normal', now = new Date()) {
  const Y = now.getFullYear(), M = now.getMonth(), D = now.getDate();
  const at = (off, h, mi) => new Date(Y, M, D - off, h, mi);
  const ms = [];
  const add = (off, h, mi, kg, o = {}) => {
    const ts = at(off, h, mi);
    const full = o.full !== false && kg != null && !o.incomplete;
    ms.push(Object.assign({
      id: 's400-1-' + Math.round(ts / 1000) + '-' + Math.round((kg || 0) * 10),
      ts, kg, profile: 'Ja', incomplete: false, note: null,
      bpm: null, z50: null, z250: null, fatPct: null, muscleKg: null, waterPct: null,
    }, full ? comp(kg) : {}, o.extra || {}, { profile: o.profile || 'Ja', incomplete: !!o.incomplete, note: o.note || null }));
  };

  if (scenario !== 'empty') {
    const all = series();
    for (let i = 0; i < all.length; i++) {
      const off = all.length - 1 - i;
      if (off <= 5) continue;
      add(off, 7, (i * 7) % 15, all[i]);
    }
    add(5, 7, 6, 91.3);
    add(4, 8, 2, 91.5);
    add(4, 7, 59, null, { incomplete: true, note: 'zejście z wagi' });
    add(3, 8, 31, 91.4);
    add(2, 7, 10, 91.7, { full: false });
    add(2, 7, 8, 90.9, { incomplete: true, note: 'masa niestabilna' });
    add(1, 19, 40, 68.3, { profile: 'unknown', full: false });
    add(1, 7, 5, 91.7);
    if (scenario !== 'offline') add(0, 7, 12, 91.4, { full: scenario !== 'partial' });
  }

  const offline = scenario === 'offline';
  const device = offline ? {
    online: false,
    heartbeatAt: new Date(now - (3 * 60 + 12) * 60000),
    syncAt: new Date(now - (3 * 60 + 12) * 60000),
    bleAt: at(1, 19, 40),
    queue: 'nieznana (ost. raport: 0)',
    firmware: '1.3.0 (28.11.2026)',
    rssi: -84, rssiNote: 'ostatni',
    errors: [
      { t: new Date(now - (3 * 60 + 12) * 60000), code: 'HEARTBEAT_LOST', msg: 'brak kontaktu z bramką' },
      { t: new Date(now - (3 * 60 + 19) * 60000), code: 'WIFI_WEAK', msg: 'RSSI −84 dBm, 3 nieudane próby zapisu' },
    ],
  } : {
    online: true,
    heartbeatAt: new Date(now - 40000),
    uptimeMs: (6 * 24 + 4) * 3600000,
    syncAt: scenario === 'empty' ? null : at(0, 7, 13),
    bleAt: scenario === 'empty' ? null : at(0, 7, 12),
    queue: '0 pomiarów',
    firmware: '1.3.0 (28.11.2026)',
    rssi: -58, rssiNote: 'dobry',
    errors: [
      { t: at(1, 22, 41), code: 'HTTP 429', msg: 'Apps Script odrzucił zapis, ponowiono po 30 s — OK' },
      { t: at(3, 3, 10), code: 'WIFI_RECONNECT', msg: 'utrata sieci na 2 min (RSSI −81)' },
      { t: at(4, 7, 59), code: 'BLE_PARTIAL', msg: 'ramka bez stabilnej masy — zapisano jako niepełny pomiar' },
    ],
  };

  return {
    source: 'demo',
    training: scenario === 'empty' ? [] : Array.from({length:32}, (_,i)=>{
      const date=at((31-i)*3,12,0);
      const lifts=i%2 ? {'Wiosłowanie hantlą':[[18,8],[20+Math.floor(i/6),6]],'Przysiad':[[40,10],[45+Math.floor(i/4),8]]} :
        {'Wyciskanie na ławce':[[35,8],[40+Math.floor(i/4),6]],'Uginanie ramion':[[12,10],[12,8]]};
      return {date:dayKey(date),sets:4,exercises:Object.keys(lifts),lifts};
    }),
    measurements: ms,
    profiles: [{ name: 'Ja', heightCm: 182 }, { name: 'Profil 2', heightCm: 168 }],
    profile: { heightCm: 182, birthDate: null, sex: 'm', weightProfile: 1, method: 'bodycomp 0.4.2 (model 2-częstotliwościowy) — dane demonstracyjne', raw: [] },
    device,
    generated: now,
  };
}
