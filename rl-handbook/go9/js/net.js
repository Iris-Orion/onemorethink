// 神经网络 f(局面) = (p, v, 归属)，前向、反向传播和优化器都写在这里，没有用任何库。
// 结构：一层 3×3 卷积 → 若干残差块 → 三个输出。
// 每一层都是 Y = X·W + b。反向时用链式法则：dW = Xᵀ·dY，dX = dY·Wᵀ。
import { kernel } from './kernel.js';
import { PLANES } from './rules.js';

const HID = 32;
export class Net {
  // C 每层几个滤镜；K 几个残差块；B 一次算几个局面；train 是否要反向传播
  constructor(n = 9, C = 32, K = 4, B = 1, train = false) {
    Object.assign(this, { n, C, K, B, A: n * n });
    const A = n * n, P = A * B, L = 1 + 2 * K;             // L = 卷积层数
    this.shapes = [];                                      // 参数表：名字、行、列、在 theta 里的起点
    let at = 0; const par = (name, r, c) => { this.shapes.push({ name, r, c, at }); return (at += r * c, at - r * c); };
    this.conv = [];
    for (let l = 0; l < L; l++) { const c = l ? C : PLANES; this.conv.push({ c, w: par('conv' + l, 9 * c, C), b: par('bias' + l, 1, C) }); }
    this.wp = par('policy', 1, C + 1); this.wo = par('owner', 1, C + 1);            // 每点的着法分数、归属
    this.w1 = par('fc1', 2 * C + 1, HID); this.w2 = par('fc2', HID + 1, 2);         // 全局：v 和“停一手”的分数
    this.size = at;
    // 在一整块内存里分配所有数组（单位：float）
    let top = 16; const mem = k => (top += k + 3 & ~3, top - (k + 3 & ~3));
    const T = mem(at), G = train ? mem(at) : 0, zero = mem(C), junk = mem(C);
    const X = this.conv.map(q => train || !this.X0 ? (this.X0 = mem(P * 9 * C)) : this.X0);
    const H = []; for (let l = 0; l <= L; l++) H.push(mem(P * C));                   // H[l] 第 l 层的输入（已过 ReLU）
    const Y = mem(P * C), S = mem(P * C), idx = mem(P * 9 * L), D = train && mem(P * C), DX = train && mem(P * 9 * C), DS = train && mem(P * C), XT = train && mem(P * 9 * C), WT = train && mem(9 * C * C), J = train && mem(P * 9);
    this.k = kernel(top * 4); const { f, u } = this.k;
    Object.assign(this, { X, H, Y, S, D, DX, DS, XT, WT, idx, J, G, T });
    this.theta = f.subarray(T, T + at); if (train) this.grad = f.subarray(G, G + at);
    // 每个点周围 9 个点的地址；出界的指向一段 0
    for (let l = 0; l < L; l++) for (let p = 0, i = 0; p < P; p++) {
      const r = (p % A) / n | 0, c = p % n;
      for (let dr = -1; dr < 2; dr++) for (let dc = -1; dc < 2; dc++, i++) {
        const ok = r + dr >= 0 && r + dr < n && c + dc >= 0 && c + dc < n, q = p + dr * n + dc;
        u[idx + l * P * 9 + i] = 4 * (ok ? H[l] + q * this.conv[l].c : zero);
        if (train && !l) u[J + i] = 4 * (ok ? DS + q * C : junk);
      }
    }
    this.pi = new Float32Array(B * (A + 1)); this.v = new Float32Array(B); this.own = new Float32Array(P);
    this.g = new Float32Array(B * 2 * C); this.gi = new Int32Array(B * C); this.h1 = new Float32Array(B * HID);
    this.init();
  }

  init(seed = 1) {
    let s = seed; const u = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
    const gauss = () => Math.sqrt(-2 * Math.log(u() + 1e-9)) * Math.cos(6.283185 * u());
    this.theta.fill(0);
    this.conv.forEach((q, l) => {                          // 残差块第二层从 0 开始：一开始每个块什么都不做，训练更稳
      if (l && l % 2 === 0) return;
      const sd = Math.sqrt(2 / (9 * q.c)); for (let i = 0; i < 9 * q.c * this.C; i++) this.theta[q.w + i] = sd * gauss();
    });
    for (let i = 0; i < 2 * this.C * HID; i++) this.theta[this.w1 + i] = gauss() * Math.sqrt(1 / this.C);
  }

  // Y = 卷积(H[l])
  _conv(l) {
    const { k, X, Y, T, C, A, B } = this, q = this.conv[l], P = A * B, f = k.f;
    k.gather(4 * (this.idx + l * P * 9), 4 * X[l], P * 9, q.c);
    for (let p = 0, y = Y; p < P; p++) for (let c = 0; c < C; c++) f[y++] = f[T + q.b + c];
    k.gemm(4 * X[l], 4 * (T + q.w), 4 * Y, P, 9 * q.c, C);
  }

  // 前向：x 是 encode() 的输出，可以是 B 个局面拼在一起
  forward(x) {
    const { k, H, Y, S, T, C, K, A, B } = this, f = k.f, m = A * B * C;
    for (let i = 0; i < x.length; i++) f[H[0] + i] = x[i];
    this._conv(0);
    for (let i = 0; i < m; i++) f[S + i] = f[Y + i];       // S 是残差主干
    for (let b = 0; b < K; b++) {                          // S ← S + 卷积(ReLU(卷积(ReLU(S))))
      const l = 1 + 2 * b;
      for (let i = 0; i < m; i++) { const s = f[S + i]; f[H[l] + i] = s > 0 ? s : 0; }
      this._conv(l);
      for (let i = 0; i < m; i++) { const s = f[Y + i]; f[H[l + 1] + i] = s > 0 ? s : 0; }
      this._conv(l + 1);
      for (let i = 0; i < m; i++) f[S + i] += f[Y + i];
    }
    const O = H[2 * K + 1]; for (let i = 0; i < m; i++) { const s = f[S + i]; f[O + i] = s > 0 ? s : 0; }
    // 三个输出
    const wp = T + this.wp, wo = T + this.wo, w1 = T + this.w1, w2 = T + this.w2, { g, gi, h1, pi, v, own } = this;
    for (let j = 0; j < B; j++) {
      for (let c = 0; c < C; c++) { g[j * 2 * C + c] = 0; g[j * 2 * C + C + c] = -1; }
      for (let p = 0; p < A; p++) {
        let a = f[wp + C], o = f[wo + C]; const h = O + (j * A + p) * C;
        for (let c = 0; c < C; c++) {
          const y = f[h + c]; a += y * f[wp + c]; o += y * f[wo + c];
          g[j * 2 * C + c] += y / A;                                                    // 全盘平均
          if (y > g[j * 2 * C + C + c]) { g[j * 2 * C + C + c] = y; gi[j * C + c] = h + c; } // 全盘最大
        }
        pi[j * (A + 1) + p] = a; own[j * A + p] = Math.tanh(o);
      }
      let sv = f[w2 + 2 * HID], sp = f[w2 + 2 * HID + 1];
      for (let i = 0; i < HID; i++) {
        let s = f[w1 + 2 * C * HID + i]; for (let c = 0; c < 2 * C; c++) s += g[j * 2 * C + c] * f[w1 + c * HID + i];
        h1[j * HID + i] = s = s > 0 ? s : 0; sv += s * f[w2 + 2 * i]; sp += s * f[w2 + 2 * i + 1];
      }
      v[j] = Math.tanh(sv); pi[j * (A + 1) + A] = sp;
    }
    return this;
  }

  // 反向：l = (z − v)² − Σ π·log p + λ·(归属 − 预测)²。梯度写进 this.grad，返回三项损失
  backward(x, PI, Z, OWN, lam = 1) {
    this.forward(x);
    const { k, H, X, D, DX, DS, XT, WT, T, G, C, K, A, B } = this, f = k.f, P = A * B, m = P * C, { g, gi, h1, pi, v, own } = this;
    const wp = this.wp, wo = this.wo, w1 = this.w1, w2 = this.w2, dh = new Float32Array(HID), dg = new Float32Array(2 * C);
    f.fill(0, G, G + this.size); f.fill(0, DS, DS + m); const O = H[2 * K + 1]; let Lp = 0, Lv = 0, Lo = 0;
    for (let j = 0; j < B; j++) {
      const q = pi.subarray(j * (A + 1), (j + 1) * (A + 1)); let mx = -1e9, s = 0;
      for (const a of q) mx = Math.max(mx, a); for (const a of q) s += Math.exp(a - mx);
      const dpi = a => { const p = Math.exp(q[a] - mx) / s, t = PI[j * (A + 1) + a]; if (t > 0) Lp -= t * Math.log(p + 1e-12) / B; return (p - t) / B; }; // ∂l/∂分数 = p − π
      Lv += (Z[j] - v[j]) ** 2 / B;
      const dv = 2 * (v[j] - Z[j]) * (1 - v[j] * v[j]) / B, dp = dpi(A);
      dg.fill(0);
      for (let i = 0; i < HID; i++) {
        const h = h1[j * HID + i]; f[G + w2 + 2 * i] += dv * h; f[G + w2 + 2 * i + 1] += dp * h;
        dh[i] = h > 0 ? dv * f[T + w2 + 2 * i] + dp * f[T + w2 + 2 * i + 1] : 0;
        f[G + w1 + 2 * C * HID + i] += dh[i];
        for (let c = 0; c < 2 * C; c++) { f[G + w1 + c * HID + i] += dh[i] * g[j * 2 * C + c]; dg[c] += dh[i] * f[T + w1 + c * HID + i]; }
      }
      f[G + w2 + 2 * HID] += dv; f[G + w2 + 2 * HID + 1] += dp;
      for (let p = 0; p < A; p++) {
        const i = j * A + p, e = own[i] - OWN[i], da = dpi(p), db = lam * 2 * e * (1 - own[i] * own[i]) / P; Lo += e * e / P;
        for (let c = 0; c < C; c++) {
          const y = f[O + i * C + c]; f[G + wp + c] += da * y; f[G + wo + c] += db * y;
          f[DS + i * C + c] += da * f[T + wp + c] + db * f[T + wo + c] + dg[c] / A;
        }
        f[G + wp + C] += da; f[G + wo + C] += db;
      }
      for (let c = 0; c < C; c++) f[DS + gi[j * C + c] - O] += dg[C + c];
    }
    for (let i = 0; i < m; i++) if (f[O + i] <= 0) f[DS + i] = 0;                         // 最后一个 ReLU
    // 每个卷积层：输入是 D = ∂l/∂Y；算出 dW、db；mask 给出时再把 ∂l/∂X 加到 DS
    const back = (l, clear, mask) => {
      const q = this.conv[l];
      k.transpose(4 * X[l], 4 * XT, P, 9 * q.c); k.gemm(4 * XT, 4 * D, 4 * (G + q.w), 9 * q.c, P, C);
      for (let i = 0; i < m; i++) f[G + q.b + i % C] += f[D + i];
      if (!mask) return;
      k.transpose(4 * (T + q.w), 4 * WT, 9 * C, C); f.fill(0, DX, DX + P * 9 * C);
      k.gemm(4 * D, 4 * WT, 4 * DX, P, C, 9 * C);
      if (clear) f.fill(0, DS, DS + m);
      k.scatter(4 * this.J, 4 * DX, P * 9, C);
      for (let i = 0; i < m; i++) if (f[mask + i] <= 0) f[DS + i] = 0;
    };
    const keep = new Float32Array(m);
    for (let b = K - 1; b >= 0; b--) {
      const l = 1 + 2 * b;
      keep.set(f.subarray(DS, DS + m));                                                  // 残差：梯度也原样走捷径
      f.copyWithin(D, DS, DS + m); back(l + 1, true, H[l + 1]);
      f.copyWithin(D, DS, DS + m); back(l, true, H[l]);
      for (let i = 0; i < m; i++) f[DS + i] += keep[i];
    }
    f.copyWithin(D, DS, DS + m); back(0, false, 0);
    return { policy: Lp, value: Lv, owner: Lo };
  }
}

// Adam：每个参数自己调步长；avg 是权重的滑动平均，下棋时用它更稳
export class Adam {
  constructor(net, lr = 1e-3, decay = 1e-4) {
    Object.assign(this, { net, lr, decay, t: 0, m: new Float32Array(net.size), s: new Float32Array(net.size), avg: net.theta.slice() });
  }
  step() {
    const { net: { theta: w, grad: g }, m, s, avg } = this, t = ++this.t; let n2 = 0;
    for (const x of g) n2 += x * x;
    const clip = Math.min(1, 1 / Math.sqrt(n2 + 1e-12)), a = this.lr * Math.sqrt(1 - .999 ** t) / (1 - .9 ** t), e = Math.min(.998, t / (t + 20));
    for (let i = 0; i < w.length; i++) {
      const x = g[i] * clip; m[i] += .1 * (x - m[i]); s[i] += .001 * (x * x - s[i]);
      w[i] -= a * m[i] / (Math.sqrt(s[i]) + 1e-8) + this.lr * this.decay * w[i];
      avg[i] += (1 - e) * (w[i] - avg[i]);
    }
    return Math.sqrt(n2);
  }
}
