// 围棋规则：提子、禁自杀、全局同形禁止、连续两停终局、数子计分。
export const KOMI = 7.5;                       // 中国规则 9 路常用贴目
export const LETTERS = 'ABCDEFGHJKLMNOPQRST';  // 围棋坐标习惯跳过 I
export const moveName = (a, n) => a === n * n ? '停' : LETTERS[a % n] + (n - (a / n | 0));

const tables = {};
function table(n) {                            // 每个点的邻点；给盘面算指纹用的随机数
  if (tables[n]) return tables[n];
  const nb = [], z1 = new Int32Array(3 * n * n), z2 = new Int32Array(3 * n * n);
  for (let p = 0; p < n * n; p++) {
    const r = p / n | 0, c = p % n;
    nb.push([r > 0 && p - n, r < n - 1 && p + n, c > 0 && p - 1, c < n - 1 && p + 1].filter(q => q !== false));
  }
  let s = 12345; const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s; };
  for (let i = 0; i < 3 * n * n; i++) { z1[i] = rnd(); z2[i] = rnd(); }
  return tables[n] = { nb, z1, z2, cid: new Int32Array(n * n), libs: new Int32Array(n * n), h1: new Int32Array(n * n), h2: new Int32Array(n * n), mark: new Int32Array(n * n), todo: new Int32Array(n * n) };
}

export class Game {
  constructor(n = 9) {
    this.n = n; this.A = n * n;
    this.b = new Int8Array(this.A);            // 1 黑，-1 白，0 空
    this.turn = 1; this.passes = 0; this.t = 0; this.last = -1; this.last2 = -1;
    this.H1 = new Int32Array(2 * this.A + 2); this.H2 = new Int32Array(2 * this.A + 2); // 出现过的盘面指纹
  }
  copy() {
    const g = Object.create(Game.prototype);
    g.n = this.n; g.A = this.A; g.b = this.b.slice(); g.turn = this.turn; g.passes = this.passes;
    g.t = this.t; g.last = this.last; g.last2 = this.last2; g.H1 = this.H1.slice(); g.H2 = this.H2.slice();
    return g;
  }
  // 给每块棋编号，算它有几口气
  chains() {
    const T = table(this.n), { nb, z1, z2, cid, libs, h1, h2, mark, todo } = T, b = this.b, A = this.A;
    cid.fill(-1); mark.fill(-1);
    for (let s = 0; s < A; s++) {
      if (!b[s] || cid[s] >= 0) continue;
      libs[s] = h1[s] = h2[s] = 0; cid[s] = s; todo[0] = s;
      for (let k = 1; k;) {
        const p = todo[--k], z = (b[p] + 1) * A + p;
        h1[s] ^= z1[z]; h2[s] ^= z2[z];
        for (const q of nb[p]) {
          if (!b[q]) { if (mark[q] !== s) { mark[q] = s; libs[s]++; } }
          else if (b[q] === b[p] && cid[q] < 0) { cid[q] = s; todo[k++] = q; }
        }
      }
    }
    return T;
  }
  // 所有合法着法；最后总有“停一手”（编号 n*n）
  legal(T = this.chains()) {
    const { nb, z1, z2, cid, libs, h1, h2 } = T, { b, A, turn: c, t, H1, H2 } = this, out = [];
    for (let p = 0; p < A; p++) {
      if (b[p]) continue;
      let alive = false, x1 = H1[t] ^ z1[(c + 1) * A + p], x2 = H2[t] ^ z2[(c + 1) * A + p]; const eaten = [];
      for (const q of nb[p]) {
        if (!b[q]) alive = true;                                   // 旁边有空，自己有气
        else if (b[q] === c) { if (libs[cid[q]] > 1) alive = true; } // 连上后还有别的气
        else if (libs[cid[q]] === 1) {                             // 能提掉对方
          alive = true;
          if (!eaten.includes(cid[q])) { eaten.push(cid[q]); x1 ^= h1[cid[q]]; x2 ^= h2[cid[q]]; }
        }
      }
      if (!alive) continue;
      let again = false;                                           // 全局同形：下完后的盘面出现过吗
      for (let i = t; i >= 0; i--) if (H1[i] === x1 && H2[i] === x2) { again = true; break; }
      if (!again) out.push(p);
    }
    out.push(A);
    return out;
  }
  play(a) {
    const { b, A, turn: c, t } = this; let x1 = this.H1[t], x2 = this.H2[t];
    if (a < A) {
      b[a] = c;
      const { nb, z1, z2, cid, libs, h1, h2 } = this.chains(), z = (c + 1) * A + a;
      x1 ^= z1[z]; x2 ^= z2[z];
      for (const q of nb[a]) if (b[q] === -c && libs[cid[q]] === 0) {
        const g = cid[q]; x1 ^= h1[g]; x2 ^= h2[g];
        for (let p = 0; p < A; p++) if (cid[p] === g) b[p] = 0;
      }
      this.passes = 0;
    } else this.passes++;
    this.t = t + 1; this.H1[t + 1] = x1; this.H2[t + 1] = x2;
    this.turn = -c; this.last2 = this.last; this.last = a;
    return this;
  }
  // 连停两手终局。另有 2·n·n 手的安全上限，AlphaGo Zero 自我对弈也有同样的上限
  over() { return this.passes >= 2 || this.t >= 2 * this.A; }
  // 每个点归谁：1 黑，-1 白，0 公共
  owner() {
    const { nb } = table(this.n), o = this.b.slice(), seen = new Uint8Array(this.A);
    for (let s = 0; s < this.A; s++) {
      if (this.b[s] || seen[s]) continue;
      const reg = [s]; let black = false, white = false; seen[s] = 1;
      for (let i = 0; i < reg.length; i++) for (const q of nb[reg[i]]) {
        if (this.b[q] > 0) black = true; else if (this.b[q] < 0) white = true;
        else if (!seen[q]) { seen[q] = 1; reg.push(q); }
      }
      if (black !== white) for (const p of reg) o[p] = black ? 1 : -1;
    }
    return o;
  }
  score() { return this.owner().reduce((s, v) => s + v, 0); }      // 黑子空 − 白子空
  winner(komi = KOMI) { return this.score() > komi ? 1 : -1; }
}

// 局面 → 11 张 n×n 的图，永远站在“轮到的一方”看。只用规则能直接算出的信息。
export const PLANES = 11;
export function encode(g, legal, T = g.chains(), x = new Uint8Array(g.A * PLANES)) {
  const { b, A, turn: c } = g, { cid, libs } = T; x.fill(0);
  for (let p = 0; p < A; p++) {
    const o = p * PLANES;
    if (b[p]) {
      const k = b[p] === c ? 0 : 1, l = libs[cid[p]];
      x[o + k] = 1;                            // 0 我的子，1 对方的子
      if (l <= 2) x[o + 2 * k + 1 + l] = 1;    // 2、3 我方剩 1、2 口气的块；4、5 对方的
    }
    x[o + 9] = c === 1 ? 1 : 0;                // 我是黑棋
    x[o + 10] = g.passes > 0 ? 1 : 0;          // 对方刚停了一手
  }
  if (g.last >= 0 && g.last < A) x[g.last * PLANES + 6] = 1;     // 上一手
  if (g.last2 >= 0 && g.last2 < A) x[g.last2 * PLANES + 7] = 1;  // 上上手
  for (const a of legal) if (a < A) x[a * PLANES + 8] = 1;       // 能下的点
  return x;
}

// 随机下到终局，不填自己的眼（否则永远下不完）
export function randomGame(g, komi = KOMI, rnd = Math.random) {
  const { nb } = table(g.n);
  while (!g.over()) {
    const c = g.turn, L = g.legal().filter(a => a < g.A && !nb[a].every(q => g.b[q] === c));
    g.play(L.length ? L[rnd() * L.length | 0] : g.A);
  }
  return g.winner(komi);
}
