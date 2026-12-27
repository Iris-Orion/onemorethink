'use strict';
/* 两份讲义（classical-control、motor-control）共用的交互图。所有曲线都由下面的数值模型现场计算，没有预存数据。 */
(() => {
const { PI, abs, exp, sqrt, sin, cos, atan2, log10, min, max, hypot, round } = Math;
const D = 180 / PI;

/* ---------- 复数与多项式（系数由高次到低次） ---------- */
const C = (re, im = 0) => ({ re, im });
const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const cabs = a => hypot(a.re, a.im);
const pval = (p, s) => p.reduce((r, c) => { const m = mul(r, s); return C(m.re + c, m.im); }, C(0));
const pmul = (a, b) => { const r = Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] += x * y; })); return r; };
const padd = (a, b) => { const n = max(a.length, b.length), r = Array(n).fill(0); a.forEach((x, i) => { r[n - a.length + i] += x; }); b.forEach((x, i) => { r[n - b.length + i] += x; }); return r; };
function roots(p) { // Durand–Kerner
  const q = p.map(c => c / p[0]), n = q.length - 1, R = 1 + max(...q.slice(1).map(abs));
  let z = Array.from({ length: n }, (_, k) => C(R * 0.5 * cos(2 * PI * k / n + 0.4), R * 0.5 * sin(2 * PI * k / n + 0.4)));
  for (let it = 0; it < 400; it++) {
    let ch = 0;
    for (let i = 0; i < n; i++) {
      let d = C(1);
      for (let j = 0; j < n; j++) if (j !== i) d = mul(d, C(z[i].re - z[j].re, z[i].im - z[j].im));
      const w = div(pval(q, z[i]), d);
      if (!isFinite(w.re) || !isFinite(w.im)) continue;
      z[i] = C(z[i].re - w.re, z[i].im - w.im); ch = max(ch, cabs(w));
    }
    if (ch < 1e-11 * R) break;
  }
  return z;
}
const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const logs = (a, b, n) => lin(log10(a), log10(b), n).map(v => 10 ** v);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
function rk4(f, x, h) {
  const k1 = f(x), k2 = f(x.map((v, i) => v + h / 2 * k1[i])), k3 = f(x.map((v, i) => v + h / 2 * k2[i])), k4 = f(x.map((v, i) => v + h * k3[i]));
  return x.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}
const fmt = (x, n = 2) => !isFinite(x) ? '∞' : (abs(x) < 0.5 * 10 ** -n ? 0 : x).toFixed(n).replace('-', '−');
const sig = x => { if (!isFinite(x)) return '∞'; const a = abs(x); return a === 0 ? '0' : fmt(x, a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3); };

/* ---------- 绘图 ---------- */
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.append(e); return e; };
const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.append(e); return e; };
const col = c => `var(--${c})`;
function ticks(a, b, n) {
  const raw = (b - a) / n, m = 10 ** Math.floor(log10(raw)), s = [1, 2, 5, 10].find(k => k * m >= raw * 0.999) * m, r = [];
  for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + 1e-9 * s; v += s) r.push(abs(v) < 1e-9 * s ? 0 : v);
  return r;
}
const tickText = v => { const a = abs(v); return (a >= 1e4 || (a && a < 1e-3)) ? v.toExponential(0) : String(+v.toPrecision(4)).replace('-', '−'); };
let uid = 0;

class Plot {
  constructor(parent, height = 230) {
    this.box = h('div', 'panel', parent); this.H = height;
    this.svg = el('svg', { role: 'img' }); this.box.append(this.svg);
    this.tip = h('div', 'tip', this.box);
    this.clip = 'cp' + (++uid);
    this.svg.addEventListener('pointermove', e => this.hover(e));
    this.svg.addEventListener('pointerleave', () => { this.tip.style.display = 'none'; if (this.cross) this.cross.setAttribute('visibility', 'hidden'); });
  }
  /* o: x,y 范围；xlog；xl,yl 轴名；equal；yt 纵轴刻度；title */
  begin(o) {
    const W = this.box.clientWidth || 340, H = this.H, m = { l: 46, r: 12, t: 24, b: 38 };
    this.o = o; this.m = m; this.W = W; this.series = [];
    this.svg.replaceChildren(); this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); this.svg.setAttribute('height', H);
    this.svg.setAttribute('aria-label', `${o.title || o.yl}，横轴 ${o.xl}`);
    let [x0, x1] = o.x, [y0, y1] = o.y; const pw = W - m.l - m.r, ph = H - m.t - m.b;
    if (o.equal) { // 等比例坐标，向外扩展较短的一边
      const k = max((x1 - x0) / pw, (y1 - y0) / ph), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      x0 = cx - k * pw / 2; x1 = cx + k * pw / 2; y0 = cy - k * ph / 2; y1 = cy + k * ph / 2; this.k = 1 / k;
    }
    this.r = [x0, x1, y0, y1];
    const fx = o.xlog ? log10 : v => v, a = fx(x0), b = fx(x1);
    this.X = v => m.l + (fx(v) - a) / (b - a) * pw; this.Y = v => m.t + (y1 - v) / (y1 - y0) * ph;
    this.iX = p => { const v = a + (p - m.l) / pw * (b - a); return o.xlog ? 10 ** v : v; };
    this.iY = p => y1 - (p - m.t) / ph * (y1 - y0);
    const defs = el('defs', {}, this.svg), cp = el('clipPath', { id: this.clip }, defs);
    el('rect', { x: m.l, y: m.t, width: pw, height: ph }, cp);
    const g = el('g', {}, this.svg);
    const xt = o.xlog ? lin(Math.ceil(a - 1e-9), Math.floor(b + 1e-9), round(Math.floor(b + 1e-9) - Math.ceil(a - 1e-9))).map(v => 10 ** v) : ticks(x0, x1, max(3, Math.floor(pw / 62)));
    for (const v of xt) { const p = this.X(v); el('line', { x1: p, x2: p, y1: m.t, y2: H - m.b, stroke: col('grid') }, g); this.text(p, H - m.b + 15, tickText(v), 'middle'); }
    const yt = o.yt || ticks(y0, y1, max(3, Math.floor(ph / 38)));
    for (const v of yt) if (v >= y0 - 1e-9 && v <= y1 + 1e-9) { const p = this.Y(v); el('line', { x1: m.l, x2: W - m.r, y1: p, y2: p, stroke: v === 0 ? col('line') : col('grid') }, g); this.text(m.l - 6, p + 4, tickText(v), 'end'); }
    if (!o.xlog && x0 < 0 && x1 > 0) el('line', { x1: this.X(0), x2: this.X(0), y1: m.t, y2: H - m.b, stroke: col('line') }, g);
    this.text(m.l - 36, 13, o.yl, 'start'); this.text(W - m.r, H - 6, o.xl, 'end');
    this.g = el('g', { 'clip-path': `url(#${this.clip})` }, this.svg);
    this.cross = el('line', { y1: m.t, y2: H - m.b, stroke: col('mute'), visibility: 'hidden' }, this.svg);
    return this;
  }
  text(x, y, s, anchor = 'start', cls) { const t = el('text', { x, y, 'text-anchor': anchor }, this.svg); if (cls) t.setAttribute('class', cls); t.textContent = s; return t; }
  note(x, y, s, anchor = 'start', dx = 6, dy = -6) { return this.text(this.X(x) + dx, this.Y(y) + dy, s, anchor, 't'); }
  path(pts, close) {
    const lo = this.m.t - 2000, hi = this.H + 2000; let d = '', up = true;
    for (const [x, y] of pts) { if (!isFinite(x) || !isFinite(y)) { up = true; continue; } d += (up ? 'M' : 'L') + this.X(x).toFixed(1) + ' ' + clamp(this.Y(y), lo, hi).toFixed(1); up = false; }
    return d + (close ? 'Z' : '');
  }
  line(pts, c = 'c1', o = {}) {
    el('path', { d: this.path(pts), fill: 'none', stroke: col(c), 'stroke-width': o.w || 2, 'stroke-linejoin': 'round', ...(o.dash ? { 'stroke-dasharray': '5 4' } : {}) }, this.g);
    if (o.name) this.series.push({ pts, name: o.name, unit: o.unit || '' });
    return this;
  }
  area(pts, base, c) { if (pts.length > 1) el('path', { d: this.path([[pts[0][0], base], ...pts, [pts[pts.length - 1][0], base]], true), fill: col(c), 'fill-opacity': 0.3 }, this.g); return this; }
  seg(x1, y1, x2, y2, c = 'line', o = {}) { el('line', { x1: this.X(x1), y1: this.Y(y1), x2: this.X(x2), y2: this.Y(y2), stroke: col(c), 'stroke-width': o.w || 1, ...(o.dash ? { 'stroke-dasharray': '4 4' } : {}) }, this.g); return this; }
  arrow(x, y, c, w = 2.5) {
    const a = this.X(0), b = this.Y(0), p = this.X(x), q = this.Y(y), n = hypot(p - a, q - b); if (n < 3) return this;
    const u = (p - a) / n, v = (q - b) / n, s = 9;
    el('line', { x1: a, y1: b, x2: p - u * s, y2: q - v * s, stroke: col(c), 'stroke-width': w }, this.g);
    el('path', { d: `M${p} ${q}L${p - u * s - v * s * 0.5} ${q - v * s + u * s * 0.5}L${p - u * s + v * s * 0.5} ${q - v * s - u * s * 0.5}Z`, fill: col(c) }, this.g); return this;
  }
  circle(x, y, r, c = 'line', o = {}) { el('circle', { cx: this.X(x), cy: this.Y(y), r: r * this.k, fill: 'none', stroke: col(c), 'stroke-width': o.w || 1, ...(o.dash ? { 'stroke-dasharray': '4 4' } : {}) }, this.g); return this; }
  dot(x, y, c = 'c1', r = 4.5) { el('circle', { cx: this.X(x), cy: this.Y(y), r, fill: col(c), stroke: col('bg'), 'stroke-width': 1.5 }, this.g); return this; }
  pole(x, y, c = 'ink') { const p = this.X(x), q = this.Y(y), r = 5; el('path', { d: `M${p - r} ${q - r}L${p + r} ${q + r}M${p - r} ${q + r}L${p + r} ${q - r}`, stroke: col(c), 'stroke-width': 2, fill: 'none' }, this.g); return this; }
  zero(x, y, c = 'ink') { el('circle', { cx: this.X(x), cy: this.Y(y), r: 5, fill: 'none', stroke: col(c), 'stroke-width': 2 }, this.g); return this; }
  hover(e) {
    if (!this.o || !this.series.length || this.o.nohover) return;
    const b = this.svg.getBoundingClientRect(), px = (e.clientX - b.left) * this.W / b.width;
    if (px < this.m.l || px > this.W - this.m.r) return;
    const x = this.iX(px);
    const rows = this.series.map(s => { let lo = 0, hi = s.pts.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (s.pts[k][0] <= x) lo = k; else hi = k; } const q = abs(s.pts[lo][0] - x) < abs(s.pts[hi][0] - x) ? s.pts[lo] : s.pts[hi]; return `${s.name} ${sig(q[1])}${s.unit}`; });
    this.tip.replaceChildren(...[`${this.o.xn || this.o.xl} = ${sig(x)}`, ...rows].map(s => h('div', '', null, s)));
    this.tip.style.display = 'block';
    const tw = this.tip.offsetWidth, sx = px * b.width / this.W;
    this.tip.style.left = (sx + tw + 14 > b.width ? sx - tw - 10 : sx + 10) + 'px'; this.tip.style.top = '28px';
    this.cross.setAttribute('x1', px); this.cross.setAttribute('x2', px); this.cross.setAttribute('visibility', 'visible');
  }
}

const figs = {};
/* 建立一张图：控件描述 -> 状态 s，任何变化后调用 draw */
function make(id, { controls = [], layout = '', build, draw }) { figs[id] = { controls, layout, build, draw }; }
function mount(root) {
  const f = figs[root.dataset.fig]; if (!f) return;
  const stage = root.querySelector('.stage'), s = {}, sync = {};
  const legend = h('div', 'legend', stage), panels = h('div', 'panels ' + f.layout, stage);
  const read = h('div', 'read', stage), ctl = h('div', 'ctl', stage);
  const ui = {
    s, read: t => { read.textContent = t; },
    legend: a => legend.replaceChildren(...a.map(([c, n, dash]) => { const sp = h('span'), i = h('i', dash ? 'd' : '', sp); i.style.borderColor = col(c); sp.append(n); return sp; })),
    set: (k, v) => sync[k](v), redraw: () => queue()
  };
  for (const c of f.controls) {
    const id = `${root.dataset.fig}-${c.k}`, lab = h('label', c.type === 'check' ? 'c' : '', ctl); lab.htmlFor = id;
    if (c.type === 'check') { const i = h('input', '', lab); i.type = 'checkbox'; i.id = id; i.checked = s[c.k] = !!c.v; lab.append(c.label); i.onchange = () => { s[c.k] = i.checked; queue(); }; continue; }
    h('span', '', lab, c.label);
    if (c.type === 'select') { const i = h('select', '', lab); i.id = id; c.options.forEach((o, n) => { const op = h('option', '', i, o); op.value = n; }); s[c.k] = c.v || 0; i.value = s[c.k]; i.onchange = () => { s[c.k] = +i.value; queue(); }; continue; }
    const out = h('output', '', lab), i = h('input', '', lab); i.type = 'range'; i.id = id; out.htmlFor = id;
    const L = c.log, to = L ? v => log10(v) : v => v, from = L ? v => 10 ** v : v => v;
    i.min = to(c.min); i.max = to(c.max); i.step = L ? (to(c.max) - to(c.min)) / 200 : c.step;
    const show = v => { out.textContent = (c.n != null ? fmt(v, c.n) : sig(v)) + (c.unit ? ' ' + c.unit : ''); };
    sync[c.k] = v => { v = clamp(v, c.min, c.max); s[c.k] = v; i.value = to(v); show(v); };
    sync[c.k](c.v); i.oninput = () => { s[c.k] = from(+i.value); show(s[c.k]); queue(); };
  }
  const P = f.build(panels, ui); let pending = false;
  const go = () => { pending = false; f.draw(P, s, ui); };
  const queue = () => { if (!pending) { pending = true; requestAnimationFrame(go); } };
  let w = 0; new ResizeObserver(() => { if (panels.clientWidth !== w) { w = panels.clientWidth; go(); } }).observe(panels);
}
const two = (a = 230, b = a) => p => [new Plot(p, a), new Plot(p, b)];
const yr = (pts, lo, hi) => { let a = lo, b = hi; for (const p of pts) for (const [, y] of p) if (isFinite(y)) { a = min(a, y); b = max(b, y); } const d = (b - a) * 0.06; return [a < lo ? a - d : a, b > hi ? b + d : b]; };

/* ---------- 1.1（两份讲义共用）开环电机 ---------- */
make('motor', {
  layout: 'two',
  controls: [
    { k: 'R', label: '电阻 R', min: 0.1, max: 1.5, step: 0.05, v: 0.4, unit: 'Ω', n: 2 },
    { k: 'L', label: '电感 L', min: 0.1, max: 3, step: 0.1, v: 0.6, unit: 'mH', n: 1 },
    { k: 'J', label: '惯量 J', min: 0.2, max: 6, step: 0.1, v: 2, unit: '×10⁻⁴ kg·m²', n: 1 }],
  build: two(),
  draw([a, b], s, ui) {
    const K = 0.06, L = s.L * 1e-3, J = s.J * 1e-4, te = L / s.R, tm = J * s.R / (K * K), w = [], c = [];
    const end = 0.15, n = 1500, hh = end / n; let x = [0, 0];
    for (let i = 0; i <= n; i++) { if (i % 3 === 0) { w.push([i * hh * 1e3, x[1]]); c.push([i * hh * 1e3, x[0]]); } for (let q = 0; q < 2; q++) x = rk4(([i1, o]) => [(12 - s.R * i1 - K * o) / L, K * i1 / J], x, hh / 2); }
    a.begin({ x: [0, 150], y: yr([w], 0, 210), xl: '时间 (ms)', yl: '转速 (rad/s)', xn: 't' }).line(w, 'c1', { name: 'ω' });
    b.begin({ x: [0, 150], y: yr([c], 0, 5), xl: '时间 (ms)', yl: '电流 (A)', xn: 't' }).line(c, 'c1', { name: 'i' });
    const r = roots([1, 1 / te, 1 / (te * tm)]).sort((p, q) => q.re - p.re);
    ui.read(`τe = ${fmt(te * 1e3, 2)} ms，τm = ${fmt(tm * 1e3, 1)} ms；极点 ` + (abs(r[0].im) > 1e-3 ? `${fmt(r[0].re, 0)} ± j${fmt(abs(r[0].im), 0)}` : `${fmt(r[0].re, 1)}，${fmt(r[1].re, 0)}`) + ' rad/s');
  }
});

/* ---------- 2.1 二阶系统 ---------- */
const step2 = (z, w, t) => {
  if (abs(z - 1) < 1e-4) return 1 - exp(-w * t) * (1 + w * t);
  if (z < 1) { const q = sqrt(1 - z * z); return 1 - exp(-z * w * t) * (cos(w * q * t) + z / q * sin(w * q * t)); }
  const q = sqrt(z * z - 1), p1 = w * (z - q), p2 = w * (z + q); return 1 - (p2 * exp(-p1 * t) - p1 * exp(-p2 * t)) / (p2 - p1);
};
make('second', {
  layout: 'two',
  controls: [
    { k: 'z', label: '阻尼比 ζ', min: 0, max: 1.6, step: 0.01, v: 0.35, n: 2 },
    { k: 'w', label: '自然频率 ωn', min: 0.5, max: 5, step: 0.05, v: 2, unit: 'rad/s', n: 2 }],
  build(p, ui) {
    const a = new Plot(p, 280), b = new Plot(p, 280); a.svg.classList.add('drag'); let on = false;
    const move = e => { const r = a.svg.getBoundingClientRect(), x = min(0, a.iX((e.clientX - r.left) * a.W / r.width)), y = a.iY(e.clientY - r.top), w = hypot(x, y); if (w < 0.2) return; ui.set('w', w); ui.set('z', -x / w); ui.redraw(); };
    a.svg.addEventListener('pointerdown', e => { on = true; a.svg.setPointerCapture(e.pointerId); move(e); });
    a.svg.addEventListener('pointermove', e => { if (on) move(e); });
    for (const t of ['pointerup', 'pointercancel']) a.svg.addEventListener(t, () => { on = false; });
    return [a, b];
  },
  draw([a, b], s, ui) {
    const { z, w } = s, d = z < 1 ? w * sqrt(1 - z * z) : 0;
    a.begin({ x: [-5.4, 1], y: [-5.4, 5.4], equal: true, xl: 'Re s', yl: 'Im s', title: 's 平面极点' });
    a.circle(0, 0, w, 'line', { dash: true });
    if (z < 1) a.seg(0, 0, -9 * z, 9 * sqrt(1 - z * z), 'line', { dash: true }).seg(0, 0, -9 * z, -9 * sqrt(1 - z * z), 'line', { dash: true });
    if (z < 1) a.pole(-z * w, d, 'c1').pole(-z * w, -d, 'c1'); else { const q = w * sqrt(z * z - 1); a.pole(-z * w + q, 0, 'c1').pole(-z * w - q, 0, 'c1'); }
    const pts = lin(0, 10, 500).map(t => [t, step2(z, w, t)]);
    b.begin({ x: [0, 10], y: [0, 2], xl: '时间 (s)', yl: '阶跃响应 y', xn: 't' });
    if (z > 0 && z < 1) for (const g of [1, -1]) b.line(lin(0, 10, 100).map(t => [t, 1 + g * exp(-z * w * t) / sqrt(1 - z * z)]), 'line', { w: 1, dash: true });
    b.line(pts, 'c1', { name: 'y' });
    ui.read(z === 0 ? '无阻尼，等幅振荡' : `超调 ${z < 1 ? fmt(100 * exp(-PI * z / sqrt(1 - z * z)), 1) : '0'}%，包络估计的调节时间 4/(ζωn) = ${z < 1 ? fmt(4 / (z * w), 2) + ' s' : '不适用（过阻尼）'}`);
  }
});

/* ---------- 2.2 零点 ---------- */
make('zero', {
  controls: [{ k: 'T', label: '零点系数 Tz', min: -1.5, max: 1.5, step: 0.05, v: -0.8, unit: 's', n: 2 }],
  build: p => new Plot(p, 260),
  draw(a, s, ui) {
    const z = 0.7, q = sqrt(1 - z * z), g = t => exp(-z * t) * sin(q * t) / q, t = lin(0, 10, 400);
    const y0 = t.map(v => [v, step2(z, 1, v)]), y = t.map((v, i) => [v, y0[i][1] + s.T * g(v)]);
    a.begin({ x: [0, 10], y: [-0.8, 1.8], xl: '时间 (s)', yl: '阶跃响应', xn: 't' }).line(y0, 'mute', { dash: true, name: '无零点' }).line(y, 'c1', { name: '有零点' });
    ui.legend([['c1', '有零点'], ['mute', '无零点', 1]]);
    const lo = min(...y.map(p => p[1])), hi = max(...y.map(p => p[1]));
    ui.read((s.T ? `零点 s = ${fmt(-1 / s.T, 2)}（${s.T < 0 ? '右' : '左'}半平面）；` : '无零点；') + `超调 ${fmt(100 * (hi - 1), 1)}%，反向峰值 ${fmt(100 * max(0, -lo), 1)}%`);
  }
});

/* ---------- 3.1 Bode ---------- */
make('bode', {
  layout: 'two',
  controls: [
    { k: 'z', label: '阻尼比 ζ', min: 0.05, max: 1.2, step: 0.01, v: 0.2, n: 2 },
    { k: 'd', label: '延迟 τ', min: 0, max: 0.5, step: 0.01, v: 0, unit: 's', n: 2 },
    { k: 'w', label: '探测频率 ω', min: 0.1, max: 10, log: true, v: 0.8, unit: 'rad/s' }],
  build(p) { const a = new Plot(p, 210), b = new Plot(p, 210), c = new Plot(p, 190); c.box.style.gridColumn = '1/-1'; return [a, b, c]; },
  draw([a, b, c], s, ui) {
    const G = w => { const re = 1 - w * w, im = 2 * s.z * w; return [1 / hypot(re, im), -atan2(im, re) - w * s.d]; };
    const W = logs(0.1, 10, 300), [m, ph] = G(s.w);
    a.begin({ x: [0.1, 10], y: [-40, 20], xlog: true, xl: 'ω / ωn', yl: '幅值 (dB)', xn: 'ω' }).line([[0.1, 0], [1, 0], [10, -40]], 'mute', { w: 1, dash: true }).line(W.map(w => [w, 20 * log10(G(w)[0])]), 'c1', { name: '|G|', unit: ' dB' }).dot(s.w, 20 * log10(m));
    b.begin({ x: [0.1, 10], y: [-360, 0], yt: [-360, -270, -180, -90, 0], xlog: true, xl: 'ω / ωn', yl: '相位 (°)', xn: 'ω' }).line(W.map(w => [w, G(w)[1] * D]), 'c1', { name: '∠G', unit: '°' }).dot(s.w, ph * D);
    const t = lin(0, 4 * PI, 300), A = max(1.2, m * 1.1);
    c.begin({ x: [0, 4 * PI], y: [-A, A], xl: 'ωt (rad)', yl: '稳态波形', xn: 'ωt' }).line(t.map(v => [v, cos(v)]), 'mute', { dash: true, name: '输入' }).line(t.map(v => [v, m * cos(v + ph)]), 'c1', { name: '输出' });
    ui.legend([['c1', '实际曲线 / 输出'], ['mute', '渐近线 / 输入', 1]]);
    ui.read(`|G| = ${fmt(m, 3)}（${fmt(20 * log10(m), 1)} dB），∠G = ${fmt(ph * D, 1)}°` + (s.z < 0.7071 ? `；谐振峰 Mr = ${fmt(1 / (2 * s.z * sqrt(1 - s.z * s.z)), 2)}，在 ω = ${fmt(sqrt(1 - 2 * s.z * s.z), 2)}` : '；无谐振峰'));
  }
});

/* ---------- 4.1 PI 反馈 ---------- */
make('feedback', {
  layout: 'two',
  controls: [{ k: 'p', label: 'Kp', min: 0, max: 10, step: 0.1, v: 3, n: 1 }, { k: 'i', label: 'Ki', min: 0, max: 20, step: 0.1, v: 0, n: 1 }],
  build: two(),
  draw([a, b], s, ui) {
    const y = [], u = []; let x = [0, 0]; const hh = 0.004;
    for (let k = 0; k <= 3000; k++) { const t = k * hh, d = t >= 6 ? -1 : 0, U = v => s.p * (1 - v[0]) + v[1]; if (k % 5 === 0) { y.push([t, x[0]]); u.push([t, U(x)]); } x = rk4(v => [-v[0] + U(v) + d, s.i * (1 - v[0])], x, hh); }
    a.begin({ x: [0, 12], y: yr([y], 0, 1.4), xl: '时间 (s)', yl: '输出 y', xn: 't' }).seg(0, 1, 12, 1, 'mute', { dash: true }).line(y, 'c1', { name: 'y' });
    b.begin({ x: [0, 12], y: yr([u], -0.5, 3), xl: '时间 (s)', yl: '控制量 u', xn: 't' }).line(u, 'c1', { name: 'u' });
    ui.read(s.i > 0 ? `闭环特征多项式 s² + ${fmt(1 + s.p, 1)}s + ${fmt(s.i, 1)}，ζ = ${fmt((1 + s.p) / (2 * sqrt(s.i)), 2)}；阶跃与恒定扰动的稳态误差均为 0` : `稳态误差：加扰动前 1/(1+Kp) = ${fmt(1 / (1 + s.p), 3)}，加扰动后 2/(1+Kp) = ${fmt(2 / (1 + s.p), 3)}`);
  }
});

/* ---------- 频域工具 ---------- */
function margins(L, a, b, n = 3000) { // L(w)->复数；相位沿频率展开
  const W = logs(a, b, n); let pm = Infinity, gm = Infinity, wc = NaN, ms = 0, wms = 0, prev = null, ph = 0;
  for (const w of W) {
    const l = L(w), m = cabs(l); let p = atan2(l.im, l.re);
    if (prev) { while (p - ph > PI) p -= 2 * PI; while (p - ph < -PI) p += 2 * PI; } else if (p > 0) p -= 2 * PI;
    if (prev) {
      if ((prev.m - 1) * (m - 1) < 0) { const f = Math.log(prev.m) / (Math.log(prev.m) - Math.log(m)), q = PI + prev.p + f * (p - prev.p); if (q < pm) { pm = q; wc = prev.w * (w / prev.w) ** f; } }
      const k = Math.floor((prev.p + PI) / (2 * PI)), j = Math.floor((p + PI) / (2 * PI));
      if (k !== j) { const f = (2 * PI * max(k, j) - PI - prev.p) / (p - prev.p), g = 1 / (prev.m * (m / prev.m) ** f); gm = min(gm, g); }
    }
    const S = 1 / cabs(C(1 + l.re, l.im)); if (S > ms) { ms = S; wms = w; }
    prev = { w, m, p }; ph = p;
  }
  return { pm, gm, wc, ms, wms };
}

/* ---------- 5.1 Nyquist ---------- */
make('nyquist', {
  layout: 'two',
  controls: [{ k: 'K', label: '增益 K', min: 0.2, max: 8, step: 0.05, v: 1.5, n: 2 }, { k: 'd', label: '延迟 τ', min: 0, max: 1, step: 0.01, v: 0, unit: 's', n: 2 }],
  build: two(290),
  draw([a, b], s, ui) {
    const L = w => { const p = div(C(s.K), mul(C(0, w), mul(C(1, w), C(1, 0.2 * w)))); return mul(p, C(cos(w * s.d), -sin(w * s.d))); };
    const q = margins(L, 0.01, 200), ok = q.pm > 0 && q.gm > 1;
    a.begin({ x: [-2.6, 1.4], y: [-2, 2], equal: true, xl: 'Re L', yl: 'Im L', title: 'Nyquist 图' }).circle(0, 0, 1, 'mute', { dash: true }).circle(-1, 0, 1 / q.ms, 'c2', { w: 1.5 });
    a.line(logs(0.02, 100, 900).map(w => { const l = L(w); return [l.re, l.im]; }), 'c1').dot(-1, 0, 'ink', 4); a.note(-1, 0, '−1', 'end', -6, -7);
    const hh = 0.005, N = 4000, buf = new Float64Array(N + 1), nd = round(s.d / hh), y = []; let x = [0, 0, 0];
    for (let k = 0; k <= N; k++) { buf[k] = s.K * (1 - x[0]); if (k % 10 === 0) y.push([k * hh, x[0]]); if (abs(x[0]) > 1e4) break; if (nd === 0) x = rk4(v => [v[1], v[2], (s.K * (1 - v[0]) - v[1] - 1.2 * v[2]) / 0.2], x, hh); else { const u = k >= nd ? buf[k - nd] : 0; x = rk4(v => [v[1], v[2], (u - v[1] - 1.2 * v[2]) / 0.2], x, hh); } }
    b.begin({ x: [0, 20], y: [-1, 3], xl: '时间 (s)', yl: '闭环阶跃响应', xn: 't' }).seg(0, 1, 20, 1, 'mute', { dash: true }).line(y, 'c1', { name: 'y' });
    ui.read(ok ? `稳定。GM = ${fmt(q.gm, 2)}，PM = ${fmt(q.pm * D, 1)}°，ωc = ${fmt(q.wc, 2)} rad/s，延迟裕度 ${fmt(q.pm / q.wc, 2)} s，Ms = ${fmt(q.ms, 2)}` : `不稳定，曲线包围 −1（PM = ${fmt(q.pm * D, 1)}°）`);
  }
});

/* ---------- 6.1 根轨迹 ---------- */
const RL = [
  { n: 'K / [s(s+1)(s+5)]', N: [1], D: [1, 6, 5, 0], x: [-9, 3], K: 60 },
  { n: 'K(s+2) / [s(s+1)(s+5)]', N: [1, 2], D: [1, 6, 5, 0], x: [-9, 3], K: 60 },
  { n: 'K(s+1) / s²', N: [1, 1], D: [1, 0, 0], x: [-5, 2], K: 6 },
  { n: 'K / (s²−1)，只有比例', N: [1], D: [1, 0, -1], x: [-4, 3], K: 6 },
  { n: 'K(s+2) / [(s²−1)(s+12)]，加超前', N: [1, 2], D: pmul([1, 0, -1], [1, 12]), x: [-14, 4], K: 150 },
  { n: 'K(2−s) / [(s+1)(s+2)]，右半平面零点', N: [-1, 2], D: [1, 3, 2], x: [-6, 9], K: 8 }];
make('rlocus', {
  controls: [{ k: 'g', type: 'select', label: '开环 L(s)', options: RL.map(r => r.n), v: 0 }, { k: 'f', label: '增益位置（占最大值）', min: 0, max: 1, step: 0.002, v: 0.4, n: 3 }],
  build: p => new Plot(p, 360),
  draw(a, s, ui) {
    const r = RL[s.g], K = r.K * s.f * s.f, w = (r.x[1] - r.x[0]) * 0.3;
    a.begin({ x: r.x, y: [-w, w], equal: true, xl: 'Re s', yl: 'Im s', title: '根轨迹' });
    const at = k => roots(padd(r.D, r.N.map(c => c * k)));
    if (!r.path) { // 轨迹只与开环有关，算一次后缓存
      const branches = r.path = r.D.slice(1).map(() => []); let last = null;
      for (const k of lin(0, 1, 5000).map(v => r.K * 3 * v ** 3)) { // 就近匹配，连成连续分支
        let z = at(k); if (last) { const o = []; for (const l of last) { let j = 0; z.forEach((q, i) => { if (hypot(q.re - l.re, q.im - l.im) < hypot(z[j].re - l.re, z[j].im - l.im)) j = i; }); o.push(z.splice(j, 1)[0]); } z = o; }
        z.forEach((q, i) => branches[i].push([q.re, q.im])); last = z;
      }
    }
    r.path.forEach(b => a.line(b, 'c1', { w: 1.8 }));
    roots(r.D).forEach(q => a.pole(q.re, q.im)); if (r.N.length > 1) roots(r.N).forEach(q => a.zero(q.re, q.im));
    const cl = at(K); cl.forEach(q => a.dot(q.re, q.im, 'c2', 6));
    const m = max(...cl.map(q => q.re));
    ui.legend([['c1', '根轨迹'], ['c2', '当前闭环极点']]);
    ui.read(`K = ${sig(K)}；闭环极点 ` + cl.filter(q => q.im > -1e-6).map(q => abs(q.im) < 1e-5 ? fmt(q.re, 2) : `${fmt(q.re, 2)} ± j${fmt(q.im, 2)}`).join('，') + (abs(m) < 1e-5 ? '；临界' : m < 0 ? '；稳定' : '；不稳定'));
  }
});

/* ---------- 7.1 水床 ---------- */
make('waterbed', {
  controls: [{ k: 'K', label: '增益 K', min: 0.6, max: 20, step: 0.1, v: 5, n: 1 }, { k: 'u', type: 'check', label: '不稳定对象（极点 s = 1）' }],
  build: p => new Plot(p, 290),
  draw(a, s, ui) {
    // 稳定：K/[s(s+2)]；不稳定：K(s+2)/[(s²−1)(0.05s+1)]
    const N = s.u ? [s.K, 2 * s.K] : [s.K], Dn = s.u ? pmul([1, 0, -1], [0.05, 1]) : [1, 2, 0], T = padd(Dn, N);
    const lnS = w => Math.log(cabs(pval(Dn, C(0, w))) / cabs(pval(T, C(0, w)))), end = s.u ? 40 : 12;
    const pts = lin(1e-3, end, 1200).map(w => [w, lnS(w)]);
    a.begin({ x: [0, end], y: [-3, 1.5], xl: 'ω (rad/s)', yl: 'ln|S(jω)|', xn: 'ω' });
    a.area(pts.map(([x, y]) => [x, min(0, y)]), 0, 'c1').area(pts.map(([x, y]) => [x, max(0, y)]), 0, 'c2').line(pts, 'ink', { w: 1.5, name: 'ln|S|' });
    let A = 0, B = 0; const lo = 1e-7, hi = 1e5, n = 20000, dl = Math.log(hi / lo) / n; // 对数网格中点积分
    for (let i = 0; i < n; i++) { const w = lo * exp((i + 0.5) * dl), v = lnS(w) * w * dl; if (v < 0) A -= v; else B += v; }
    B += lnS(hi) * hi; // 尾部 ∝ 1/ω²
    ui.legend([['c1', '抑制（|S| < 1）'], ['c2', '放大（|S| > 1）']]);
    ui.read(`放大面积 ${fmt(B, 2)} − 抑制面积 ${fmt(A, 2)} = ${fmt(B - A, 2)}（定理值 ${s.u ? 'π = 3.14' : '0'}）；Ms = ${fmt(exp(max(...pts.map(p => p[1]))), 2)}`);
  }
});

/* ---------- 8.1 PID ---------- */
make('pid', {
  layout: 'two',
  controls: [{ k: 'p', label: 'Kp', min: 0, max: 30, step: 0.1, v: 6, n: 1 }, { k: 'i', label: 'Ki', min: 0, max: 30, step: 0.1, v: 5, n: 1 }, { k: 'd', label: 'Kd', min: 0, max: 3, step: 0.02, v: 0.8, n: 2 }],
  build: two(250),
  draw([a, b], s, ui) {
    const wf = 100, hh = 0.002, y = [], u = []; let x = [0, 0, 0, 0, 0], iae = 0;
    for (let k = 0; k <= 5000; k++) {
      const t = k * hh, d = t >= 5 ? -1 : 0, U = v => s.p * (1 - v[2]) + v[3] - s.d * wf * (v[2] - v[4]);
      if (k % 5 === 0) { y.push([t, x[2]]); u.push([t, U(x)]); } iae += abs(1 - x[2]) * hh; if (abs(x[2]) > 1e4) break;
      x = rk4(v => [-v[0] + U(v) + d, (v[0] - v[1]) / 0.2, (v[1] - v[2]) / 0.05, s.i * (1 - v[2]), wf * (v[2] - v[4])], x, hh);
    }
    a.begin({ x: [0, 10], y: [-0.2, 2], xl: '时间 (s)', yl: '输出 y', xn: 't' }).seg(0, 1, 10, 1, 'mute', { dash: true }).line(y, 'c1', { name: 'y' });
    b.begin({ x: [0, 10], y: [-10, max(12, s.p * 1.1)], xl: '时间 (s)', yl: '控制量 u', xn: 't' }).line(u, 'c1', { name: 'u' });
    const Dc = pmul(pmul([1, 1], [0.2, 1]), [0.05, 1]), Nc = padd(pmul([s.p, s.i], [1 / wf, 1]), [s.d, 0, 0]);
    const cl = roots(padd(pmul(pmul(Dc, [1, 0]), [1 / wf, 1]), Nc)), st = s.i === 0 ? cl.filter(q => cabs(q) > 1e-7).every(q => q.re < 0) : cl.every(q => q.re < 0);
    const L = w => div(pval(Nc, C(0, w)), pval(pmul(pmul(Dc, [1, 0]), [1 / wf, 1]), C(0, w)));
    const os = max(...y.filter(p => p[0] < 5).map(p => p[1])) - 1;
    ui.read(st ? `超调 ${fmt(100 * max(0, os), 1)}%，10 s 内 IAE = ${fmt(iae, 2)}，Ms = ${fmt(margins(L, 0.01, 2000).ms, 2)}` : '闭环不稳定');
  }
});

/* ---------- 8.2 积分饱和 ---------- */
make('windup', {
  layout: 'two',
  controls: [{ k: 'm', label: '限幅 umax', min: 0.3, max: 3, step: 0.05, v: 0.5, n: 2 }, { k: 'i', label: 'Ki', min: 0.2, max: 3, step: 0.05, v: 1, n: 2 }],
  build: two(250),
  draw([a, b], s, ui) {
    const kp = 2, hh = 0.005, sim = mode => {
      let y = 0, I = 0; const Y = [], U = [];
      for (let k = 0; k <= 5000; k++) { const e = 1 - y, u = kp * e + I, v = clamp(u, -s.m, s.m); if (k % 10 === 0) { Y.push([k * hh, y]); U.push([k * hh, v]); } let di = s.i * e; if (mode === 1 && u !== v && u * e > 0) di = 0; if (mode === 2) di += 2 * (v - u); y += hh * (v - 0.2 * y); I += hh * di; }
      return [Y, U];
    };
    const R = [0, 1, 2].map(sim), names = ['无处理', '钳位', '反算'], cs = ['c2', 'c1', 'c3'];
    a.begin({ x: [0, 25], y: yr(R.map(r => r[0]), 0, 1.6), xl: '时间 (s)', yl: '输出 y', xn: 't' }).seg(0, 1, 25, 1, 'mute', { dash: true });
    b.begin({ x: [0, 25], y: [-s.m * 1.15, s.m * 1.15], xl: '时间 (s)', yl: '限幅后的 u', xn: 't' });
    R.forEach((r, i) => { a.line(r[0], cs[i], { name: names[i], dash: i === 2 }); b.line(r[1], cs[i], { name: names[i], dash: i === 2 }); });
    ui.legend(cs.map((c, i) => [c, names[i], i === 2]));
    ui.read((s.m < 0.2 * 1.0001 ? '限幅低于维持目标所需的 0.2；' : '') + '超调：' + R.map((r, i) => `${names[i]} ${fmt(100 * max(0, max(...r[0].map(p => p[1])) - 1), 1)}%`).join('，'));
  }
});

/* ---------- 9.1 混叠 ---------- */
make('alias', {
  controls: [{ k: 'f', label: '信号频率', min: 0.5, max: 25, step: 0.1, v: 9, unit: 'Hz', n: 1 }],
  build: p => new Plot(p, 230),
  draw(a, s, ui) {
    const fs = 10, fa = s.f - fs * round(s.f / fs), ph = 0.5;
    a.begin({ x: [0, 1.5], y: [-1.3, 1.3], xl: '时间 (s)', yl: '信号', xn: 't' }).line(lin(0, 1.5, 1500).map(t => [t, sin(2 * PI * s.f * t + ph)]), 'line', { w: 1.2, name: '真实' }).line(lin(0, 1.5, 400).map(t => [t, sin(2 * PI * fa * t + ph)]), 'c1', { name: '重建' });
    for (let k = 0; k <= 15; k++) a.dot(k / fs, sin(2 * PI * s.f * k / fs + ph), 'c2');
    ui.legend([['line', '真实信号'], ['c2', '采样值'], ['c1', '采样后看到的频率']]);
    ui.read(`Nyquist 频率 5 Hz；${s.f <= 5 ? '无混叠' : `${fmt(s.f, 1)} Hz 混叠为 ${fmt(abs(fa), 1)} Hz`}`);
  }
});

/* ---------- 9.2 离散化 ---------- */
make('discrete', {
  controls: [{ k: 'T', label: '采样周期 T', min: 0.01, max: 0.5, step: 0.01, v: 0.15, unit: 's', n: 2 }, { k: 'd', type: 'check', label: '加入一拍计算延迟' }],
  build: p => new Plot(p, 260),
  draw(a, s, ui) {
    // C = 4(s+1)/(0.25s+1)，G = 1/[s(s+1)]
    const q = 2 / s.T, a0 = 0.25 * q + 1, b0 = 4 * (q + 1) / a0, b1 = 4 * (1 - q) / a0, a1 = (1 - 0.25 * q) / a0;
    const m = 20, hh = s.T / m, y = []; let x = [0, 0], u = 0, e1 = 0, u1 = 0, hold = 0;
    for (let k = 0; k * s.T <= 6; k++) { const e = 1 - x[0]; u = b0 * e + b1 * e1 - a1 * u1; const out = s.d ? u1 : u; e1 = e; u1 = u; hold = out; for (let j = 0; j < m; j++) { y.push([k * s.T + j * hh, x[0]]); x = rk4(v => [v[1], hold - v[1]], x, hh); } if (abs(x[0]) > 1e4) break; }
    const c = lin(0, 6, 300).map(t => [t, step2(0.5, 4, t)]);
    a.begin({ x: [0, 6], y: [-0.5, 2.5], xl: '时间 (s)', yl: '阶跃响应', xn: 't' }).line(c, 'mute', { dash: true, name: '连续' }).line(y, 'c1', { name: '数字' });
    ui.legend([['c1', '数字控制'], ['mute', '连续设计', 1]]);
    const wc = 4 * sqrt(sqrt(1 + 4 * 0.5 ** 4) - 2 * 0.25), loss = wc * s.T * (s.d ? 1.5 : 0.5) * D, pm = 180 / PI * atan2(1, sqrt(sqrt(1.25) - 0.5));
    ui.read(`ωc = ${fmt(wc, 2)} rad/s，原相位裕度 ${fmt(pm, 1)}°，等效延迟 ${s.d ? '1.5' : '0.5'}T 约损失 ${fmt(loss, 1)}°`);
  }
});

/* ---------- 电机 4.1 级联 ---------- */
make('cascade', {
  layout: 'two',
  controls: [
    { k: 'f', label: '电流环带宽 fcc', min: 100, max: 1000, step: 10, v: 500, unit: 'Hz', n: 0 },
    { k: 'd', label: '阻尼因子 δ', min: 1.1, max: 8, step: 0.1, v: 4, n: 1 },
    { k: 'm', label: '电流限幅', min: 5, max: 60, step: 1, v: 20, unit: 'A', n: 0 },
    { k: 'p', type: 'check', label: '参考低通 Kd/(s+Kd)' }],
  build: two(250),
  draw([a, b], s, ui) {
    const R = 0.4, L = 0.6e-3, K = 0.06, J = 2e-4, w = 2 * PI * s.f, tau = 1 / w, Ka = L * w, Kb = R / L;
    const Kd = 1 / (s.d * s.d * tau), Kc = 1 / (s.d * K / J * tau), hh = 5e-6, W = [], Q = [], N = 16000;
    let i = 0, o = 0, Ii = 0, Is = 0, r = s.p ? 0 : 50;
    for (let k = 0; k <= N; k++) { // 连续控制器，小步长欧拉
      const t = k * hh, TL = t >= 0.04 ? 0.3 : 0; if (s.p) r += hh * Kd * (50 - r);
      const e = r - o, q = Kc * e + Is, iq = clamp(q, -s.m, s.m); Is += hh * (Kc * Kd * e + (iq - q) * Kd * 4);
      const ei = iq - i, v = Ka * ei + Ii + K * o, vs = clamp(v, -24, 24); Ii += hh * (Ka * Kb * ei + (vs - v) * Kb);
      if (k % 40 === 0) { W.push([t * 1e3, o]); Q.push([t * 1e3, i]); }
      i += hh * (vs - R * i - K * o) / L; o += hh * (K * i - TL) / J;
    }
    a.begin({ x: [0, 80], y: yr([W], 0, 70), xl: '时间 (ms)', yl: '转速 (rad/s)', xn: 't' }).seg(0, 50, 80, 50, 'mute', { dash: true }).line(W, 'c1', { name: 'ω' });
    b.begin({ x: [0, 80], y: yr([Q], -10, 22), xl: '时间 (ms)', yl: '电流 (A)', xn: 't' }).line(Q, 'c1', { name: 'i' });
    ui.read(`Ka = ${fmt(Ka, 2)} V/A，Kb = ${fmt(Kb, 0)} rad/s；Kc = ${fmt(Kc, 2)} A·s/rad，Kd = ${fmt(Kd, 0)} rad/s；速度环 ${fmt(w / s.d / 2 / PI, 0)} Hz，ζ = ${fmt((s.d - 1) / 2, 2)}，PM = ${fmt((Math.atan(s.d) - Math.atan(1 / s.d)) * D, 1)}°`);
  }
});

/* ---------- 电机 5.1 FOC ---------- */
make('foc', {
  layout: 'two',
  controls: [
    { k: 't', label: '转子电角度 θ', min: 0, max: 360, step: 1, v: 15, unit: '°', n: 0 },
    { k: 'd', label: '给定 id*', min: -1, max: 1, step: 0.05, v: 0, n: 2 },
    { k: 'q', label: '给定 iq*', min: -1, max: 1, step: 0.05, v: 1, n: 2 },
    { k: 'e', label: '角度误差 ε', min: -120, max: 120, step: 1, v: 0, unit: '°', n: 0 }],
  build: two(300),
  draw([a, b], s, ui) {
    const th = s.t / D, e = s.e / D, I = x => [s.d * cos(x + e) - s.q * sin(x + e), s.d * sin(x + e) + s.q * cos(x + e)];
    const ph = x => { const [al, be] = I(x); return [al, -al / 2 + sqrt(3) / 2 * be, -al / 2 - sqrt(3) / 2 * be]; };
    const [al, be] = I(th), id = al * cos(th) + be * sin(th), iq = -al * sin(th) + be * cos(th);
    a.begin({ x: [-1.5, 1.5], y: [-1.5, 1.5], equal: true, xl: 'α', yl: 'β', title: '电流矢量' });
    ['a', 'b', 'c'].forEach((n, k) => { const g = k * 2 * PI / 3; a.seg(0, 0, 1.35 * cos(g), 1.35 * sin(g), 'mute', { dash: true }); a.note(1.35 * cos(g), 1.35 * sin(g), n, 'start', 4, k === 0 ? -5 : 4); });
    a.arrow(1.2 * cos(th), 1.2 * sin(th), 'mute', 1.5); a.note(1.2 * cos(th), 1.2 * sin(th), 'd', 'start', 5, -5);
    a.arrow(-1.2 * sin(th), 1.2 * cos(th), 'mute', 1.5); a.note(-1.2 * sin(th), 1.2 * cos(th), 'q', 'start', 5, -5);
    a.arrow(al, be, 'c1', 3); if (hypot(al, be) > 0.2) a.note(al * 0.6, be * 0.6, 'i', 'start', 8, 12);
    const x = lin(0, 360, 240); b.begin({ x: [0, 360], y: [-1.5, 1.5], xl: 'θ (°)', yl: '三相电流', xn: 'θ' });
    ['c1', 'c2', 'c3'].forEach((c, k) => { b.line(x.map(v => [v, ph(v / D)[k]]), c, { name: 'i' + 'abc'[k] }); });
    b.seg(s.t, -1.5, s.t, 1.5, 'mute', { dash: true }); ['c1', 'c2', 'c3'].forEach((c, k) => b.dot(s.t, ph(th)[k], c));
    ui.legend([['c1', '矢量 i / ia'], ['c2', 'ib'], ['c3', 'ic']]);
    ui.read(`iα = ${fmt(al)}，iβ = ${fmt(be)}；真实 id = ${fmt(id)}，iq = ${fmt(iq)}；转矩 ∝ iq` + (s.q * iq < -1e-9 ? '，方向已反' : ''));
  }
});

/* ---------- 电机 6.1 SVPWM ---------- */
make('svpwm', {
  layout: 'two',
  controls: [{ k: 'm', label: '调制度', min: 0.1, max: 1.3, step: 0.005, v: 1.1, n: 3 }],
  build: two(250),
  draw([a, b], s, ui) {
    const x = lin(0, 360, 360), base = v => [0, 1, 2].map(k => s.m * cos(v / D - k * 2 * PI / 3)), cut = v => clamp(v, -1, 1);
    [[a, '正弦调制'], [b, '零序注入']].forEach(([p, title], z) => {
      const f = v => { const u = base(v), o = z ? -(max(...u) + min(...u)) / 2 : 0; return u.map(q => cut(q + o)); };
      p.begin({ x: [0, 360], y: [-2.4, 2.4], xl: '电角度 (°)', yl: title + '（单位 Vdc/2）', xn: 'θ' }).seg(0, 1, 360, 1, 'mute', { dash: true }).seg(0, -1, 360, -1, 'mute', { dash: true });
      p.line(x.map(v => { const u = f(v); return [v, u[0] - u[1]]; }), 'c2', { name: '线电压 ab', w: 1.5, dash: true }).line(x.map(v => [v, f(v)[0]]), 'c1', { name: 'a 相桥臂' });
    });
    ui.legend([['c1', 'a 相桥臂输出'], ['c2', '线电压 vab', 1]]);
    ui.read(s.m <= 1 ? '两种方法都不削顶，线电压相同' : s.m <= 2 / sqrt(3) ? '正弦调制已削顶，线电压失真；零序注入仍是正弦线电压' : '超过 1.155，两种方法都进入过调制');
  }
});

/* ---------- 10.1 动量轮 ---------- */
make('pendulum', {
  layout: 'two',
  controls: [
    { k: 'p', label: 'kp', min: 0, max: 800, step: 1, v: 371, unit: 's⁻²', n: 0 },
    { k: 'd', label: 'kd', min: 0, max: 80, step: 0.2, v: 30.6, unit: 's⁻¹', n: 1 },
    { k: 'w', label: 'w = ρ·kw', min: 0, max: 15, step: 0.05, v: 4.6, unit: 's⁻¹', n: 2 },
    { k: 'b', label: '角度零偏', min: -2, max: 2, step: 0.1, v: 0, unit: '°', n: 1 },
    { k: 'T', label: '总延迟', min: 0, max: 60, step: 1, v: 5, unit: 'ms', n: 0 }],
  build(p, ui) {
    const a = new Plot(p, 220), b = new Plot(p, 220), c = new Plot(p, 210); c.box.style.gridColumn = '1/-1';
    const o = { a, b, c, t: 0, th: [], om: [] }, bt = h('button', '', c.box, '播放'); bt.type = 'button'; bt.style.cssText = 'position:absolute;right:0;top:0;min-height:44px;min-width:64px;font:inherit;font-size:14px';
    o.stop = () => { cancelAnimationFrame(o.raf); o.raf = 0; bt.textContent = '播放'; };
    bt.onclick = () => { if (o.raf) { o.stop(); return; } bt.textContent = '停止'; const t0 = performance.now(); const f = n => { const t = max(0, (n - t0) / 1000); if (t >= 4) { o.stop(); o.frame(4); return; } o.frame(t); o.raf = requestAnimationFrame(f); }; o.raf = requestAnimationFrame(f); };
    return o;
  },
  draw(o, s, ui) {
    o.stop();
    const A = 98, hh = 0.0005, nd = round(s.T / 1000 / hh), N = 8000, buf = new Float64Array(N + 1), rho = 1, th = [], om = [], lim = 60; let x = [3 / D, 0, 0], fell = false, phi = 0; const ang = [];
    // Ω 以 ρ=1 归一化：w = ρ kw，图中轮速为 Ω/ρ
    for (let k = 0; k <= N; k++) {
      buf[k] = clamp(s.p * (x[0] + s.b / D) + s.d * x[1] + s.w * x[2], -lim, lim); const u = k >= nd ? buf[k - nd] : 0;
      if (k % 10 === 0) { th.push([k * hh, x[0] * D]); om.push([k * hh, x[2]]); ang.push(phi); }
      if (!fell) { x = rk4(v => [v[1], A * sin(v[0]) - u, rho * u], x, hh); phi += x[2] * hh * 3; if (abs(x[0]) > PI / 4) { fell = true; x = [Math.sign(x[0]) * PI / 4, 0, x[2]]; } }
    }
    const big = max(...th.map(p => abs(p[1]))), R = big > 12 ? 48 : 12;
    o.a.begin({ x: [0, 4], y: [-R, R], xl: '时间 (s)', yl: '倾角 (°)', xn: 't' }).line(th, 'c1', { name: 'θ', unit: '°' });
    const m = max(3, ...om.map(p => abs(p[1]))) * 1.1; o.b.begin({ x: [0, 4], y: [-m, m], xl: '时间 (s)', yl: '轮速 Ω/ρ (rad/s)', xn: 't' }).line(om, 'c1', { name: 'Ω/ρ' });
    o.frame = t => {
      const i = min(th.length - 1, round(t / (hh * 10))), q = th[i][1] / D, c = o.c, W = c.W = c.box.clientWidth || 600, H = 210;
      c.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); c.svg.setAttribute('height', H); c.svg.setAttribute('aria-label', '动量轮摆示意'); c.svg.replaceChildren();
      const px = W / 2, py = 185, l = 105, cx = px + l * sin(q), cy = py - l * cos(q);
      el('line', { x1: px - 130, x2: px + 130, y1: py, y2: py, stroke: col('line'), 'stroke-width': 1.5 }, c.svg); el('line', { x1: px, x2: px, y1: py, y2: 30, stroke: col('line'), 'stroke-dasharray': '4 4' }, c.svg);
      el('line', { x1: px, y1: py, x2: cx, y2: cy, stroke: col('ink'), 'stroke-width': 5, 'stroke-linecap': 'round' }, c.svg);
      el('circle', { cx, cy, r: 34, fill: col('bg'), stroke: col('c1'), 'stroke-width': 6 }, c.svg);
      for (let k = 0; k < 3; k++) { const g = ang[i] + k * PI / 3; el('line', { x1: cx - 32 * cos(g), y1: cy - 32 * sin(g), x2: cx + 32 * cos(g), y2: cy + 32 * sin(g), stroke: col('c1'), 'stroke-width': 2 }, c.svg); }
      c.text(0, 16, `t = ${fmt(t, 2)} s，θ = ${fmt(q * D, 1)}°`, 'start', 't');
    };
    o.frame(0);
    const ok = s.w > 0 && s.p > A && (s.d - s.w) * (s.p - A) > A * s.w, r = roots([1, s.d - s.w, s.p - A, A * s.w]).filter(z => z.im > -1e-6);
    ui.read(`无延迟线性模型：${ok ? '稳定' : s.w === 0 && s.p > A && s.d > 0 ? '角度稳定，轮速为零极点（会漂移）' : '不稳定'}，极点 ` + r.map(z => abs(z.im) < 1e-4 ? fmt(z.re, 1) : `${fmt(z.re, 1)} ± j${fmt(z.im, 1)}`).join('，') + `；含延迟和限幅的仿真：${fell ? '倒下' : '4 s 内未倒下'}`);
  }
});

/* ---------- 电机 2.1 PWM 纹波 ---------- */
make('pwm', {
  layout: 'two',
  controls: [
    { k: 'D', label: '占空比 D', min: 0.05, max: 0.95, step: 0.01, v: 0.35, n: 2 },
    { k: 'f', label: 'PWM 频率', min: 5, max: 50, step: 1, v: 20, unit: 'kHz', n: 0 },
    { k: 'L', label: '电感 L', min: 0.1, max: 2, step: 0.05, v: 0.6, unit: 'mH', n: 2 },
    { k: 'o', label: '采样偏离中点', min: -0.5, max: 0.5, step: 0.01, v: 0, unit: '周期', n: 2 }],
  build: two(240),
  draw([a, b], s, ui) {
    const V = 24, T = 1000 / s.f, I0 = 5, pp = V * s.D * (1 - s.D) / (s.L * s.f); // T: µs；pp: A
    const cur = t => { const x = t - Math.floor(t), y = x - 0.5, h2 = s.D / 2; return I0 + (abs(y) <= h2 ? pp * y / s.D : (y > 0 ? pp / 2 - pp * (y - h2) / (1 - s.D) : -pp / 2 - pp * (y + h2) / (1 - s.D))); };
    const v = [], n = 4; for (let k = 0; k < n; k++) for (const [x, y] of [[0, 0], [0.5 - s.D / 2, 0], [0.5 - s.D / 2, V], [0.5 + s.D / 2, V], [0.5 + s.D / 2, 0], [1, 0]]) v.push([(k + x) * T, y]);
    a.begin({ x: [0, n * T], y: [0, 28], xl: '时间 (µs)', yl: '桥臂电压 (V)', xn: 't' }).line(v, 'c1').seg(0, V * s.D, n * T, V * s.D, 'mute', { dash: true });
    const R = max(1, pp * 0.65); b.begin({ x: [0, n * T], y: [I0 - R, I0 + R], xl: '时间 (µs)', yl: '电流 (A)', xn: 't' }).seg(0, I0, n * T, I0, 'mute', { dash: true }).line(lin(0, n, 800).map(t => [t * T, cur(t)]), 'c1', { name: 'i', unit: ' A' });
    for (let k = 0; k < n; k++) { const t = k + 0.5 + s.o; if (t >= 0 && t <= n) b.dot(t * T, cur(t), 'c2', 5); }
    ui.legend([['c1', '瞬时值'], ['c2', '采样值'], ['mute', '周期平均', 1]]);
    ui.read(`纹波峰峰值 ${fmt(pp, 2)} A；采样误差 ${fmt(cur(0.5 + s.o) - I0, 3)} A`);
  }
});

/* ---------- 电机 3.1 数字电流环 ---------- */
make('curloop', {
  controls: [
    { k: 'f', label: '设计带宽 fcc', min: 100, max: 2000, step: 10, v: 500, unit: 'Hz', n: 0 },
    { k: 'l', label: '电感估计值 / 真实值', min: 0.5, max: 2.5, step: 0.05, v: 1, n: 2 },
    { k: 'r', label: '电阻估计值 / 真实值', min: 0.5, max: 2, step: 0.05, v: 1, n: 2 }],
  build: p => new Plot(p, 260),
  draw(p, s, ui) {
    const R = 0.4, L = 0.6e-3, T = 1e-4, w = 2 * PI * s.f, Ka = L * s.l * w, KaKb = R * s.r * w, a = exp(-R * T / L), pts = [], ref = 5;
    let i = 0, I = 0, u1 = 0; const sub = 8;
    for (let k = 0; k < 60; k++) { const e = ref - i, u = Ka * e + I; I += T * KaKb * e; for (let j = 0; j < sub; j++) { const x = u1 / R; pts.push([(k + j / sub) * 0.1, x + (i - x) * exp(-R * T * j / sub / L)]); } i = a * i + (1 - a) * u1 / R; u1 = u; if (abs(i) > 1e4) break; }
    p.begin({ x: [0, 6], y: [-1, 11], xl: '时间 (ms)', yl: '电流 (A)', xn: 't' }).line(lin(0, 6, 200).map(t => [t, ref * (1 - exp(-w * t / 1000))]), 'mute', { dash: true, name: '理想' }).line(pts, 'c1', { name: '数字' });
    // 含延迟的开环：C(z)·z⁻¹·G(z)，在单位圆上求裕度
    const Lz = x => { const z = C(cos(x * T), sin(x * T)), C1 = div(C(KaKb * T), C(z.re - 1, z.im)), Cz = C(Ka + C1.re, C1.im); return mul(div(Cz, z), div(C((1 - a) / R), C(z.re - a, z.im))); };
    const q = margins(Lz, 10, PI / T * 0.999), ch = roots(padd(pmul(pmul([1, -1], [1, -a]), [1, 0]), [Ka * (1 - a) / R, (KaKb * T - Ka) * (1 - a) / R])), rho = max(...ch.map(cabs));
    ui.legend([['c1', '数字电流环'], ['mute', '理想一阶', 1]]);
    ui.read(rho < 1 ? `Ka = ${fmt(Ka, 2)} V/A，Kb = ${fmt(KaKb / Ka, 0)} rad/s；实际穿越 ${fmt(q.wc / 2 / PI, 0)} Hz，PM = ${fmt(q.pm * D, 1)}°，超调 ${fmt(max(0, (max(...pts.map(v => v[1])) / ref - 1) * 100), 1)}%` : '不稳定');
  }
});

/* ---------- 电机 6.2 转矩边界 ---------- */
const PM = { R: 0.4, L: 0.6e-3, p: 4, lam: 0.01, Kt: 0.06 };
function iqMax(id, wm, Vm, Im) { // 给定 id 时电压圆与电流圆允许的最大 iq（电动）
  const we = PM.p * wm, X = we * PM.L, E = X * id + we * PM.lam, A = PM.R * PM.R + X * X, B = PM.R * E - X * PM.R * id, Q = (PM.R * id) ** 2 + E * E - Vm * Vm, d = B * B - A * Q;
  if (d < 0) return NaN; const v = (-B + sqrt(d)) / A; return v < 0 ? NaN : min(v, sqrt(max(0, Im * Im - id * id)));
}
make('envelope', {
  controls: [{ k: 'V', label: '母线电压 Vdc', min: 12, max: 48, step: 1, v: 24, unit: 'V', n: 0 }, { k: 'I', label: '电流上限 Imax', min: 2, max: 40, step: 1, v: 20, unit: 'A', n: 0 }],
  build: p => new Plot(p, 270),
  draw(p, s, ui) {
    const Vm = s.V / sqrt(3), W = lin(0, 1000, 500), a = [], b = []; let w1 = 0, wb = 0;
    for (const w of W) {
      const q = iqMax(0, w, Vm, s.I); if (isFinite(q)) { a.push([w, PM.Kt * q]); w1 = w; if (q > s.I * 0.999) wb = w; }
      let m = -1; for (let k = 0; k <= 100; k++) { const v = iqMax(-s.I * k / 100, w, Vm, s.I); if (v > m) m = v; } if (m >= 0) b.push([w, PM.Kt * m]);
    }
    p.begin({ x: [0, 1000], y: [0, PM.Kt * s.I * 1.15], xl: '机械转速 (rad/s)', yl: '最大转矩 (N·m)', xn: 'ω' }).line(b, 'c2', { dash: true, name: '弱磁' }).line(a, 'c1', { name: 'id = 0' });
    ui.legend([['c1', 'id = 0'], ['c2', '最优 id（弱磁）', 1]]);
    ui.read(`堵转转矩 ${fmt(PM.Kt * s.I, 2)} N·m；id = 0 时转矩从约 ${fmt(wb, 0)} rad/s 开始下降，空载极限 ${fmt(Vm / (PM.p * PM.lam), 0)} rad/s`);
  }
});

/* ---------- 电机 7.1 锁相环 ---------- */
make('pll', {
  controls: [
    { k: 'n', type: 'select', label: '编码器每转计数 N', options: ['1024', '4096', '16384'], v: 1 },
    { k: 't', label: '差分窗口 Tv', min: 0.1, max: 5, step: 0.1, v: 1, unit: 'ms', n: 1 },
    { k: 'w', label: '锁相环 ωn（ζ = 1）', min: 50, max: 3000, log: true, v: 500, unit: 'rad/s', n: 0 }],
  build: p => new Plot(p, 280),
  draw(p, s, ui) {
    const N = [1024, 4096, 16384][s.n], T = 1e-4, sub = 5, res = 2 * PI / N, win = round(s.t / 0.1), q = [], tr = [], df = [], pl = []; let th = 0.0007, eh = th, wh = 10;
    const w = t => t < 0.05 ? 10 : t < 0.07 ? 10 + 500 * (t - 0.05) : 20;
    for (let k = 0; k <= 1200; k++) {
      const t = k * T, m = Math.floor(th / res) * res + res / 2; q.push(m);
      for (let j = 0; j < sub; j++) { const e = m - eh, h1 = T / sub; eh += h1 * (wh + 2 * s.w * e); wh += h1 * s.w * s.w * e; }
      tr.push([t * 1e3, w(t)]); pl.push([t * 1e3, wh]); if (k >= win) df.push([t * 1e3, (m - q[k - win]) / (win * T)]);
      th += w(t + T / 2) * T;
    }
    p.begin({ x: [20, 120], y: [0, 32], xl: '时间 (ms)', yl: '转速 (rad/s)', xn: 't' }).line(df, 'c2', { w: 1.2, name: '差分' }).line(tr, 'mute', { dash: true, name: '真实' }).line(pl, 'c1', { name: '锁相环' });
    ui.legend([['mute', '真实转速', 1], ['c2', '窗口差分'], ['c1', '锁相环']]);
    ui.read(`差分分辨率 ${fmt(res / (win * T), 2)} rad/s，延迟 ${fmt(s.t / 2, 2)} ms；锁相环等效延迟 2ζ/ωn = ${fmt(2000 / s.w, 2)} ms，加速段滞后 ${fmt(1000 / s.w, 2)} rad/s`);
  }
});

/* ---------- 电机 9.1 真实执行器下的平衡 ---------- */
make('actuator', {
  layout: 'two',
  controls: [
    { k: 'th', label: '初始倾角', min: 1, max: 30, step: 0.5, v: 10, unit: '°', n: 1 },
    { k: 'I', label: '电流上限', min: 1, max: 20, step: 0.5, v: 5, unit: 'A', n: 1 },
    { k: 'f', label: '电流环带宽', min: 1, max: 1000, log: true, v: 300, unit: 'Hz' },
    { k: 'c', label: '摩擦转矩', min: 0, max: 40, step: 1, v: 0, unit: 'mN·m', n: 0 },
    { k: 'w0', label: '初始轮速', min: -340, max: 340, step: 5, v: 0, unit: 'rad/s', n: 0 }],
  build(p) { const r = [new Plot(p, 220), new Plot(p, 220), new Plot(p, 200)]; r[2].box.style.gridColumn = '1/-1'; return r; },
  draw([a, b, c], s, ui) {
    const Ib = 0.01, Iw = 5e-4, G = 0.981, rho = 20, kp = 371, kd = 30.6, kw = 4.6 / rho, hh = 1e-4, Vm = 24 / sqrt(3), wc = 2 * PI * s.f, th = [], om = [], cu = [];
    let x = s.th / D, v = 0, O = s.w0, i = 0, fell = false, pk = 0; const den = 1 - exp(-wc * hh);
    for (let k = 0; k <= 40000; k++) {
      if (k % 40 === 0) { th.push([k * hh, x * D]); om.push([k * hh, O]); cu.push([k * hh, i]); }
      if (fell) continue;
      const rel = O - v, need = Ib * (kp * x + kd * v + kw * O) / PM.Kt, sg = need >= 0 ? 1 : -1;
      let lim = iqMax(0, abs(rel), Vm, s.I); if (rel * sg < 0) lim = s.I; if (!isFinite(lim)) lim = 0; // 制动方向只受电流限制
      i += den * (sg * min(abs(need), lim) - i); if (rel * i > 0) i = clamp(i, -lim, lim);
      const tq = PM.Kt * i - s.c * 1e-3 * Math.tanh(rel / 0.5);
      v += hh * (G * sin(x) - tq) / Ib; x += hh * v; O += hh * tq / Iw; pk = max(pk, abs(O - s.w0)); if (abs(x) > PI / 4) { fell = true; i = 0; x = Math.sign(x) * PI / 4; }
    }
    const R = max(...th.map(p => abs(p[1]))) * 1.1, m = max(20, ...om.map(p => abs(p[1]))) * 1.1;
    a.begin({ x: [0, 4], y: [-R, R], xl: '时间 (s)', yl: '倾角 (°)', xn: 't' }).line(th, 'c1', { name: 'θ', unit: '°' });
    b.begin({ x: [0, 4], y: [-m, m], xl: '时间 (s)', yl: '轮速 Ω (rad/s)', xn: 't' }).line(om, 'c1', { name: 'Ω' });
    c.begin({ x: [0, 1], y: [-s.I * 1.1, s.I * 1.1], xl: '时间 (s)，前 1 秒', yl: '电流 iq (A)', xn: 't' }).line(cu.filter(p => p[0] <= 1), 'c1', { name: 'iq', unit: ' A' });
    ui.read(`命题 9.1 的倾角上限 ${fmt(PM.Kt * s.I / G * D, 1)}°；命题 9.2 的轮速变化下限 ${fmt(rho * sqrt(98.1) * s.th / D, 1)} rad/s，` + (fell ? '仿真：倒下' : `仿真峰值 ${fmt(pk, 1)} rad/s，未倒下`));
  }
});

document.querySelectorAll('figure[data-fig]').forEach(mount);
})();
