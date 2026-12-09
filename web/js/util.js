// Formatowanie po polsku i operacje na datach.
export const DAY = 86400000;
export const MON = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
export const MON_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export const DOW = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const ok = v => v != null && Number.isFinite(v);

export function fmt(v, d = 1) {
  if (!ok(v)) return '—';
  const r = Number(v.toFixed(d));
  const s = Math.abs(r).toFixed(d).replace('.', ',');
  return r < 0 ? '−' + s : s;
}

export function fmtSigned(v, d = 1) {
  if (!ok(v)) return '—';
  const r = Number(v.toFixed(d));
  const s = Math.abs(r).toFixed(d).replace('.', ',');
  return r < 0 ? '−' + s : r > 0 ? '+' + s : s;
}

export function fmtInt(v) {
  if (!ok(v)) return '—';
  return Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export const pad = n => String(n).padStart(2, '0');
export const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
export const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
export const shortDate = d => d.getDate() + ' ' + MON[d.getMonth()];
export const longDate = d => d.getDate() + ' ' + MON_GEN[d.getMonth()] + ' ' + d.getFullYear();
export const numDate = d => pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
export const numDateShort = d => pad(d.getDate()) + '.' + pad(d.getMonth() + 1);
export const isoDate = d => d ? dayKey(d) : '';

export function relDay(d, now = new Date()) {
  const n = daysBetween(d, now);
  if (n === 0) return 'Dziś';
  if (n === 1) return 'Wczoraj';
  return DOW[d.getDay()] + ' ' + shortDate(d) + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '');
}

export function relDayLower(d, now = new Date()) {
  const n = daysBetween(d, now);
  if (n === 0) return 'dziś';
  if (n === 1) return 'wczoraj';
  return shortDate(d);
}

export function duration(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' h ' + (m % 60) + ' min';
  return Math.floor(h / 24) + ' d ' + (h % 24) + ' h';
}

export function ago(ms) {
  if (ms < 60000) return Math.max(0, Math.round(ms / 1000)) + ' s temu';
  return duration(ms) + ' temu';
}

export function parseNum(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).trim().replace(',', '.').replace(/[^\d.\-]/g, '');
  if (!s) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

/** Data z ISO, obiektu Date albo numeru seryjnego arkusza (dni od 30.12.1899, czas lokalny). */
export function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v))) {
    const n = Number(v);
    if (n > 20000 && n < 80000) {
      const days = Math.floor(n), frac = n - days;
      const d = new Date(1899, 11, 30 + days);
      d.setTime(d.getTime() + Math.round(frac * DAY));
      return d;
    }
    return null;
  }
  const s = String(v).trim();
  const pl = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (pl) return new Date(+pl[3], +pl[2] - 1, +pl[1], +(pl[4] || 0), +(pl[5] || 0), +(pl[6] || 0));
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
