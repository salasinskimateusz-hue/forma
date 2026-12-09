// Wykresy SVG: kropki = pomiary, linia = średnia krocząca, pas = stagnacja.
import { esc } from './util.js';

/**
 * o.points [{t, v}]  o.ma [{t, v}]  o.start, o.end (ms)
 * o.w, o.h  o.pad {l, r, t, b}  o.stagFrom (ms | null)  o.stagLabel
 * o.xLabels [{text, pos: 'start'|'middle'|'end'}]  o.axis (bool)  o.dot (px)  o.aria
 */
export function chart(o) {
  const w = o.w ?? 358, h = o.h ?? 236;
  const p = Object.assign({ l: 36, r: 8, t: 12, b: 26 }, o.pad || {});
  const vals = o.points.map(q => q.v).concat(o.ma.map(q => q.v));
  const mn = Math.min(...vals), mx = Math.max(...vals);
  let lo, hi;
  if (o.axis === false) { lo = mn - 0.3; hi = mx + 0.3; }
  else { lo = Math.floor(mn - 0.2); hi = Math.ceil(mx + 0.2); }
  if (hi - lo < 1) { const c = (hi + lo) / 2; lo = c - 0.5; hi = c + 0.5; }
  const span = Math.max(1, o.end - o.start);
  const x = t => p.l + ((t - o.start) / span) * (w - p.l - p.r);
  const y = v => p.t + ((hi - v) / (hi - lo)) * (h - p.t - p.b);
  const out = [];
  out.push(`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.aria || '')}">`);
  if (o.stagFrom != null) {
    const sx = Math.max(p.l, x(o.stagFrom)) - 4;
    out.push(`<rect x="${sx.toFixed(1)}" y="${p.t - 6}" width="${Math.max(0, w - p.r - sx + 4).toFixed(1)}" height="${h - p.t - p.b + 10}" rx="6" class="c-stag"></rect>`);
    if (o.stagLabel) out.push(`<text x="${(sx + 8).toFixed(1)}" y="${p.t + 8}" class="c-lbl c-lbl-b">${esc(o.stagLabel)}</text>`);
  }
  if (o.axis !== false) {
    const r = hi - lo, step = r <= 4 ? 1 : r <= 10 ? 2 : 5;
    const ticks = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) ticks.push(t);
    out.push(`<path d="${ticks.map(t => 'M' + p.l + ' ' + y(t).toFixed(1) + 'H' + (w - p.r)).join('')}" class="c-grid"></path>`);
    ticks.forEach(t => out.push(`<text x="0" y="${(y(t) + 4).toFixed(1)}" class="c-lbl">${Math.round(t * 10) / 10}</text>`));
  }
  const dot = o.dot ?? 5;
  out.push(`<path d="${o.points.map(q => 'M' + x(q.t).toFixed(1) + ' ' + y(q.v).toFixed(1) + 'h0').join('')}" class="c-dot" stroke-width="${dot}"></path>`);
  if (o.ma.length > 1) out.push(`<path d="${o.ma.map((q, i) => (i ? 'L' : 'M') + x(q.t).toFixed(1) + ' ' + y(q.v).toFixed(1)).join('')}" class="c-ma" stroke-width="${o.maW ?? 3}"></path>`);
  (o.xLabels || []).forEach(l => {
    const xx = l.pos === 'start' ? p.l : l.pos === 'end' ? w - p.r : (p.l + w - p.r) / 2;
    const anchor = l.pos === 'start' ? 'start' : l.pos === 'end' ? 'end' : 'middle';
    out.push(`<text x="${xx}" y="${h - 6}" text-anchor="${anchor}" class="c-lbl">${esc(l.text)}</text>`);
  });
  out.push('</svg>');
  return out.join('');
}
