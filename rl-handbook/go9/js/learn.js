// AlphaZero 的训练循环：自我对弈产生 (局面, π, z)，网络去拟合它们，再用新网络继续对弈。
import { Game, encode, PLANES, KOMI } from './rules.js';
import { Search, netEvaluator, argmax, sample } from './search.js';

// 自己和自己下一局。为了省算力，只有四分之一的手认真想（full 次）并用来训练，其余快速下（fast 次）
export function selfplay(net, { full = 100, fast = 20, komi = KOMI, explore = 10, onMove = null } = {}) {
  const g = new Game(net.n), s = new Search(netEvaluator(net), komi), data = [], moves = []; let sims = 0;
  while (!g.over()) {
    const deep = Math.random() < .25, before = s.root ? s.root.visits : 0;
    const root = s.run(g, deep ? full : fast, deep); sims += Math.max(0, (deep ? full : fast) - before);
    if (deep) {
      const pi = new Float32Array(g.A + 1), n = root.visits;
      root.moves.forEach((a, i) => pi[a] = root.N[i] / n);             // π = 访问次数的比例
      data.push({ x: encode(g, root.moves), pi, c: g.turn });
    }
    const a = root.moves[g.t < explore ? sample(root.N) : argmax(root.N)];  // 开局按比例随机，保证棋谱多样
    moves.push(a); g.play(a); s.advance(a); onMove && onMove(moves, root.q * -g.turn);
  }
  const own = g.owner(), black = g.winner(komi);
  for (const d of data) { d.z = black * d.c; d.own = own.map(o => o * d.c); }  // 终局才知道 z 和每点归谁
  return { data, moves, black, score: g.score(), sims };
}

// 棋盘有 8 种旋转和翻转，训练时随机挑一种，一局当 8 局用
const syms = {};
function symmetries(n) {
  return syms[n] ||= Array.from({ length: 8 }, (_, k) => Array.from({ length: n * n }, (_, p) => {
    let r = p / n | 0, c = p % n; if (k & 1) r = n - 1 - r; if (k & 2) c = n - 1 - c; return k & 4 ? c * n + r : r * n + c;
  }));
}

export class Learner {
  constructor(net, opt) { this.net = net; this.opt = opt; this.buf = []; this.total = 0; }
  // 只保留较新的数据：旧棋谱来自更弱的网络
  add(data) {
    this.buf.push(...data); this.total += data.length;
    const keep = Math.min(60000, 4000 + this.total * .5); if (this.buf.length > keep * 1.05) this.buf.splice(0, this.buf.length - keep | 0);
  }
  step() {
    const { net, buf } = this, { B, A, n } = net, x = new Uint8Array(B * A * PLANES), pi = new Float32Array(B * (A + 1)), z = new Float32Array(B), own = new Float32Array(B * A);
    for (let j = 0; j < B; j++) {
      const d = buf[Math.random() * buf.length | 0], m = symmetries(n)[Math.random() * 8 | 0];
      for (let p = 0; p < A; p++) {
        const q = m[p]; for (let k = 0; k < PLANES; k++) x[(j * A + p) * PLANES + k] = d.x[q * PLANES + k];
        pi[j * (A + 1) + p] = d.pi[q]; own[j * A + p] = d.own[q];
      }
      pi[j * (A + 1) + A] = d.pi[A]; z[j] = d.z;
    }
    const loss = net.backward(x, pi, z, own); this.opt.step(); return loss;
  }
}
