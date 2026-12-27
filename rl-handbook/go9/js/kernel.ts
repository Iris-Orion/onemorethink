// 整个网络唯一的重活：矩阵乘法 C += A·B，A 是 P×K，B 是 K×M（M 是 4 的倍数）。
// 用 SIMD 一次算 4 个数。其余代码全是普通 JavaScript。
export function gemm(A: usize, B: usize, C: usize, P: i32, K: i32, M: i32): void {
  const row: usize = <usize>M << 2;
  for (let p = 0; p < P; p++, A += <usize>K << 2, C += row) {
    let m: usize = 0;
    for (; m + 128 <= row; m += 128) {
      const c = C + m; let b = B + m;
      let c0 = v128.load(c), c1 = v128.load(c, 16), c2 = v128.load(c, 32), c3 = v128.load(c, 48),
          c4 = v128.load(c, 64), c5 = v128.load(c, 80), c6 = v128.load(c, 96), c7 = v128.load(c, 112);
      for (let a = A, e = A + (<usize>K << 2); a < e; a += 4, b += row) {
        const x = v128.load32_splat(a);
        c0 = f32x4.add(f32x4.mul(x, v128.load(b)), c0); c1 = f32x4.add(f32x4.mul(x, v128.load(b, 16)), c1);
        c2 = f32x4.add(f32x4.mul(x, v128.load(b, 32)), c2); c3 = f32x4.add(f32x4.mul(x, v128.load(b, 48)), c3);
        c4 = f32x4.add(f32x4.mul(x, v128.load(b, 64)), c4); c5 = f32x4.add(f32x4.mul(x, v128.load(b, 80)), c5);
        c6 = f32x4.add(f32x4.mul(x, v128.load(b, 96)), c6); c7 = f32x4.add(f32x4.mul(x, v128.load(b, 112)), c7);
      }
      v128.store(c, c0); v128.store(c, c1, 16); v128.store(c, c2, 32); v128.store(c, c3, 48);
      v128.store(c, c4, 64); v128.store(c, c5, 80); v128.store(c, c6, 96); v128.store(c, c7, 112);
    }
    for (; m < row; m += 16) {
      let b = B + m, c0 = v128.load(C + m);
      for (let a = A, e = A + (<usize>K << 2); a < e; a += 4, b += row)
        c0 = f32x4.add(f32x4.mul(v128.load32_splat(a), v128.load(b)), c0);
      v128.store(C + m, c0);
    }
  }
}

// 3×3 卷积的准备：把每个点周围 9 个点的特征排成一行。idx 是每个邻点的内存地址。
export function gather(idx: usize, dst: usize, count: i32, C: i32): void {
  for (let i = 0; i < count; i++, idx += 4)
    for (let s: usize = load<u32>(idx), e = s + (<usize>C << 2); s < e; s += 4, dst += 4) store<f32>(dst, load<f32>(s));
}
// gather 的反向：把梯度加回原来的位置。
export function scatter(idx: usize, src: usize, count: i32, C: i32): void {
  for (let i = 0; i < count; i++, idx += 4)
    for (let d: usize = load<u32>(idx), e = d + (<usize>C << 2); d < e; d += 4, src += 4) store<f32>(d, load<f32>(d) + load<f32>(src));
}
// 转置：R×C 变成 C×R。
export function transpose(A: usize, T: usize, R: i32, C: i32): void {
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++, A += 4) store<f32>(T + ((<usize>c * R + r) << 2), load<f32>(A));
}
