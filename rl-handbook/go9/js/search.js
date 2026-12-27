// 蒙特卡洛树搜索：选择 → 展开并评估 → 回传，每上一层变一次号。
import { KOMI, encode, randomGame } from './rules.js';

export const C_PUCT = 1.25, FPU = 0.2;

class Node {                                   // moves[i] 是第 i 个合法着法，下面几个数组一一对应
  constructor(moves, P, v) {
    const k = moves.length;
    this.moves = moves; this.P = P; this.v = v;            // P 先验，v 第一次评估的价值
    this.N = new Float32Array(k); this.W = new Float32Array(k); this.kids = new Array(k);
    this.end = 0;                                          // 终局时为 ±1（站在轮到方看）
  }
  // PUCT：argmax Q + U。没试过的着法，Q 用“父节点平均值减一点”来猜
  pick(root) {
    const { N, W, P, v } = this; let n = 0, w = v, seen = 0;
    for (let i = 0; i < N.length; i++) { n += N[i]; w += W[i]; if (N[i]) seen += P[i]; }
    const guess = w / (1 + n) - (root ? 0 : FPU * Math.sqrt(seen)), k = C_PUCT * Math.sqrt(n + 1);
    let best = -1e9, arg = 0;
    for (let i = 0; i < N.length; i++) {
      const s = (N[i] ? W[i] / N[i] : guess) + k * P[i] / (1 + N[i]);
      if (s > best) { best = s; arg = i; }
    }
    return arg;
  }
  get visits() { return this.N.reduce((a, b) => a + b, 0); }
  get q() { return (this.v + this.W.reduce((a, b) => a + b, 0)) / (1 + this.visits); }  // 轮到方的胜负期望
}

export class Search {
  constructor(evaluate, komi = KOMI) { this.evaluate = evaluate; this.komi = komi; this.root = null; }

  expand(g) {
    const T = g.chains(), moves = g.legal(T), { P, v } = this.evaluate(g, moves, T);
    return new Node(moves, P, v);
  }

  // 从局面 g 开始补足到 sims 次模拟。noise=true 时在根上混入探索噪声（只在自我对弈用）
  run(g, sims, noise = false, onSim = null) {
    if (!this.root) this.root = this.expand(g);
    const root = this.root, P0 = root.P;
    if (noise) { const d = dirichlet(P0.length, 10.83 / P0.length); root.P = P0.map((p, i) => .75 * p + .25 * d[i]); }
    for (let k = root.visits; k < sims; k++) { const path = this.simulate(g, root); onSim && onSim(root, path); }
    root.P = P0;
    return root;
  }

  simulate(g0, root) {
    const g = g0.copy(), path = []; let node = root, v;
    for (;;) {
      if (node.end) { v = node.end; break; }
      const i = node.pick(node === root); path.push([node, i]);       // 1 选择
      g.play(node.moves[i]);
      if (node.kids[i]) { node = node.kids[i]; continue; }
      if (g.over()) { const z = new Node([], [], 0); v = z.end = g.winner(this.komi) * g.turn; node.kids[i] = z; }
      else { const c = node.kids[i] = this.expand(g); v = c.v; }        // 2 展开并评估
      break;
    }
    for (let d = path.length - 1; d >= 0; d--) { v = -v; const [q, i] = path[d]; q.N[i]++; q.W[i] += v; }  // 3 回传
    return path;
  }

  // 真的下了 a 之后，把那棵子树留着接着用
  advance(a) { const r = this.root, i = r ? r.moves.indexOf(a) : -1; this.root = i >= 0 && r.kids[i] && !r.kids[i].end ? r.kids[i] : null; }
}

// 评估器一：神经网络
export function netEvaluator(net) {
  const x = new Uint8Array(net.A * 11);
  return (g, moves, T) => {
    encode(g, moves, T, x); net.forward(x);
    let m = -1e9, s = 0; for (const a of moves) m = Math.max(m, net.pi[a]);
    const P = new Float32Array(moves.length);
    for (let i = 0; i < moves.length; i++) s += P[i] = Math.exp(net.pi[moves[i]] - m);
    for (let i = 0; i < moves.length; i++) P[i] /= s;
    return { P, v: net.v[0] };
  };
}
// 评估器二：不用网络。先验均匀，价值 = 随机下完一局。这就是“纯树搜索”
export function rolloutEvaluator(komi = KOMI, rnd = Math.random) {
  return (g, moves) => ({ P: new Float32Array(moves.length).fill(1 / moves.length), v: randomGame(g.copy(), komi, rnd) * g.turn });
}

function gamma(a) {                            // Dirichlet 噪声由 Gamma 随机数归一得到
  if (a < 1) return gamma(a + 1) * Math.random() ** (1 / a);
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283185307 * Math.random()), v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(1 - Math.random()) < .5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}
function dirichlet(k, a) { const g = Array.from({ length: k }, () => gamma(a)), s = g.reduce((x, y) => x + y, 1e-20); return g.map(x => x / s); }
export function argmax(a) { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; }
export function sample(w) { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((r -= w[i]) <= 0) return i; return w.length - 1; }
