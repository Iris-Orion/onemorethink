// 只有界面。规则在 rules.js，搜索在 search.js，网络在 net.js，训练在 learn.js。
import { Game, moveName } from './rules.js';
const $ = i => document.getElementById(i), pct = v => Math.round(50 + 50 * v) + '%', N = 9, A = 81;
const worker = f => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => f(e.data); w.onerror = e => $('msg').textContent = '后台线程出错：' + (e.message || '浏览器不支持模块线程'); return w; };
const play = moves => { const g = new Game(N); moves.forEach(a => g.play(a)); return g; };

// ———— 画棋盘 ————
function board(g, { dots, own, last = true, hit, labels = true } = {}) {
  const c = p => [50 + 50 * (p % N), 50 + 50 * (p / N | 0)]; let s = `<svg class="go" viewBox="${labels ? '0 0 500 500' : '20 20 460 460'}" role="img" aria-label="9×9 棋盘"><rect class="w" width="500" height="500" rx="5"/>`;
  for (let i = 0; i < N; i++) { const k = 50 + 50 * i; s += `<line x1="50" x2="450" y1="${k}" y2="${k}"/><line y1="50" y2="450" x1="${k}" x2="${k}"/>`; if (labels) s += `<text x="${k}" y="490">${'ABCDEFGHJ'[i]}</text><text x="13" y="${k + 5}">${9 - i}</text>`; }
  for (const p of [20, 24, 40, 56, 60]) { const [x, y] = c(p); s += `<circle cx="${x}" cy="${y}" r="4"/>`; }
  for (let p = 0; p < A; p++) {
    const [x, y] = c(p);
    if (g.b[p]) s += `<circle cx="${x}" cy="${y}" r="23.5" fill="${g.b[p] > 0 ? '#1a1613' : '#fff'}" stroke="#1a1613"/>`;
    if (last && g.last === p) s += `<circle cx="${x}" cy="${y}" r="7" fill="#d8402c"/>`;
    if (own && Math.abs(own[p]) > .1) { const r = 4 + 7 * Math.abs(own[p]); s += `<rect class="${own[p] > 0 ? 'ob' : 'on'}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" stroke="${g.b[p] > 0 ? '#fff' : '#1a1613'}"/>`; }
    if (dots && dots[p] > .004) { const r = 5 + 18 * Math.sqrt(dots[p]); s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#b92c1b" opacity=".88"/>` + (dots[p] >= .05 ? `<text x="${x}" y="${y + 5}" style="fill:#fff;font-weight:700">${Math.round(dots[p] * 100)}</text>` : ''); }
    if (hit && !g.b[p]) s += `<circle class="hit" data-p="${p}" cx="${x}" cy="${y}" r="24"/>`;
  }
  return s + '</svg>';
}

// ———— 权重文件 ————
const decode = s => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);  // 权重存成 base64 文本
const cache = {}; let marks = [];
async function weights(m) {
  if (m === 'mine') return mine;
  return cache[m] ||= decode((await (await fetch(new URL(`../weights/w${m}.json`, import.meta.url))).json()).float32);
}
let mine = null; try { const s = localStorage.getItem('go9-mine'); if (s) mine = decode(s); } catch {}
const mark = m => m === 'mine' ? '你训练的那个' : +m ? `${+m} 分钟` : '没训练，全靠随机';

// ———— 对弈 ————
let moves = [], id = 0, info = null, view = '', own = null, busy = false, over = false;
const brain = worker(d => {
  if (d.id !== id) return;
  if (d.type === 'look') { own = d.own; if (!info) bar(d.v * d.turn); return draw(); }
  info = d; bar(d.q * play(moves).turn); draw();
  if (d.done) {
    busy = false; let b = 0; d.N.forEach((n, i) => { if (n > d.N[b]) b = i; }); const g = play(moves);
    // 开头两手按访问次数随机，免得每局一样；对方停了且数子已赢，就跟着停
    if (g.t < 2) { let r = Math.random() * d.visits; b = d.N.findIndex(n => (r -= n) < 0); if (b < 0) b = 0; }
    const a = g.passes && g.winner() === g.turn ? A : d.moves[b];
    setTimeout(() => { if (d.id === id) put(a, d); }, +$('side').value ? 0 : 350);
  }
});
const bar = v => { $('wr').style.width = pct(v); $('wrt').textContent = `它认为黑棋胜率 ${pct(v)}，白棋胜率 ${pct(-v)}`; };
function draw() {
  const g = play(moves), src = info; let marksOn = null;
  if (view === 'N' && src) { marksOn = new Float32Array(A); src.moves.forEach((a, i) => { if (a < A && !g.b[a]) marksOn[a] = src.N[i] / src.visits; }); }
  const me = +$('side').value, mineTurn = !over && !busy && g.turn === me;
  $('board').innerHTML = board(g, { dots: marksOn, own: view === 'O' ? own : null, hit: mineTurn });
  if (src) {
    const o = src.moves.map((a, i) => [a, src.N[i], src.Q[i], src.P[i]]).sort((x, y) => y[1] - x[1]).slice(0, 5).filter(x => x[1]);
    $('think').innerHTML = `<table class="num"><thead><tr><th>它${busy ? '正在想' : '刚才想过'}</th><th>直觉 P</th><th>试了 N</th><th>胜率 Q</th></tr></thead><tbody>${o.map(([a, n, q, p], i) => `<tr class="${i ? '' : 'on'}"><td>${moveName(a, N)}</td><td>${Math.round(p * 100)}%</td><td>${n}</td><td>${pct(q)}</td></tr>`).join('')}</tbody></table><p class="pass">预想的后续：${src.pv.map(a => moveName(a, N)).join(' ')}</p>`;
  } else $('think').innerHTML = '';
}
function next() {
  const g = play(moves), me = +$('side').value; id++;
  if (g.over()) {
    over = true; busy = false; const s = g.score(); own = [...g.owner()]; view = 'O'; press();
    $('msg').textContent = `终局：黑子空减白子空 ${s}，贴 7.5，${s > 7.5 ? '黑' : '白'}胜 ${Math.abs(s - 7.5)}`; return draw();
  }
  over = false;
  if (g.turn === me) { busy = false; $('msg').textContent = (g.passes ? '它停了一手。' : '') + `轮到你，${me > 0 ? '黑' : '白'}棋`; brain.postMessage({ type: 'look', moves, id }); }
  else { busy = true; $('msg').textContent = `它在想，${g.turn > 0 ? '黑' : '白'}棋`; brain.postMessage({ type: 'look', moves, id }); brain.postMessage({ type: 'think', moves, sims: Math.max(1, +$('sims').value), id }); }
  draw();
}
const put = a => { moves = [...moves, a]; next(); };
$('board').onclick = e => { const p = e.target.dataset?.p; if (p === undefined || busy || over) return; if (!play(moves).legal().includes(+p)) { $('msg').textContent = '这里不能下：没有气，或者会让盘面重复'; return; } info = null; put(+p); };
async function reset() { id++; busy = false; brain.postMessage({ type: 'stop' }); moves = []; info = own = null; const w = await weights($('who').value); brain.postMessage({ type: 'load', weights: w }); next(); }
$('new').onclick = reset; $('side').onchange = reset;
$('who').onchange = async () => { id++; busy = false; info = null; brain.postMessage({ type: 'load', weights: await weights($('who').value) }); next(); };
$('undo').onclick = () => { if (!moves.length) return; const me = +$('side').value; id++; let k = moves.length - 1; while (me && k > 0 && play(moves.slice(0, k)).turn !== me) k--; moves = moves.slice(0, k); info = null; if (view === 'O' && over) { view = ''; press(); } next(); };
$('pass').onclick = () => { if (!busy && !over && +$('side').value) put(A); };
const press = () => { $('vN').setAttribute('aria-pressed', view === 'N'); $('vO').setAttribute('aria-pressed', view === 'O'); };
$('vN').onclick = () => { view = view === 'N' ? '' : 'N'; press(); draw(); }; $('vO').onclick = () => { view = view === 'O' ? '' : 'O'; press(); draw(); };

// ———— 成长过程 ————
let gm = [], gi = 0, gk = 0;
const eye = worker(d => { if (d.id !== gi) return; const x = new Float32Array(A); d.moves.forEach((a, i) => { if (a < A) x[a] = d.P[i]; });
  $('gb').innerHTML = board(play(gm), { dots: x, own: d.own }); let b = 0; d.P.forEach((p, i) => { if (p > d.P[b]) b = i; });
  $('gv').textContent = `最想下 ${moveName(d.moves[b], N)}（${Math.round(d.P[b] * 100)}%），认为黑棋胜率 ${pct(d.v * d.turn)}`; });
async function grow(k) { gk = k; const i = ++gi; $('gn').textContent = +marks[k] ? `训练 ${+marks[k]} 分钟后` : '训练前'; const w = await weights(marks[k]); if (i !== gi) return; eye.postMessage({ type: 'load', weights: w }); eye.postMessage({ type: 'look', moves: gm, id: i }); lossChart(); }
$('g0').onclick = () => { gm = []; grow(gk); }; $('g1').onclick = () => { gm = moves.slice(); while (play(gm).over()) gm.pop(); grow(gk); };
let log = [];
function lossChart() {
  const el = $('loss'), w = el.clientWidth, h = 230, l = 34, r = 60; if (!log.length || !w) return; const T = log.at(-1).min, top = 4, x = m => l + (w - l - r) * m / T, y = v => 10 + (h - 40) * (1 - v / top); let s = '';
  for (const v of [0, 1, 2, 3, 4]) s += `<line x1="${l}" x2="${w - r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="4" y="${y(v) + 5}">${v}</text>`;
  const D = log.filter(e => e.policy); for (const [k, n, c, dy] of [['policy', '着法', 'var(--red)', 5], ['value', '胜负', 'var(--pos)', 0], ['owner', '地盘', 'var(--ink)', 12]]) s += `<path d="M${D.map(e => x(e.min) + ' ' + y(e[k])).join('L')}" fill="none" stroke="${c}" stroke-width="2"/><text x="${w - r + 6}" y="${y(D.at(-1)[k]) + dy}">${n}</text>`;
  const m = +marks[gk]; s += `<line x1="${x(m)}" x2="${x(m)}" y1="10" y2="${h - 30}" stroke="var(--red)" stroke-dasharray="4 3"/>`;
  for (let m = 0; m <= T; m += 15) s += `<text x="${x(m)}" y="${h - 8}" text-anchor="middle">${m} 分</text>`; el.innerHTML = `<g font-size="13" fill="var(--ink)">${s}</g>`;
}

// ———— 浏览器里训练 ————
let team = [], cur = null, stats, clock;
const cores = navigator.hardwareConcurrency || 4, nw = Math.max(1, Math.min(6, cores - 2));
$('nw').innerHTML = Array.from({ length: Math.max(nw, Math.min(12, cores)) }, (_, i) => `<option ${i + 1 === nw ? 'selected' : ''}>${i + 1}</option>`).join('');
function halt() { team.forEach(w => w.terminate()); team = []; clearInterval(clock); $('go').textContent = '开始训练';
  if (cur && stats.steps) { mine = cur; try { let s = ''; const u = new Uint8Array(cur.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); localStorage.setItem('go9-mine', btoa(s)); } catch {} options(); } }
$('go').onclick = async () => {
  if (team.length) return halt();
  const from = $('from').value, k = +$('nw').value, start = from ? await weights(from) : null; $('go').textContent = '停止并保存';
  stats = { games: 0, len: 0, sims: 0, black: 0, steps: 0, t0: performance.now(), hist: [] };
  $('tb').innerHTML = Array.from({ length: k }, (_, i) => `<div><div id="t${i}">${board(play([]), { labels: false })}</div></div>`).join('');
  const learner = worker(d => { cur = d.weights; if (!stats.steps && !d.steps) for (const w of players) w.postMessage({ type: 'selfplay', weights: cur }); stats.steps = d.steps; if (d.loss) stats.loss = d.loss; if (d.steps) $('use').disabled = false; });
  const players = Array.from({ length: k }, (_, i) => { const w = worker(d => {
    if (d.type === 'move') return void ($(`t${i}`).innerHTML = board(play(d.moves), { labels: false }));
    if (d.type !== 'game') return; stats.games++; stats.len += d.moves.length; stats.sims += d.sims; stats.black += d.black > 0; stats.last = d.score;
    learner.postMessage({ type: 'data', data: d.data }); w.postMessage({ type: 'selfplay', weights: cur }); }); return w; });
  team = [learner, ...players]; learner.postMessage({ type: 'learn', weights: start });
  const tick = () => { const s = stats, sec = (performance.now() - s.t0) / 1000; $('ts').textContent = `已经训练 ${sec / 60 | 0} 分 ${Math.round(sec % 60)} 秒`;
    $('tl').textContent = `自我对弈 = ${s.games} 局\n学习步数 = ${s.steps}\n每秒模拟 = ${Math.round(s.sims / sec)} 次\n平均手数 = ${s.games ? (s.len / s.games).toFixed(0) : '-'}\n黑棋胜率 = ${s.games ? Math.round(100 * s.black / s.games) + '%' : '-'}\n` + (s.loss ? `着法损失 = ${s.loss.policy.toFixed(3)}\n胜负损失 = ${s.loss.value.toFixed(3)}\n地盘损失 = ${s.loss.owner.toFixed(3)}` : '攒够 300 个局面后开始学习'); };
  tick(); clock = setInterval(tick, 500);
};
$('use').onclick = () => { if (cur) mine = cur.slice(); options(); $('who').value = 'mine'; reset(); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };

function options() { const v = $('who').value, all = [...marks].reverse().map(m => `<option value="${m}">${mark(m)}</option>`).join(''), my = mine ? '<option value="mine">你训练的那个</option>' : '', f = $('from').value;
  $('who').innerHTML = my + all; $('who').value = v || marks.at(-1); $('from').innerHTML = '<option value="">从零开始</option>' + my + all.replace(/<option value="000">.*?<\/option>/, ''); $('from').value = f; }

// ———— 启动 ————
const meta = await (await fetch(new URL('../weights/index.json', import.meta.url))).json(); marks = meta.marks; log = meta.log;
options();
const c = $('gc'); c.className = 'ctl'; c.innerHTML = `<button aria-label="上一个存档">‹</button><input type="range" id="gr" min="0" max="${marks.length - 1}" value="${marks.length - 1}" aria-label="训练时间"><button aria-label="下一个存档">›</button>`;
const gr = $('gr'), [p0, p1] = c.querySelectorAll('button'); gr.oninput = () => grow(+gr.value); p0.onclick = () => { gr.value--; grow(+gr.value); }; p1.onclick = () => { gr.value++; grow(+gr.value); };
new ResizeObserver(lossChart).observe($('loss')); grow(marks.length - 1); reset();
