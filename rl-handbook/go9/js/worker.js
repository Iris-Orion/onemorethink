// 网页的后台线程。算法都在别的文件里，这里只负责收发消息，让页面不卡。
import { Game } from './rules.js'; import { Net, Adam } from './net.js';
import { Search, netEvaluator } from './search.js'; import { selfplay, Learner } from './learn.js';

let net, search, line = [], learner, opt, job = 0, on = false;
const show = r => ({ moves: r.moves, N: [...r.N], Q: [...r.W].map((w, i) => r.N[i] ? w / r.N[i] : null), P: [...r.P], q: r.q, visits: r.visits });

const act = {
  load({ weights }) { net ||= new Net(9, 32, 4); net.theta.set(weights); search = new Search(netEvaluator(net)); line = []; },
  // 想一步棋，边想边汇报
  think({ moves, sims, id }) {
    job = id; const g = new Game(9); moves.forEach(a => g.play(a));
    if (moves.length >= line.length && line.every((a, i) => a === moves[i])) for (const a of moves.slice(line.length)) search.advance(a); else search.root = null;
    line = moves;
    let k = search.root ? search.root.visits : 0;
    (function go() {
      if (job !== id) return;
      const t = performance.now();
      do { k = Math.min(sims, k + 8); search.run(g, k); } while (k < sims && performance.now() - t < 60);
      postMessage({ type: 'think', id, done: k >= sims, ...show(search.root), pv: pv(search.root) });
      if (k < sims) setTimeout(go);
    })();
  },
  // 不搜索，只看网络的第一反应
  look({ moves, id }) {
    const g = new Game(9); moves.forEach(a => g.play(a)); const L = g.legal(), { P, v } = netEvaluator(net)(g, L);
    postMessage({ type: 'look', id, moves: L, P: [...P], v, own: [...net.own].map(o => o * g.turn), turn: g.turn });
  },
  stop() { job = -1; on = false; },
  // 自我对弈一局，每手汇报棋谱
  selfplay({ weights }) {
    net ||= new Net(9, 32, 4); net.theta.set(weights);
    const r = selfplay(net, { onMove: (m, v) => postMessage({ type: 'move', moves: [...m], v }) });
    postMessage({ type: 'game', ...r });
  },
  learn({ weights }) {
    net = new Net(9, 32, 4, 64, true); if (weights) net.theta.set(weights); opt = new Adam(net, weights ? 5e-4 : 2e-3); learner = new Learner(net, opt); on = true;
    postMessage({ type: 'weights', weights: opt.avg.slice(), steps: 0 });
    (function go() {
      if (!on) return; let loss = null;
      if (learner.total > 300 && opt.t * 64 < learner.total * 6) { loss = learner.step(); if (opt.t % 5 === 0) postMessage({ type: 'weights', weights: opt.avg.slice(), steps: opt.t, loss }); }
      setTimeout(go, loss ? 0 : 50);
    })();
  },
  data({ data }) { learner?.add(data); },
};
function pv(r) { const out = []; while (r && r.moves.length && out.length < 6) { let b = 0; r.N.forEach((n, i) => { if (n > r.N[b]) b = i; }); if (!r.N[b]) break; out.push(r.moves[b]); r = r.kids[b]; } return out; }
onmessage = e => act[e.data.type](e.data);
