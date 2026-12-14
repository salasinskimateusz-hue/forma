import { explore, compositionRows, measures } from './explore.js';
import { trainingLog } from './training.js';
import { progressView, exerciseView } from './progress.js';
import { massText } from './training-charts.js';
import { measurementHistory, measurementsView } from './measurements.js';
import { calendarDate } from './volume.js';
// FORMA — aplikacja: stan, routing (#/ekran), ekrany według mockupu „Waga S400”.
import { ICON } from './icons.js';
import {
  DAY, esc, fmt, fmtSigned, fmtInt, hm, relDay, shortDate, longDate, numDate, numDateShort,
  startOfDay, daysBetween, duration, ago, isoDate, parseDate, DOW, MON,
} from './util.js';
import * as C from './calc.js';
import { chart } from './charts.js';
import { demoData } from './demo.js';
import { parseTables, fetchSheet, fromScriptJson, readXlsx, tokenFromPassword, sha256hex } from './data.js';
import * as S from './store.js';
import {reviewCard, addButton, reviewDialog, manualPayload} from './review.js';

const APP_VERSION = '0.1.0';
const LB = 2.20462;
const DEMO_GOAL = { goalKg: 80, startKg: 98 };

const st = {
  settings: S.loadSettings(),
  overrides: S.loadOverrides(),
  raw: null,
  ms: [],
  daily: [],
  active: 'Ja',
  sync: { at: null, error: null, loading: false },
  ui: { hist: 'all', histDays: 30, range: 90, tokenHash: null, msg: null, pwMsg: null },
};

const $ = s => document.querySelector(s);
const route = () => (location.hash.replace(/^#\/?/, '') || 'pulpit').split('?')[0];

// ---------- Jednostki ----------
const f = () => (st.settings.unit === 'lb' ? LB : 1);
const W = (kg, d = 1) => fmt(kg == null ? null : kg * f(), d);
const WS = (kg, d = 1) => fmtSigned(kg == null ? null : kg * f(), d);
const U = () => st.settings.unit;

// ---------- Dane ----------
function goal() {
  const s = st.settings;
  if (s.mode === 'demo') {
    const d = new Date(); const start = new Date(d.getFullYear(), 8, 1);
    if (start > d) start.setFullYear(d.getFullYear() - 1);
    return { goalKg: DEMO_GOAL.goalKg, startKg: DEMO_GOAL.startKg, startDate: start };
  }
  const first = [...st.daily][0];
  return {
    goalKg: s.goalKg,
    startKg: s.startKg ?? first?.kg ?? null,
    startDate: parseDate(s.startDate) ?? first?.date ?? null,
  };
}

function bodyProfile() {
  const p = st.raw?.profile || {};
  const s = st.settings;
  return {
    heightCm: p.heightCm ?? s.heightCm ?? null,
    birthDate: p.birthDate ?? parseDate(s.birthDate),
    sex: p.sex ?? (s.sex || null),
    fromSheet: { height: p.heightCm != null, birth: p.birthDate != null, sex: p.sex != null },
  };
}

function prepare() {
  const raw = st.raw || { measurements: [], profiles: [{ name: st.settings.profileName }], profile: {}, device: null };
  st.active = raw.profiles?.[0]?.name || 'Ja';
  st.ms = raw.measurements.map(m => {
    const o = st.overrides[m.id];
    const excluded = m.excludedInBase || o === '__excluded';
    const profile = o && !excluded ? o : m.profile;
    const mm = { ...m, profile, excluded, assigned: !!o };
    mm.mine = profile === st.active && !excluded;
    mm.valid = mm.mine && mm.kg != null && !mm.incomplete;
    mm.flags = C.flagsOf(mm, st.active);
    return mm;
  }).sort((a, b) => b.ts - a.ts);
  st.daily = C.daily(st.ms);
}

let loadVersion = 0;
function applySnapshot(c) {
  st.raw = parseTables(c.table, c.profile, st.settings);
  st.raw.status = c.status;
  st.raw.training = c.training || [];
  st.raw.girths = c.girths || [];
  st.raw.pending = c.pending || [];
  st.raw.reviewVersion = c.reviewVersion;
}
function fromCache() {
  const c = S.loadCache();
  if (!c || c.mode !== st.settings.mode || (c.mode === 'script' && (!st.settings.token || c.url !== st.settings.sheetUrl))) return false;
  applySnapshot(c);
  st.sync.at = new Date(c.fetchedAt);
  st.sync.fileName = c.fileName || null;
  return true;
}

async function loadData() {
  const version = ++loadVersion;
  const s = st.settings;
  st.sync.error = null;
  if (s.mode === 'demo') {
    st.raw = demoData(s.scenario);
    st.sync = { at: new Date(), error: null, loading: false };
  } else if (s.mode === 'file') {
    if (!fromCache()) st.raw = null;
  } else {
    if (!st.raw) fromCache();
    if (s.sheetUrl && s.token) {
      st.sync.loading = true;
      prepare(); renderAfterRefresh();
      try {
        const source = s.sheetUrl;
        const snapshot = fromScriptJson(await fetchSheet(source, s.token));
        if (version !== loadVersion) return;
        S.saveCache({ ...snapshot, mode: 'script', url: source, fetchedAt: Date.now() });
        applySnapshot(snapshot);
        st.sync = { at: new Date(), error: null, loading: false };
      } catch (e) {
        if (version !== loadVersion) return;
        st.sync.loading = false;
        if (e.code === 'DENIED' || e.code === 'LOCKED') {            // złe lub zmienione hasło: zapytaj ponownie
          saveSettings({ token: '' });
          S.clearCache(); st.raw = null; st.sync.at = null;
          st.ui.pwMsg = e.code === 'LOCKED' ? 'Za dużo prób. Sprawdź hasło.' : 'Złe hasło. Spróbuj jeszcze raz.';

        } else st.sync.error = e.message || String(e);
      }
    }
  }
  prepare();
  renderAfterRefresh();
}

const configured = () => {
  const s = st.settings;
  return s.mode === 'demo' || (s.mode === 'script' && s.sheetUrl && s.token && st.raw) || (s.mode === 'file' && st.raw);
};

// ---------- Wspólne elementy ----------
const settingsBtn = () => `<a class="icon-btn" href="#/ustawienia" aria-label="Ustawienia">${ICON.settings()}</a>`;

function syncChip() {
  const s = st.settings, dev = st.raw?.device;
  let label;
  if (s.mode === 'demo') {
    label = !dev ? 'Demo' : !dev.online ? 'ESP32 offline' : dev.syncAt ? 'ESP32 · ' + hm(dev.syncAt) : 'ESP32 · brak danych';
  } else if (s.mode === 'file') {
    label = st.raw ? 'Plik · ' + numDateShort(st.sync.at) : 'Brak danych';
  } else if (!s.sheetUrl || !s.token) label = 'Arkusz · niepodłączony';
  else if (st.sync.loading) label = 'Odświeżanie…';
  else if (st.sync.error) label = 'Arkusz · błąd';
  else label = 'Arkusz · ' + (st.sync.at ? hm(st.sync.at) : '—');
  return `<a class="sync-chip" href="#/bramka">${ICON.sync()}${esc(label)}</a>`;
}

function banners() {
  const out = [];
  const s = st.settings, dev = st.raw?.device, now = new Date();
  if (s.mode === 'demo') {
    out.push(`<div class="banner outline">${ICON.info(20)}<div>Tryb demonstracyjny — przykładowe dane z mockupu. <a class="link" href="#/ustawienia">Podłącz arkusz</a></div></div>`);
  }
  if (dev && !dev.online) {
    out.push(`<div class="banner err">${ICON.wifiOff()}<div><strong>ESP32 offline od ${duration(now - dev.heartbeatAt)}.</strong> Dane do ${hm(dev.syncAt)} — dzisiejsze ważenie dotrze po połączeniu. <a class="link-u" href="#/bramka">Szczegóły</a></div></div>`);
  }
  if (s.mode === 'script' && st.sync.error && s.sheetUrl && s.token) {
    out.push(`<div class="banner err">${ICON.wifiOff()}<div><strong>Nie udało się odświeżyć danych</strong> (${esc(st.sync.error)}).${st.raw ? ' Pokazuję zapisane dane z ' + relDay(st.sync.at).toLowerCase() + ', ' + hm(st.sync.at) + '.' : ''}</div></div>`);
  }
  const last = st.ms.find(m => m.valid);
  if (s.mode !== 'demo' && last && !st.raw?.pending?.length && now - last.ts > 2 * DAY) {
    out.push(`<div class="banner soft">${ICON.info(20)}<div>Brak nowych pomiarów od ${daysBetween(last.ts, now)} dni. <a class="link-u" href="#/bramka">Sprawdź bramkę ESP32</a></div></div>`);
  }
  return out.join('');
}

function passwordForm(label = 'Odblokuj') {
  return `<form class="form" data-form="password">
      <label class="field"><span>Hasło</span><input type="password" name="pw" autocomplete="current-password" required minlength="6" enterkeyhint="go"></label>
      ${st.ui.pwMsg ? `<p class="msg bad">${esc(st.ui.pwMsg)}</p>` : ''}
      <button type="submit" class="btn filled">${ICON.check(18)}${label}</button>
    </form>`;
}

function setupCard() {
  const s = st.settings;
  if (s.mode === 'script' && !s.token) {
    return `<section class="card hero center">
      ${ICON.scale()}
      <h2 class="h-xl">Wpisz hasło</h2>
      <p class="muted">Hasło do Twojego arkusza z pomiarami. Wpisujesz je raz — to urządzenie je zapamięta.</p>
    </section>
    <section class="card">${passwordForm()}</section>`;
  }
  if (s.mode === 'script') {
    return `<section class="card hero center">
      ${ICON.wifiOff(48)}
      <h2 class="h-xl">${st.sync.loading ? 'Pobieranie danych…' : 'Brak danych z arkusza'}</h2>
      <p class="muted">${st.sync.loading ? 'Łączę się z arkuszem.' : 'Nie udało się pobrać pomiarów (' + esc(st.sync.error || 'brak odpowiedzi') + ').'}</p>
      ${st.sync.loading ? '' : `<button type="button" class="btn filled" data-act="refresh">${ICON.sync(18)}Spróbuj ponownie</button>`}
    </section>`;
  }
  return `<section class="card hero center">
    ${ICON.scale()}
    <h2 class="h-xl">Podłącz dane</h2>
    <p class="muted">${s.mode === 'file'
      ? 'Wczytaj plik .xlsx pobrany z arkusza (Plik › Pobierz › Microsoft Excel).'
      : 'Wklej adres wdrożenia Apps Script i token odczytu. Instrukcja jest w pliku README.md projektu.'}</p>
    <a class="btn filled" href="#/ustawienia">Przejdź do ustawień</a>
  </section>`;
}

function emptyState() {
  return `<section class="card hero center">
      ${ICON.scale()}
      <h2 class="h-xl">Brak pomiarów</h2>
      <p class="muted">Stań na wadze S400 boso. Pomiar pojawi się tu, gdy ESP32 zapisze go w arkuszu (zwykle do minuty).</p>
      <a class="btn filled" href="#/bramka">Sprawdź bramkę ESP32</a>
    </section>
    <section class="card">
      <h2 class="h-card">Co musi działać</h2>
      <ol class="olist muted">
        <li>Waga S400 w zasięgu Bluetooth bramki</li>
        <li>ESP32 online i połączony z Wi-Fi</li>
        <li>Arkusz Google podłączony w Ustawieniach</li>
      </ol>
    </section>`;
}

function seg(items, act, current, label) {
  return `<div class="seg" role="group" aria-label="${esc(label)}" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">${items.map(([v, l]) =>
    `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(current)}">${String(v) === String(current) ? ICON.check(16) : ''}${esc(l)}</button>`).join('')}</div>`;
}

// ---------- Pulpit (wariant A) ----------
function scrPulpit() {
  const now = new Date();
  const header = `<h1 class="title">Waga</h1>${syncChip()}${settingsBtn()}`;
  let body = banners();
  if (!configured()) return { header, body: body + setupCard() };

  body += reviewSection();
  const mine = st.ms.filter(m => m.valid);
  const last = mine[0];
  if (!last) return { header, body: body + emptyState() + goalCard(null, now) };

  const lastDay = startOfDay(last.ts);
  const prev = [...st.daily].reverse().find(d => d.date < lastDay);
  const delta = prev ? last.kg - prev.kg : null;
  const deltaLbl = prev ? (daysBetween(prev.date, lastDay) === 1 ? 'vs wczoraj' : 'vs ' + shortDate(prev.date)) : '';
  const partial = !C.complete(last);
  const lastFull = mine.find(C.complete);
  const arrow = delta == null ? '' : delta < -0.05 ? ICON.down() : delta > 0.05 ? ICON.up() : ICON.flat();

  body += `<section class="card hero">
    <div class="muted fs14">Ostatni pomiar</div>
    <div class="big-num"><span class="n57">${W(last.kg)}</span><span class="unit22">${U()}</span></div>
    <div class="muted fs14">${relDay(last.ts, now)}, ${hm(last.ts)} · profil ${esc(st.active)}${partial ? ' · pomiar częściowy' : ''}</div>
    <div class="chips">
      ${delta != null ? `<span class="chip tonal">${arrow}${WS(delta)} ${U()} ${deltaLbl}</span>` : `<span class="chip tonal">pierwszy pomiar</span>`}
      ${partial ? '<span class="chip outline">' + last.flags.map(esc).join(' · ') + '</span>' : ''}
    </div>
    ${partial ? `<p class="note">Brak części odczytów.${lastFull ? ' Skład ciała z ' + shortDate(lastFull.ts) + '.' : ''}</p>` : ''}
  </section>`;

  const a7 = C.windowMean(st.daily, now, 7), p7 = C.windowMean(st.daily, now, 7, 7);
  const a30 = C.windowMean(st.daily, now, 30), p30 = C.windowMean(st.daily, now, 30, 30);
  const avgCard = (lbl, a, p, n) => `<section class="card">
      <div class="muted fs13">${lbl}</div>
      <div class="fs24">${W(a)} <span class="muted fs14">${U()}</span></div>
      <div class="muted fs12">${a != null && p != null ? WS(a - p) + ' vs poprz. ' + n + ' dni' : 'za mało danych do porównania'}</div>
    </section>`;
  body += `<div class="grid2">${avgCard('Średnia 7 dni', a7, p7, 7)}${avgCard('Średnia 30 dni', a30, p30, 30)}</div>`;

  const today = startOfDay(now).getTime();
  const startT = today - 29 * DAY;
  const ma7 = C.rollingMean(st.daily, 7);
  const idx = st.daily.map((_, i) => i).filter(i => st.daily[i].date.getTime() >= startT);
  const stag = C.stagnation(st.daily);
  if (idx.length >= 2) {
    const stagFrom = stag ? Math.max(stag.since.getTime(), startT) : null;
    body += `<section class="card">
      <div class="row-between"><h2 class="h-card">Trend 30 dni</h2><a class="link" href="#/pomiary">Pomiary ciała</a></div>
      ${chart({
        w: 326, h: 96, pad: { l: 6, r: 6, t: 6, b: 6 }, axis: false, dot: 4, maW: 2.5,
        start: startT, end: today,
        points: idx.map(i => ({ t: st.daily[i].date.getTime(), v: st.daily[i].kg * f() })),
        ma: idx.map(i => ({ t: st.daily[i].date.getTime(), v: ma7[i] * f() })),
        stagFrom,
        aria: `Masa z 30 dni: od ${W(st.daily[idx[0]].kg)} do ${W(st.daily[idx[idx.length - 1]].kg)} ${U()}${stag ? ', ostatnie ' + stag.days + ' dni płasko' : ''}`,
      })}
      <div class="axis-row"><span>${shortDate(new Date(startT))}</span><span>${stag ? 'stagnacja ' + stag.days + ' dni' : ''}</span><span>dziś</span></div>
    </section>`;
  }
  body += goalCard(last, now, stag);
  return { header, body };
}

function goalCard(last, now, stag) {
  const g = goal();
  if (g.goalKg == null) {
    return `<section class="card"><div class="row-between"><h2 class="h-card">Cel</h2></div>
      <p class="muted fs14">Ustaw masę docelową, a policzę postęp i prognozę. <a class="link" href="#/ustawienia">Ustaw cel</a></p></section>`;
  }
  const cur = last?.kg ?? null;
  const pct = cur != null && g.startKg != null && g.startKg !== g.goalKg
    ? Math.max(0, Math.min(1, (g.startKg - cur) / (g.startKg - g.goalKg))) : null;
  const tempo = C.slopePerWeek(st.daily, now, 30);
  const fc = C.forecast(cur, g.goalKg, tempo, now);
  const left = cur != null ? cur - g.goalKg : null;
  return `<section class="card">
    <div class="row-between baseline"><h2 class="h-card">Cel ${W(g.goalKg)} ${U()}</h2><span class="muted fs14">${pct == null ? '—' : Math.round(pct * 100) + '%'}</span></div>
    <div class="progress"><div style="width:${pct == null ? 0 : (pct * 100).toFixed(1)}%"></div></div>
    <div class="fs14">${cur == null ? 'Postęp policzę od pierwszego pomiaru.' : left <= 0 ? 'Cel osiągnięty.' : `Zostało ${W(left)} ${U()}${g.startKg != null ? ' · start ' + W(g.startKg) + ' ' + U() + (g.startDate ? ' (' + shortDate(g.startDate) + ')' : '') : ''}`}</div>
    ${fc ? `<div class="muted fs14">Prognoza: <strong class="on">ok. ${longDate(fc)}</strong> przy tempie ${WS(tempo)} ${U()}/tydz. (z 30 dni)</div>` : (cur != null && left > 0 ? `<div class="muted fs14">Prognoza: ${tempo == null ? 'za mało pomiarów z 30 dni.' : 'brak spadku w ostatnich 30 dniach.'}</div>` : '')}
    ${fc && stag ? `<div class="muted fs12 mt6">Ostatnie ${stag.days} dni bez spadku — data może się przesunąć.</div>` : ''}
  </section>`;
}

// ---------- Historia ----------
function scrHistoria() {
  const now = new Date();
  const header = `<h1 class="title">Historia</h1>${canReview()?addButton:''}${settingsBtn()}`;
  if (!configured()) return { header, body: banners() + setupCard() };
  const flagged = st.ms.filter(m => m.flags.length).length;
  const filt = st.ui.hist;
  const chips = [['all', 'Wszystkie'], ['full', 'Pełne'], ['flag', `Z flagami (${flagged})`]].map(([v, l]) =>
    `<button type="button" class="fchip" data-act="hist" data-v="${v}" aria-pressed="${filt === v}">${filt === v ? ICON.check() : ''}${l}</button>`).join('');
  const minT = startOfDay(now).getTime() - (st.ui.histDays - 1) * DAY;
  let list = st.ms.filter(m => filt === 'all' || (filt === 'full' ? m.flags.length === 0 : m.flags.length > 0));
  const older = list.some(m => m.ts.getTime() < minT);
  list = list.filter(m => m.ts.getTime() >= minT);

  const groups = [];
  for (const m of list) {
    const k = startOfDay(m.ts).getTime();
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, items: [] });
    groups[groups.length - 1].items.push(m);
  }
  const dayLbl = d => {
    const n = daysBetween(d, now);
    const base = DOW[d.getDay()].toLowerCase() + ' ' + shortDate(d);
    return n === 0 ? 'Dziś · ' + base : n === 1 ? 'Wczoraj · ' + base : DOW[d.getDay()] + ' ' + shortDate(d) + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '');
  };
  const prevDaily = m => [...st.daily].reverse().find(d => d.date < startOfDay(m.ts));

  let body = reviewSection() + `<div class="fchips">${chips}</div>
    <p class="hint">Pomiary oczekujące na potwierdzenie i wykluczone pozostają poza statystykami.</p>`;
  if (!groups.length) body += `<p class="muted pad16">${st.ms.length ? 'Brak pomiarów dla tego filtra w wybranym okresie.' : 'Brak pomiarów.'}</p>`;
  for (const g of groups) {
    body += `<h2 class="day-h">${dayLbl(new Date(g.k))}</h2><ul class="hlist">`;
    for (const m of g.items) {
      const p = m.valid ? prevDaily(m) : null;
      const delta = p ? WS(m.kg - p.kg) : '';
      body += `<li>
        <div class="htime">${hm(m.ts)}</div>
        <div class="hmain">
          ${m.id.endsWith('-manual')?'<span class="muted fs12">Dodano ręcznie</span>':''}
          <div class="hrow"><span class="hkg${m.valid ? '' : ' dim'}">${m.kg == null ? '—' : W(m.kg)} <span class="hunit">${U()}</span></span><span class="muted fs13">${delta}</span></div>
          ${m.flags.length ? `<div class="flags">${m.flags.map(x => `<span class="flag">${esc(x)}</span>`).join('')}</div>` : ''}
        </div>
        ${m.kg != null ? `<button type="button" class="text-btn" data-act="assign" data-id="${esc(m.id)}">${m.profile === 'unknown' ? 'Przypisz' : 'Zmień'}</button>` : ''}
      </li>`;
    }
    body += '</ul>';
  }
  if (older) body += `<div class="pad16"><button type="button" class="btn outline wide" data-act="more">Pokaż starsze (+30 dni)</button></div>`;
  return { header, body, flush: true };
}

// ---------- Trendy ----------
function scrTrendy() {
  const now = new Date();
  const header = `<h1 class="title">Trendy</h1>${settingsBtn()}`;
  if (!configured()) return { header, body: banners() + setupCard() };
  const r = st.ui.range;
  const segHtml = seg([[7, '7 dni'], [30, '30 dni'], [90, '90 dni'], [365, 'Rok'], [0,'Całość']], 'range', r, 'Zakres');
  const maW = r === 365 ? 30 : 7;
  const maLabel = maW === 30 ? 'średnia 30-dniowa' : 'średnia 7-dniowa';
  const today = startOfDay(now).getTime();
  const available = [...(st.raw?.training || []), ...(st.raw?.girths || [])]
    .map(d => calendarDate(d.date)).filter(Boolean);
  const startT = r ? +new Date(now.getFullYear(), now.getMonth(), now.getDate() - r + 1)
    : Math.min(today, ...available.map(Number), ...st.daily.map(d => +d.date));
  const activity = explore(st.raw,st.daily,st.ms,st.ui,startT,+now,true);
  const maAll = C.rollingMean(st.daily, maW);
  const idx = st.daily.map((_, i) => i).filter(i => st.daily[i].date.getTime() >= startT);
  if (idx.length < 2) {
    return { header, body: segHtml + activity + (activity ? '' : '<section class="card center"><p class="muted">Trend masy wymaga ważeń z co najmniej dwóch dni.</p></section>') };
  }
  const pts = idx.map(i => ({ t: st.daily[i].date.getTime(), v: st.daily[i].kg * f() }));
  const ma = idx.map(i => ({ t: st.daily[i].date.getTime(), v: maAll[i] * f() }));
  const change = (maAll[idx[idx.length - 1]] - maAll[idx[0]]);
  const tempo = C.slopePerWeek(st.daily, now, r || Math.ceil((today-startT)/DAY)+1);
  const kgs = idx.map(i => st.daily[i].kg);
  const stag = C.stagnation(st.daily);
  const lbl = d => r === 365 ? MON[d.getMonth()] + ' ' + d.getFullYear() : shortDate(d);
  let body = segHtml + activity + '<details class="trend-panel secondary-panel" data-keep="mass"><summary>Trend masy z wagi S400</summary><div class="weight-detail">';
  body += `<div class="row-between end">
      <div><div class="muted fs13">${maLabel} · ${relDay(st.daily[idx[idx.length - 1]].date, now).toLowerCase()}</div><div class="fs32">${W(maAll[idx[idx.length - 1]])} <span class="muted fs16">${U()}</span></div></div>
      <div class="right"><div class="muted fs13">zmiana w okresie</div><div class="fs20 w500">${WS(change)} ${U()}</div></div>
    </div>
    <div>
      ${chart({
        start: startT, end: today, points: pts, ma, dot: r > 100 ? 3 : 5,
        stagFrom: stag ? Math.max(stag.since.getTime(), startT) : null,
        xLabels: [{ text: lbl(new Date(startT)), pos: 'start' }, { text: lbl(new Date((startT + today) / 2)), pos: 'middle' }, { text: 'dziś', pos: 'end' }],
        aria: `Wykres masy, ${maLabel}`,
      })}
      <div class="legend">
        <span><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="3" class="lg-dot"></circle></svg>pomiar</span>
        <span><svg width="18" height="10" aria-hidden="true"><path d="M1 5h16" class="lg-ma"></path></svg>${maLabel}</span>
        <span><svg width="14" height="10" aria-hidden="true"><rect width="14" height="10" rx="2" class="lg-stag"></rect></svg>stagnacja</span>
      </div>
    </div>`;
  if (stag) {
    body += `<section class="card outline flex12">${ICON.pulse()}
      <div><h2 class="h-card">Stagnacja od ${stag.days} dni</h2>
      <p class="muted fs13 mt4">Średnia 7-dniowa zmieniła się o mniej niż ${fmt(stag.threshold)} kg (próg wykrywania: ${stag.minDays} dni). Wahania wody mogą maskować spadek.</p></div>
    </section>`;
  }
  body += `<div class="grid3">
    <div class="stat"><div class="muted fs12">Tempo</div><div class="w500">${tempo == null ? '—' : WS(tempo) + ` <span class="muted fs12">${U()}/tydz.</span>`}</div></div>
    <div class="stat"><div class="muted fs12">Min</div><div class="w500">${W(Math.min(...kgs))} <span class="muted fs12">${U()}</span></div></div>
    <div class="stat"><div class="muted fs12">Max</div><div class="w500">${W(Math.max(...kgs))} <span class="muted fs12">${U()}</span></div></div>
  </div>`;
  return { header, body: body + '</div></details>' };
}

// ---------- Postęp treningowy ----------
const workoutDataKey = () => JSON.stringify([st.settings.mode, st.settings.mode === 'script' ? st.settings.sheetUrl : '', st.active]);
const workoutPlans = () => st.settings.workoutPlans?.[workoutDataKey()];
function saveExerciseConfig(name, patch) {
  const plans = workoutPlans() || {};
  const current = Object.hasOwn(plans,name) ? plans[name] : {};
  saveSettings({workoutPlans:{...st.settings.workoutPlans,[workoutDataKey()]:{...plans,[name]:{...current,...patch}}}});
}
let logCache;
function currentTraining() {
  const source=st.raw?.training, plans=workoutPlans(), today=isoDate(new Date());
  if (!logCache || source!==logCache.source || plans!==logCache.plans || today!==logCache.today) {
    logCache={source,plans,today,log:trainingLog(source || [],plans)};
  }
  return logCache.log;
}
const gymWeight=(v,unit=true,whole=false)=>massText(v*f(),whole)+(unit?' '+U():'');
const workoutUI=()=>({...st.ui,weeks:st.settings.progressWeeks || 8,metric:st.settings.exerciseMetric || 'tonnage',exerciseMode:st.settings.exerciseMode});
const currentExercise=()=>new URLSearchParams(location.hash.split('?')[1] || '').get('e') || '';
function scrPostep() {
  const header='<h1 class="title">Postęp</h1>'+settingsBtn();
  if (!configured()) return {header,body:banners()+setupCard()};
  const now=new Date();
  const avg=C.windowMean(st.daily,now,7), prior=C.windowMean(st.daily,now,7,7);
  const waists=measures(st.raw.girths || [],[]).filter(r=>r.waist>0 && r.date<=isoDate(now));
  const last=waists.at(-1), previous=waists.at(-2);
  const bodyLink=`<section class="work-card"><div class="work-heading"><h2>Ciało</h2><a class="link" href="#/pomiary">Szczegóły ›</a></div>
    <dl class="kv"><div><dt>Masa · średnia z 7 dni</dt><dd>${avg==null?'—':W(avg)+' '+U()}${avg!=null&&prior!=null?'<small>'+WS(avg-prior)+' '+U()+' / tydz.</small>':''}</dd></div>
    <div><dt>Talia${last?'<small>'+numDate(calendarDate(last.date))+'</small>':''}</dt><dd>${last?fmt(last.waist)+' cm':'—'}${previous?'<small>'+fmtSigned(last.waist-previous.waist)+' cm od '+numDate(calendarDate(previous.date))+'</small>':''}</dd></div></dl>
    <a class="link" href="#/analiza">Trendy pomiarów ›</a></section>`;
  return {header,body:progressView({log:currentTraining(),ui:workoutUI(),now,formatWeight:gymWeight,factor:f(),unit:U(),bodyLink,syncedAt:st.sync.at})};
}
function scrCwiczenie() {
  const log=currentTraining(), requested=currentExercise();
  const ex=requested?log.exercises.get(requested):[...log.exercises.values()].sort((a,b)=>b.sessions.at(-1).key.localeCompare(a.sessions.at(-1).key)||a.name.localeCompare(b.name,'pl'))[0];
  const heading=ex?.name || 'Ćwiczenie';
  const header=`<a href="#/postep" class="work-back">${ICON.back(18)} Postęp</a>${settingsBtn()}`;
  if (!configured()) return {header,body:banners()+setupCard()};
  if (!ex) return {header,body:'<p class="work-empty">Brak tego ćwiczenia w aktualnym źródle danych.</p>'};
  const plans=workoutPlans() || {};
  return {header,body:'<h1 class="exercise-title">'+esc(heading)+'</h1>'+exerciseView({log,name:ex.name,ui:workoutUI(),plan:Object.hasOwn(plans,ex.name)?plans[ex.name]:{},formatWeight:gymWeight,factor:f(),unit:U()})};
}

// ---------- Skład ciała ----------
function scrPomiary() {
  const header = `<h1 class="title">Pomiary ciała</h1>${canReview()?addButton:''}${settingsBtn()}`;
  if (!configured()) return { header, body: banners() + setupCard() };
  const bp = bodyProfile();
  const rows = measurementHistory(st.raw.girths || [], st.daily, st.ms, bp.heightCm);
  let body = reviewSection() + measurementsView({rows, ui:st.ui, goalKg:goal().goalKg, weightFactor:f(), weightUnit:U(), height:bp.heightCm});
  const full = st.ms.find(m => m.valid && C.complete(m)) || st.ms.find(m => m.valid && m.z50);
  if (!full) {
    return { header, body };
  }
  const fatKg = full.fatPct != null ? full.fatPct / 100 * full.kg : null;
  body += `<details class="trend-panel secondary-panel" data-keep="lastReading"><summary>Ostatni odczyt składu ciała z S400</summary>
    <p class="trend-note">${numDate(full.ts)} · ${hm(full.ts)} · wartości szacowane</p>
    ${compositionRows(full, W(full.muscleKg) + ' ' + U())}
    <dl class="kv"><div><dt>Masa</dt><dd>${W(full.kg)} ${U()}</dd></div>
    <div><dt>Tętno</dt><dd>${full.bpm == null ? '—' : fmtInt(full.bpm) + ' bpm'}</dd></div></dl></details>`;

  const age = C.ageAt(bp.birthDate, full.ts);
  const b = C.bmi(full.kg, bp.heightCm);
  const ffm = fatKg != null ? full.kg - fatKg : null;
  const waterL = full.waterPct != null ? full.waterPct / 100 * full.kg : null;
  const kcal = C.bmr(full.kg, bp.heightCm, age, bp.sex);
  const missing = [!bp.heightCm && 'wzrost', age == null && 'datę urodzenia', !bp.sex && 'płeć'].filter(Boolean);
  body += `<details class="trend-panel secondary-panel" data-keep="indices"><summary>BMI i pozostałe wyliczenia</summary>
    <dl class="kv">
      <div><dt>BMI</dt><dd>${fmt(b)}</dd></div>
      <div><dt>Masa tłuszczu</dt><dd>${fatKg == null ? '—' : W(fatKg) + ' ' + U()}</dd></div>
      <div><dt>Masa beztłuszczowa</dt><dd>${ffm == null ? '—' : W(ffm) + ' ' + U()}</dd></div>
      <div><dt>Woda w organizmie</dt><dd>${waterL == null ? '—' : fmt(waterL) + ' l'}</dd></div>
      <div><dt>Spoczynkowy wydatek energii</dt><dd>${kcal == null ? '—' : '≈ ' + fmtInt(Math.round(kcal / 10) * 10) + ' kcal/dobę'}</dd></div>
    </dl>
    ${missing.length ? `<p class="muted fs12 mt6">Uzupełnij ${missing.join(', ')} w <a class="link" href="#/ustawienia">Ustawieniach</a>, by policzyć wszystkie wskaźniki.</p>` : '<p class="muted fs12 mt6">Wydatek energii: wzór Mifflina–St Jeora.</p>'}
  </details>`;
  return { header, body };
}

// ---------- Bramka ESP32 ----------
function scrBramka() {
  const now = new Date();
  const s = st.settings;
  const dev = st.raw?.device;
  const header = `<h1 class="title">Bramka ESP32</h1>${settingsBtn()}`;
  let body = '';
  const lastAny = st.ms[0];
  const lastFull = st.ms.find(C.complete);

  if (s.mode === 'script' && !configured()) return {header, body: setupCard()};
  if (dev) {
    const on = dev.online;
    body += `<section class="status ${on ? 'ok' : 'bad'}">${on ? ICON.okCircle() : ICON.wifiOff(32)}
      <div><div class="fs22">${on ? 'Online' : 'Offline od ' + duration(now - dev.heartbeatAt)}</div>
      <div class="fs14 o90">${on ? 'Heartbeat ' + ago(now - dev.heartbeatAt) + ' · działa ' + duration(dev.uptimeMs) : 'Ostatni heartbeat ' + relDay(dev.heartbeatAt, now).toLowerCase() + ' ' + hm(dev.heartbeatAt)}</div></div>
    </section>`;
    const n = dev.rssi >= -60 ? 3 : dev.rssi >= -70 ? 2 : 1;
    body += `<dl class="card kv tall">
      <div><dt>Synchronizacja z arkuszem</dt><dd>${dev.syncAt ? relDay(dev.syncAt, now).toLowerCase() + ' ' + hm(dev.syncAt) : '—'}</dd></div>
      <div><dt>Ostatni odczyt BLE z wagi</dt><dd>${dev.bleAt ? relDay(dev.bleAt, now).toLowerCase() + ' ' + hm(dev.bleAt) : '—'}</dd></div>
      <div><dt>Kolejka niewysłanych</dt><dd>${esc(dev.queue)}</dd></div>
      <div><dt>Firmware</dt><dd>${esc(dev.firmware)}</dd></div>
      <div><dt>Wi-Fi RSSI</dt><dd class="rssi"><svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true">${[[0, 11, 5], [6, 7, 9], [12, 3.5, 12.5], [18, 0, 16]].map(([x, y, h], i) => `<rect x="${x}" y="${y}" width="4" height="${h}" rx="1" class="${i < n ? 'bar-on' : 'bar-off'}"></rect>`).join('')}</svg>${fmtSigned(dev.rssi, 0).replace('+', '')} dBm · ${esc(dev.rssiNote)}</dd></div>
    </dl>`;
    if (!on) body += checkList(['Zasilanie USB bramki (dioda na płytce).', `Zasięg Wi-Fi — ostatni odczyt ${fmtSigned(dev.rssi, 0)} dBm był słaby.`, 'Pomiary z wagi bramka buforuje i wyśle po połączeniu.']);
    body += `<section><h2 class="sec-h">Ostatnie błędy</h2><ul class="errlist">${dev.errors.map(e =>
      `<li><span class="mono muted">${numDateShort(e.t)} ${hm(e.t)}</span><span><strong class="w500">${esc(e.code)}</strong> — ${esc(e.msg)}</span></li>`).join('')}</ul></section>`;
    return { header, body };
  }

  // Tryb arkusza / pliku: firmware nie raportuje jeszcze heartbeatu, więc pokazujemy to, co widać w danych.
  const stale = lastAny && now - lastAny.ts > 36 * 3600000;
  body += `<section class="status neutral">${ICON.help()}
    <div><div class="fs22">Stan bramki nieznany</div>
    <div class="fs14 o90">Brak potwierdzonego kontaktu urządzenia w tym źródle.</div></div>
  </section>`;
  const status = st.raw?.status;
  if (status?.at && parseDate(status.at)) {
    const at = parseDate(status.at);
    const staleContact = now - at >= 18 * 3600000;
    body = '<section class="status ' + (staleContact ? 'bad' : 'ok') + '"><div><h2 class="h-card">' + (staleContact ? 'Brak kontaktu od ' + duration(now - at) : 'Kontakt z ESP32 potwierdzony') + '</h2><div>' + numDate(at) + ' ' + hm(at) + ' · ' + esc(status.fw) + ' · Wi-Fi ' + esc(status.rssi) + ' dBm</div></div></section>';
  }
  body += `<dl class="card kv tall">
    <div><dt>Ostatnie ważenie</dt><dd>${lastAny ? relDay(lastAny.ts, now).toLowerCase() + ' ' + hm(lastAny.ts) : '—'}</dd></div>
    <div><dt>Ostatni pełny pomiar (BIA)</dt><dd>${lastFull ? relDay(lastFull.ts, now).toLowerCase() + ' ' + hm(lastFull.ts) : '—'}</dd></div>
    <div><dt>Pomiary w arkuszu</dt><dd>${st.ms.length}</dd></div>
    ${canReview()?`<div><dt>Do potwierdzenia</dt><dd><a class="link-u" href="#/historia">${st.raw.pending.length}</a></dd></div>`:''}
    <div><dt>${s.mode === 'file' ? 'Plik wczytany' : 'Odczyt arkusza'}</dt><dd>${st.sync.at ? relDay(st.sync.at, now).toLowerCase() + ' ' + hm(st.sync.at) : '—'}${st.sync.error ? ' · błąd' : ''}</dd></div>
    <div><dt>Źródło</dt><dd>${s.mode === 'file' ? 'plik .xlsx' + (st.sync.fileName ? ' · ' + esc(st.sync.fileName) : '') : 'Apps Script'}</dd></div>
  </dl>`;
  if (s.mode === 'script' && s.sheetUrl && s.token) {
    body += `<button type="button" class="btn filled" data-act="refresh" ${st.sync.loading ? 'disabled' : ''}>${ICON.sync(18)}${st.sync.loading ? 'Odświeżanie…' : 'Odśwież teraz'}</button>`;
  }
  if (stale || !lastAny) body += checkList(['Zasilanie USB bramki ESP32.', 'Waga w zasięgu Bluetooth płytki, a ESP32 w zasięgu Wi-Fi.', 'Ważenie boso, do zakończenia pomiaru na wyświetlaczu.']);
  body += `<p class="muted fs12">Ostatni kontakt pochodzi z serwera. Ważenie ma osobny czas nadany przez wagę.</p>`;
  return { header, body };
}

const checkList = items => `<section class="card outline"><h2 class="h-card fs14">Co sprawdzić</h2><ol class="olist muted fs13">${items.map(i => `<li>${i}</li>`).join('')}</ol></section>`;

// ---------- Ustawienia ----------
function scrUstawienia() {
  const s = st.settings;
  const header = `<a class="icon-btn" href="#/pulpit" aria-label="Wróć">${ICON.back()}</a><h1 class="title">Ustawienia</h1>`;
  const bp = bodyProfile();
  const unknown = st.ms.filter(m => m.profile === 'unknown' && !m.excluded).length;
  const profiles = st.raw?.profiles || [{ name: s.profileName }];
  const g = goal();
  let body = `<h2 class="sec-h">Profile użytkowników</h2><ul class="plist">
    ${profiles.map((p, i) => `<li><span class="avatar${i ? ' alt' : ''}">${esc(p.name[0] || '?')}</span>
      <span class="grow"><span class="fs16">${esc(p.name)}${i === 0 ? ' <span class="muted fs12 w500">· aktywny</span>' : ''}</span><span class="block muted fs14">${p.heightCm ? fmtInt(p.heightCm) + ' cm' : 'wzrost —'}${i === 0 ? (g.goalKg != null ? ' · cel ' + W(g.goalKg) + ' ' + U() : ' · bez celu') : ''}${i === 0 && st.raw?.profile?.weightProfile ? ' · profil wagi ' + st.raw.profile.weightProfile : ''}</span></span>
    </li>`).join('')}
  </ul>
  <p class="note mx16">${canReview()?'Wyniki nierozpoznane przez S400 potwierdzisz na pulpicie. Osoby z dostępem do FORMY mogą również pomijać wyniki i dodawać pomiary ręcznie.':'Statystyki obejmują ważenia przypisane do aktywnego profilu.'}${unknown ? ` <a class="link-u" href="#/historia">Do przypisania w historii (${unknown})</a>` : ''}</p>
  <div class="divider"></div>`;

  const ro = st.settings.mode === 'demo';
  body += `<h2 class="sec-h">Cel i ciało · profil ${esc(st.active)}</h2>
  <div class="form">
    ${ro ? '<p class="muted fs13">W trybie demo cel jest stały (80 kg, start 98 kg). Własny cel ustawisz po podłączeniu danych.</p>' : ''}
    <label class="field"><span>Masa docelowa (kg)</span><input type="number" inputmode="decimal" step="0.1" min="30" max="250" data-set="goalKg" value="${s.goalKg ?? ''}" ${ro ? 'disabled' : ''} placeholder="np. 85"></label>
    <label class="field"><span>Masa na starcie (kg)</span><input type="number" inputmode="decimal" step="0.1" min="30" max="250" data-set="startKg" value="${s.startKg ?? ''}" ${ro ? 'disabled' : ''} placeholder="${g.startKg != null && !ro ? 'pierwszy pomiar: ' + fmt(g.startKg) : ''}"></label>
    <label class="field"><span>Data startu</span><input type="date" data-set="startDate" value="${esc(s.startDate)}" ${ro ? 'disabled' : ''}></label>
    ${field('Wzrost (cm)', bp.fromSheet.height, bp.heightCm != null ? fmtInt(bp.heightCm) + ' cm' : '', `<input type="number" inputmode="numeric" min="100" max="230" data-set="heightCm" value="${s.heightCm ?? ''}">`)}
    ${field('Data urodzenia', bp.fromSheet.birth, bp.birthDate ? numDate(bp.birthDate) : '',`<input type="date" data-set="birthDate" value="${esc(s.birthDate)}">`)}
    ${field('Płeć', bp.fromSheet.sex, bp.sex === 'f' ? 'kobieta' : 'mężczyzna', `<select data-set="sex"><option value="">—</option><option value="m"${s.sex === 'm' ? ' selected' : ''}>mężczyzna</option><option value="f"${s.sex === 'f' ? ' selected' : ''}>kobieta</option></select>`)}
  </div>
  <div class="divider"></div>
  <h2 class="sec-h">Aplikacja</h2>
  <div class="setrow"><span class="fs16">Jednostki</span>${seg([['kg', 'kg'], ['lb', 'lb']], 'unit', s.unit, 'Jednostki')}</div>
  <div class="setrow"><span class="fs16">Motyw</span>${seg([['system', 'System'], ['light', 'Jasny'], ['dark', 'Ciemny']], 'theme', s.theme, 'Motyw')}</div>
  <div class="divider"></div>
  <h2 class="sec-h">Źródło danych</h2>
  <div class="pad16">${seg([['demo', 'Demo'], ['script', 'Apps Script'], ['file', 'Plik .xlsx']], 'mode', s.mode, 'Źródło danych')}</div>`;

  if (s.mode === 'demo') {
    body += `<div class="form"><label class="field"><span>Scenariusz demo</span><select data-set="scenario">
      ${[['normal', 'Normalny'], ['partial', 'Pomiar częściowy (bez BIA)'], ['offline', 'Bramka ESP32 offline'], ['empty', 'Brak danych']].map(([v, l]) => `<option value="${v}"${s.scenario === v ? ' selected' : ''}>${l}</option>`).join('')}
    </select></label></div>`;
  } else if (s.mode === 'script') {
    body += `<div class="form">
      <p class="muted fs13">${s.token
        ? `Połączono z arkuszem${st.sync.at ? ' · ostatnio ' + hm(st.sync.at) : ''}. Hasło jest zapamiętane na tym urządzeniu.`
        : 'Wpisz hasło do arkusza. To urządzenie je zapamięta.'}</p>
    </div>
    ${s.token ? `<div class="form"><div class="btnrow">
        <button type="button" class="btn filled" data-act="refresh">${ICON.sync(18)}Odśwież teraz</button>
        <button type="button" class="btn outline" data-act="forget">Zapomnij hasło na tym urządzeniu</button>
      </div></div>` : passwordForm('Zapisz hasło')}
    <div class="form">
      <details class="fs13"><summary class="muted">Zaawansowane</summary>
        <label class="field"><span>Adres wdrożenia (…/exec)</span><input type="url" data-set="sheetUrl" value="${esc(s.sheetUrl)}" autocomplete="off"></label>
        <form data-form="newpw">
          <label class="field"><span>Nowe hasło (zmiana wymaga wdrożenia Odczyt.gs)</span><input type="password" name="pw" autocomplete="new-password" required minlength="6"></label>
          <button type="submit" class="btn outline">Pokaż skrót nowego hasła</button>
        </form>
        ${s.token ? `<button type="button" class="text-btn" data-act="showhash">Pokaż skrót obecnego hasła</button>` : ''}
        ${st.ui.tokenHash ? `<div class="hashbox"><div class="fs13">Wklej ten skrót do <span class="mono">READ_TOKEN_HASH</span> w Odczyt.gs i wdróż nową wersję (samo hasło nie opuszcza urządzenia):</div><code>${st.ui.tokenHash}</code><button type="button" class="text-btn" data-act="copyhash">${ICON.copy()}Kopiuj</button></div>` : ''}
      </details>
      <label class="field"><span>Odświeżanie</span><select data-set="refreshMin">${[5, 15, 60].map(v => `<option value="${v}"${Number(s.refreshMin) === v ? ' selected' : ''}>co ${v} min</option>`).join('')}</select></label>
    </div>`;
  } else {
    body += `<div class="form">
      <p class="muted fs13">W Arkuszach Google: Plik › Pobierz › Microsoft Excel (.xlsx). Plik jest czytany tylko na tym urządzeniu.</p>
      <label class="btn filled filebtn">${ICON.upload()}Wczytaj plik .xlsx<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-act-change="import" hidden></label>
      ${st.sync.fileName ? `<p class="muted fs13">Wczytano: ${esc(st.sync.fileName)} · ${st.ms.length} pomiarów · ${numDate(st.sync.at)} ${hm(st.sync.at)}</p>` : ''}
    </div>`;
  }
  if (st.ui.msg) body += `<p class="msg ${st.ui.msg.ok ? 'ok' : 'bad'}">${esc(st.ui.msg.text)}</p>`;

  const raw = st.raw?.profile?.raw || [];
  if (s.mode !== 'demo' && raw.length) {
    body += `<div class="divider"></div><h2 class="sec-h">Zakładka „Profil” w arkuszu</h2>
      <dl class="kv mx16">${raw.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v instanceof Date ? numDate(v) : /urodz|birth/i.test(k) && parseDate(v) ? numDate(parseDate(v)) : v)}</dd></div>`).join('')}</dl>`;
  }
  body += `<p class="muted fs12 center mt16">FORMA ${APP_VERSION} · dane zostają w przeglądarce na tym urządzeniu</p>`;
  return { header, body, flush: true };
}

function field(label, fromSheet, sheetVal, input) {
  if (fromSheet) return `<div class="field"><span>${label}</span><div class="ro">${esc(sheetVal || 'z arkusza')} <span class="muted fs12">· z arkusza</span></div></div>`;
  return `<label class="field"><span>${label}</span>${input}</label>`;
}

// ---------- Render ----------
const NAV = [['pulpit', 'Pulpit', ICON.home], ['historia', 'Historia', ICON.list], ['postep', 'Postęp', ICON.trend], ['pomiary', 'Pomiary', ICON.body], ['bramka', 'Bramka', ICON.chip]];
const SCREENS = { pulpit: scrPulpit, historia: scrHistoria, postep: scrPostep, cwiczenie: scrCwiczenie, analiza: scrTrendy, pomiary: scrPomiary, bramka: scrBramka, ustawienia: scrUstawienia };
const TITLES = { pulpit: 'Pulpit', historia: 'Historia', postep:'Postęp', cwiczenie:'Ćwiczenie', analiza:'Trendy', pomiary: 'Pomiary ciała', bramka: 'Bramka ESP32', ustawienia: 'Ustawienia' };

function applyTheme() {
  const t = st.settings.theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111418' : '#F8F9FC');
}

let lastRoute = null;
let refreshPending = false;
const dateFormSelector='form[data-form="measureDates"]';
function renderAfterRefresh() {
  // Keep the live date field attached while its native picker is in use.
  if (configured() && document.activeElement?.matches(dateFormSelector+' input[type="date"]')) {
    refreshPending = true;
    return;
  }
  render();
}
function render() {
  refreshPending = false;
  let r = route();
  if (r === 'sklad') r = 'pomiary';
  if (r === 'trendy') r = 'postep';
  if (!SCREENS[r]) r = 'pulpit';
  applyTheme();
  if (!st.raw && st.settings.mode === 'demo') return;
  const viewKey=r==='cwiczenie'?r+'?'+currentExercise():r;
  const sameRoute = viewKey === lastRoute;
  if (!sameRoute) st.ui.point=null;
  const opened = sameRoute ? Array.from(document.querySelectorAll('details[data-keep][open]'), el => el.dataset.keep) : [];
  const active = sameRoute ? document.activeElement?.dataset : null;
  const stepLabel = sameRoute && document.activeElement?.matches('.chart-step') ? document.activeElement.getAttribute('aria-label') : null;
  const scr = SCREENS[r]();
  $('#app').dataset.screen = r;
  const nav = r === 'ustawienia' ? '' : `<nav class="nav" aria-label="Główna nawigacja">${NAV.map(([k, l, ic]) =>
    `<a href="#/${k}"${k === (['cwiczenie','analiza'].includes(r)?'postep':r) ? ' aria-current="page"' : ''}><span class="ind">${ic()}</span><span class="lbl">${l}</span></a>`).join('')}</nav>`;
  $('#app').innerHTML = `<header class="top">${scr.header}</header><main class="main${scr.flush ? ' flush' : ''}${nav ? '' : ' no-nav'}">${scr.body}</main>${nav}`;
  for (const id of opened) {
    const disclosure = document.querySelector('details[data-keep="'+CSS.escape(id)+'"]');
    if (disclosure) disclosure.open = true;
  }
  const item=document.querySelector('.exercise-chips a[aria-current]');
  if(item) {
    const scroller=item.parentElement;
    scroller.scrollLeft+=item.getBoundingClientRect().left-scroller.getBoundingClientRect().left-(scroller.clientWidth-item.offsetWidth)/2;
  }
  if (stepLabel) {
    const control=document.querySelector('button[aria-label="'+CSS.escape(stepLabel)+'"]');
    (control?.disabled ? control.parentElement.querySelector('button:not(:disabled)') : control)?.focus({preventScroll:true});
  } else if (active?.explore || ['volume','range','bodyMetric','bodyPeriod','bodyAxis','wkPick','wkRange','exerciseMetric','exerciseMode','exercisePoint','toggleWarm'].includes(active?.act)) {
    const selector = active.explore ? '[data-explore="'+CSS.escape(active.explore)+'"]'
      : 'button'+(active.act==='wkPick'?'.work-week':'')+'[data-act="'+active.act+'"][data-v="'+CSS.escape(active.v)+'"]';
    const focusTarget=document.querySelector(selector) || (active.act==='exercisePoint' && document.querySelector('.plot-target:last-child'));
    if(focusTarget) focusTarget.focus({preventScroll:true});
  }
  document.title = TITLES[r] + ' · FORMA';
  if (!sameRoute) { window.scrollTo(0, 0); lastRoute = viewKey; }
}

// ---------- Akcje ----------
function saveSettings(patch) {
  Object.assign(st.settings, patch);
  S.saveSettings(st.settings);
}

function canReview() {
  return st.settings.mode==='script' && !!st.settings.token && st.raw?.reviewVersion===1;
}
let reviewNotice='', reviewBusy=false, reviewSession=null;
function reviewSection() {
  if (!canReview()) return '';
  return (reviewNotice ? `<p role="status" class="review-notice fs14">${esc(reviewNotice)}</p>` : '') + reviewCard(st.raw.pending);
}
function openReview(action, id) {
  if (!canReview() || reviewBusy) return;
  const row=st.raw.pending.find(r=>r.id===id);
  if (action!=='manual' && !row) return;
  reviewSession={source:st.settings.sheetUrl,token:st.settings.token};
  const dlg=$('#dlg');
  dlg.innerHTML=reviewDialog(action,row);
  dlg.setAttribute('aria-labelledby','review-title');
  dlg.addEventListener('close',()=>{dlg.removeAttribute('aria-labelledby');reviewSession=null;},{once:true});
  dlg.showModal();
}
async function submitReview(form) {
  if (reviewBusy || !reviewSession) return;
  const {source,token}=reviewSession;
  const stillCurrent=()=>canReview() && st.settings.sheetUrl===source && st.settings.token===token;
  const {action,id}=form.dataset;
  const error=form.querySelector('[role=alert]');
  const submit=form.querySelector('[type=submit]');
  const text=submit.textContent;
  error.hidden=true;
  let request;
  try {
    if (!stillCurrent()) throw new Error('Zaloguj się ponownie.');
    request=action==='manual' ? manualPayload(Object.fromEntries(new FormData(form))) : {action,id};
    reviewBusy=true;
    for (const field of form.elements) field.disabled=true;
    submit.textContent='Zapisywanie…';
    const result=await fetchSheet(source,token,request);
    if (!stillCurrent()) return;
    $('#dlg').close();
    reviewNotice=result.duplicate?'Ten pomiar jest już zapisany.':({claim:'Przypisano pomiar do Twojej historii.',dismiss:'Pominięto pomiar. Nie wpłynie na statystyki.',manual:'Dodano pomiar do historii.'})[action];
    if (id) st.raw.pending=st.raw.pending.filter(r=>r.id!==id);
    await loadData();
    if (st.sync.error) { reviewNotice+=' Odśwież dane, aby zobaczyć aktualny stan.'; render(); }
    setTimeout(()=>{reviewNotice='';document.querySelector('.review-notice')?.remove();},9000);
  } catch (e) {
    const labels={STALE:'Ten pomiar rozpatrzono już na innym urządzeniu.',PENDING:'Ten wynik czeka na potwierdzenie. Wybierz go na pulpicie.',BUSY:'Zapis trwa na innym urządzeniu. Spróbuj ponownie.',INVALID:'Sprawdź datę, masę i dodatkowe odczyty.',CONFLICT:'Dane tego pomiaru różnią się od zapisu. Sprawdź historię.'};
    error.textContent=labels[e.code] || (request?'Nie udało się potwierdzić zapisu. Odśwież historię przed ponowieniem.':e.message);
    error.hidden=false;
    if (['DENIED','LOCKED','STALE'].includes(e.code)) {
      $('#dlg').close(); await loadData();
    }
  } finally {
    reviewBusy=false;
    for (const field of form.elements) field.disabled=false;
    submit.textContent=text;
  }
}
$('#dlg').addEventListener('cancel',e=>{if(reviewBusy)e.preventDefault();});
const ACTIONS = {
  claim: el=>openReview('claim',el.dataset.id),
  dismiss: el=>openReview('dismiss',el.dataset.id),
  manual: ()=>openReview('manual'),
  cancelReview: ()=>{if(!reviewBusy)$('#dlg').close();},
  wkRange: el => {saveSettings({progressWeeks:Number(el.dataset.v)});st.ui.weekPick=null;st.ui.point=null;render();},
  wkPick: el => {st.ui.weekPick=el.dataset.v;render();},
  exerciseMetric: el => {saveSettings({exerciseMetric:el.dataset.v});st.ui.point=null;render();},
  exerciseMode: el => {saveSettings({exerciseMode:el.dataset.v});st.ui.point=null;render();},
  exercisePoint: el => {st.ui.point=el.dataset.v;render();},
  toggleWarm: el => {
    const name=el.dataset.ex, id=el.dataset.v, plans=workoutPlans() || {};
    const plan=Object.hasOwn(plans,name)?plans[name]:{};
    saveExerciseConfig(name,{setTypes:{...plan.setTypes,[id]:el.getAttribute('aria-pressed')!=='true'}});render();
  },
  bodyMetric: el => { st.ui.bodyMetric = el.dataset.v; st.ui.bodyLimit = 20; render(); },
  bodyPeriod: el => {
    if (el.dataset.v!=='custom') delete st.ui.dateDraft;
    st.ui.bodyPeriod=el.dataset.v; st.ui.bodyLimit=20; render();
  },
  bodyAxis: el => {st.ui.bodyAxis=el.dataset.v;render();},
  bodyMore: () => { st.ui.bodyLimit = (st.ui.bodyLimit || 20) + 30; render(); },
  volume: el => { st.ui.bucket = el.dataset.v; render(); },
  range: el => { st.ui.range = Number(el.dataset.v); st.ui.bucket = null; render(); },
  hist: el => { st.ui.hist = el.dataset.v; render(); },
  more: () => { st.ui.histDays += 30; render(); },
  unit: el => { saveSettings({ unit: el.dataset.v }); render(); },
  theme: el => { saveSettings({ theme: el.dataset.v }); render(); },
  mode: el => {
    ++loadVersion;
    saveSettings({ mode: el.dataset.v });
    st.raw = null; st.ui.msg = null; st.ui.tokenHash = null;
    st.sync = { at: null, error: null, loading: false };
    if (el.dataset.v === 'demo') loadData();
    else { fromCache(); prepare(); render(); if (el.dataset.v === 'script') loadData(); }
  },
  refresh: () => loadData(),
  forget: () => {
    ++loadVersion;
    saveSettings({ token: '' });
    S.clearCache();
    st.raw = null; st.ui.tokenHash = null; st.ui.msg = null; st.ui.pwMsg = null;
    st.sync = { at: null, error: null, loading: false };
    prepare(); render();
  },
  showhash: async () => { st.ui.tokenHash = await sha256hex(st.settings.token.trim()); render(); },
  copyhash: async () => {
    try { await navigator.clipboard.writeText(st.ui.tokenHash); st.ui.msg = { ok: true, text: 'Skopiowano skrót.' }; }
    catch { st.ui.msg = { ok: false, text: 'Nie udało się skopiować — zaznacz skrót ręcznie.' }; }
    render();
  },
  assign: el => openAssign(el.dataset.id),
};

function openAssign(id) {
  const m = st.ms.find(x => x.id === id);
  if (!m) return;
  const dlg = $('#dlg');
  const profiles = st.raw.profiles.map(p => p.name);
  dlg.innerHTML = `<form method="dialog" class="dlg">
    <h2 class="fs20">Przypisz pomiar</h2>
    <p class="muted fs14">${relDay(m.ts)} ${hm(m.ts)} · ${W(m.kg)} ${U()}</p>
    <div class="dlg-opts">
      ${profiles.map(p => `<button type="button" class="btn outline wide" data-act-dlg="${esc(p)}" data-id="${esc(id)}">${esc(p)}</button>`).join('')}
      <button type="button" class="btn outline wide" data-act-dlg="__excluded" data-id="${esc(id)}">Wyklucz na tym urządzeniu</button>
      ${m.assigned ? `<button type="button" class="btn outline wide" data-act-dlg="__reset" data-id="${esc(id)}">Cofnij przypisanie</button>` : ''}
    </div>
    ${st.settings.mode === 'script' && st.raw.profile?.reviewUrl ? `<p class="muted fs13"><a class="link" target="_blank" rel="noopener noreferrer" href="${esc(st.raw.profile.reviewUrl)}">Zmień dla wszystkich urządzeń i mentora</a> · w wierszu ważenia zaznacz lub odznacz „Wyklucz z analiz”.</p>` : ''}
    <div class="btnrow end"><button class="text-btn" value="cancel">Anuluj</button></div>
  </form>`;
  dlg.showModal();
}

document.addEventListener('keydown', e => {
  const target=e.target.closest('.work-week,.plot-target');
  if(!target || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
  const items=Array.from(target.parentElement.querySelectorAll(target.matches('.work-week')?'.work-week':'.plot-target'));
  const idx=items.indexOf(target);
  const next={Home:0,End:items.length-1,ArrowLeft:Math.max(0,idx-1),ArrowRight:Math.min(items.length-1,idx+1)}[e.key];
  e.preventDefault();
  items[next].focus({preventScroll:true});
  items[next].click();
});

document.addEventListener('click', e => {
  const dateField=e.target.closest('input[type="date"]');
  if (dateField?.form?.matches(dateFormSelector) && dateField.showPicker && matchMedia('(pointer: coarse)').matches) {
    try { dateField.showPicker(); e.preventDefault(); }
    catch { /* Leave the native click in place when the browser restricts showPicker. */ }
    return;
  }
  const d = e.target.closest('[data-act-dlg]');
  if (d) {
    const v = d.dataset.actDlg, id = d.dataset.id;
    if (v === '__reset') delete st.overrides[id]; else st.overrides[id] = v;
    S.saveOverrides(st.overrides);
    $('#dlg').close();
    prepare(); render();
    return;
  }
  const el = e.target.closest('[data-act]');
  if (el && ACTIONS[el.dataset.act]) { e.preventDefault(); ACTIONS[el.dataset.act](el, e); }
});

function rememberDateDraft(el) {
  if (!el.matches('input[type="date"]') || !el.form?.matches(dateFormSelector)) return false;
  const {from,to}=el.form.elements;
  st.ui.dateDraft={from:from.value,to:to.value};
  to.setCustomValidity('');
  return true;
}
document.addEventListener('input', e => rememberDateDraft(e.target));
document.addEventListener('focusout', e => {
  if (refreshPending && e.target.closest(dateFormSelector) && !e.relatedTarget?.closest?.(dateFormSelector)) {
    setTimeout(()=>{ if (refreshPending) renderAfterRefresh(); },0);
  }
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (rememberDateDraft(el)) return;
  if (el.dataset.explore) {
    const field = el.dataset.explore;
    if (!['exercise','load','measure','compare','reading'].includes(field)) return;
    if (field === 'exercise') st.ui.load = null;
    if (field === 'measure' && el.value === st.ui.compare) st.ui.compare = '';
    st.ui[field] = field === 'load' ? Number(el.value) : el.value;
    render();
    return;
  }
  if (el.dataset.actChange === 'import' && el.files?.[0]) {
    const file = el.files[0];
    try {
      const source = await readXlsx(file);
      S.saveCache({ mode: 'file', ...source, fetchedAt: Date.now(), fileName: file.name });
      fromCache(); prepare();
      st.ui.msg = { ok: true, text: `Wczytano ${st.ms.length} pomiarów z pliku ${file.name}.` };
    } catch (err) {
      st.ui.msg = { ok: false, text: 'Nie udało się odczytać pliku: ' + (err.message || err) };
    }
    render();
    return;
  }
  const key = el.dataset.set;
  if (!key) return;
  let v = el.value;
  if (['goalKg', 'startKg', 'heightCm', 'refreshMin'].includes(key)) v = v === '' ? null : Number(String(v).replace(',', '.'));
  if (key === 'sheetUrl' || key === 'token') v = String(v).trim();
  if (key === 'sheetUrl' && v !== st.settings.sheetUrl) { ACTIONS.forget(); }
  saveSettings({ [key]: v });
  if (key === 'scenario') return loadData();
  if (key === 'refreshMin') schedule();
  if (key === 'token') st.ui.tokenHash = null;
  if (['heightCm', 'birthDate', 'sex'].includes(key) && st.settings.mode !== 'demo') { if (st.settings.mode === 'file' || !st.sync.loading) fromCache(); }
  prepare(); render();
});

// ---------- Odświeżanie ----------
let timer = null;
function schedule() {
  clearInterval(timer);
  timer = setInterval(() => {
    if (st.settings.mode === 'script' && document.visibilityState === 'visible') loadData();
  }, Math.max(1, Number(st.settings.refreshMin) || 15) * 60000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const s = st.settings;
  if (s.mode === 'script' && !reviewBusy && (!st.sync.at || Date.now() - st.sync.at > 60000)) loadData();
  else renderAfterRefresh();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderAfterRefresh);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ---------- Hasło ----------
document.addEventListener('submit', async e => {
  if (e.target.matches('form[data-form="review"]')) {
    e.preventDefault();
    await submitReview(e.target);
    return;
  }
  const plan=e.target.closest('form[data-form="exercisePlan"]');
  if(plan) {
    e.preventDefault();
    const {sets,reps,step,group}=plan.elements;
    if (!!sets.value !== !!reps.value) {
      const missing=sets.value?reps:sets;
      missing.setCustomValidity('Podaj liczbę serii i powtórzeń albo pozostaw oba pola puste.');
      missing.reportValidity();missing.setCustomValidity('');return;
    }
    saveExerciseConfig(plan.dataset.ex,{sets:Number(sets.value),reps:Number(reps.value),step:Number(step.value),group:group.value});
    render();return;
  }
  const dates = e.target.closest('form[data-form="measureDates"]');
  if (dates) {
    e.preventDefault();
    const {from, to} = dates.elements;
    if (from.value > to.value) {
      to.setCustomValidity('Data końcowa musi przypadać w dniu rozpoczęcia lub później.');
      to.reportValidity();
      return;
    }
    Object.assign(st.ui, {bodyFrom:from.value, bodyTo:to.value, bodyLimit:20});
    delete st.ui.dateDraft;
    render();
    document.querySelector('[data-form="measureDates"] button')?.focus({preventScroll:true});
    return;
  }
  const nf = e.target.closest('form[data-form="newpw"]');
  if (nf) {                     // nowe hasło: zapisz tu i pokaż skrót do Odczyt.gs, bez odpytywania arkusza
    e.preventDefault();
    const pw = nf.elements.pw.value;
    if (pw.trim().length < 6) { st.ui.msg = { ok: false, text: 'Hasło ma co najmniej 6 znaków.' }; return render(); }
    const token = await tokenFromPassword(pw);
    saveSettings({ mode: 'script', token });
    st.ui.tokenHash = await sha256hex(token);
    st.ui.msg = { ok: true, text: 'Hasło zapisane na tym urządzeniu. Wklej skrót do Odczyt.gs i wdróż nową wersję.' };
    return render();
  }
  const f = e.target.closest('form[data-form="password"]');
  if (!f) return;
  e.preventDefault();
  const pw = f.elements.pw.value;
  if (pw.trim().length < 6) { st.ui.pwMsg = 'Hasło ma co najmniej 6 znaków.'; return render(); }
  saveSettings({ mode: 'script', sheetUrl: st.settings.sheetUrl || S.SHEET_URL, token: await tokenFromPassword(pw) });
  st.ui.pwMsg = null; st.ui.tokenHash = null; st.ui.msg = null;
  st.sync = { at: null, error: null, loading: false };
  await loadData();
});

// Stare linki konfiguracyjne (#/polacz?…) tylko czyścimy z paska adresu — teraz wystarcza hasło.
function dropSetupHash() {
  if (/^#\/?polacz\?/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#/pulpit');
}
window.addEventListener('hashchange', () => { dropSetupHash(); render(); });

dropSetupHash();
schedule();
loadData();
