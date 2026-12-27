"""第 3 步：假装不会解方程，只会“试”。两边都乱下，用平均结果估计每个首手的价值。
增量平均：Q ← Q + (z − Q) / N
"""
import numpy as np
from step1_rules import *


def rollout(s, rng):
    """从 s 起随机下到终局，返回站在 s 轮到方看的输赢。"""
    me, done = s[3], False
    while not done:
        a = legal(s)
        s, done = step(s, a[rng.integers(len(a))])
    return reward(s) * s[3] * me


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    N_, Q = np.zeros(A, int), np.zeros(A)
    marks, frames = {1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000, 2000}, []
    for n in range(1, 2001):
        for a in range(A):
            s, _ = step(START, a)
            z = -rollout(s, rng)               # s 轮到白，翻成黑方视角
            N_[a] += 1
            Q[a] += (z - Q[a]) / N_[a]
        if n in marks:
            frames.append(dict(n=n, Q=Q.round(3).tolist()))
            print(f"取出 每个首手试 {n:4d} 局  Q =", dict(zip(NAMES, Q.round(2).tolist())))
    save("step3", dict(frames=frames))
