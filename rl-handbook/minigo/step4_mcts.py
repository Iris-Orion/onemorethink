"""第 4 步：树搜索。不再平均地试，而是把次数花在更有希望的着法上。
每个节点存 N（次数）、W（累计价值）、P（先验）；Q = W / N。
选择：argmax Q + U，U = c · P · sqrt(ΣN) / (1 + N)
"""
import math
import numpy as np
from step1_rules import *

C = 1.5


class Node:
    def __init__(self, s, P):
        self.s, self.P = s, P                  # P：各动作先验，非法动作为 0
        self.acts = np.flatnonzero(P)
        self.N, self.W = np.zeros(A), np.zeros(A)
        self.kids = {}

    def QU(self):
        Q = self.W / np.maximum(self.N, 1)
        U = C * self.P * math.sqrt(self.N.sum() + 1) / (1 + self.N)   # +1：第一次也能用先验
        return Q, U


def uniform_rollout(rng):
    """这一步的“评估器”：先验均匀，价值靠随机下一局。第 5 步会换成神经网络。"""
    from step3_rollout import rollout
    def ev(s):
        P = np.zeros(A); L = legal(s); P[L] = 1 / len(L)
        return P, rollout(s, rng)
    return ev


def simulate(root, ev):
    """一次模拟 = 选择 → 展开并评估 → 回传。返回 (路径, 叶子价值)。"""
    node, path, done = root, [], False
    while True:                                                 # 1 选择
        Q, U = node.QU()
        a = int(node.acts[np.argmax((Q + U)[node.acts])])
        path.append((node, a))
        if a not in node.kids:
            s, done = step(node.s, a)
            if done:
                node.kids[a] = v = reward(s)                    # 终局：真实输赢
            else:
                P, v = ev(s)                                    # 2 展开并评估
                node.kids[a] = Node(s, P)
            break
        if not isinstance(node.kids[a], Node):
            v = node.kids[a]; break
        node = node.kids[a]
    leaf = v
    for node, a in reversed(path):                              # 3 回传，每上一层换一次边
        v = -v
        node.N[a] += 1; node.W[a] += v
    return path, leaf


def search(s, ev, sims, noise=None):
    P, _ = ev(s)
    root = Node(s, P)
    if noise is not None:                                       # 自我对弈时加探索噪声
        d = noise.dirichlet(np.full(len(root.acts), 1.0))
        root.P = root.P.copy(); root.P[root.acts] = .75 * root.P[root.acts] + .25 * d
    for _ in range(sims):
        simulate(root, ev)
    return root


def tie(x):
    return [round(float(v), 3) for v in x]


if __name__ == "__main__":
    rng = np.random.default_rng(1)
    ev = uniform_rollout(rng)
    root, frames = Node(START, ev(START)[0]), []
    marks = set(range(1, 61)) | {80, 100, 150, 200, 300, 400, 600, 800, 1200, 1600}
    for k in range(1, 1601):
        Q, U = root.QU()
        path, v = simulate(root, ev)
        if k in marks:
            frames.append(dict(k=k, path=[NAMES[a] for _, a in path], v=v,
                               Q0=tie(Q), U0=tie(U), N=root.N.astype(int).tolist(), W=root.W.astype(int).tolist()))
        if k <= 5 or k in (60, 200, 1600):
            print(f"取出 模拟{k:4d} 路径={'→'.join(frames[-1]['path'])} 叶子价值={v:+d}  N={frames[-1]['N']}")
    hit = {n: float(np.mean([search(START, uniform_rollout(np.random.default_rng(i)), n).N.argmax() == 4 for i in range(20)]))
           for n in (50, 200, 800)}
    print("取出 20 个种子里最终选中天元的比例", hit)
    save("step4", dict(frames=frames, hit=hit))
