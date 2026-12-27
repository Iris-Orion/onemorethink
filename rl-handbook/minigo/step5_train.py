"""第 5 步：完整的最小 AlphaZero。用 PyTorch 小网络替掉第 4 步的“均匀先验 + 随机下完”。
循环：自我对弈（搜索给出 π，终局给出 z）→ 训练网络 (p, v) 去拟合 (π, z) → 用新网络继续搜索。
损失：l = (z − v)² − π·log p
用法：python step5_train.py [种子]
"""
import sys, time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from step1_rules import *
from step2_solve import TABLE, exact
from step4_mcts import Node, search

ITERS, GAMES, SIMS, BATCH, UPDATES = 30, 60, 50, 256, 60
torch.set_num_threads(1)


def encode(s):
    """把状态变成 30 个数，永远站在“轮到的一方”看：我的子、对方的子、劫、上一手停、我是黑、手数。"""
    b, ko, passed, c, t = s
    b = np.array(b)
    x = np.zeros(30, np.float32)
    x[:9], x[9:18] = b == c, b == -c
    if ko >= 0: x[18 + ko] = 1
    x[27], x[28], x[29] = passed, c == 1, t / CAP
    return x


class Net(nn.Module):
    def __init__(self, h=128):
        super().__init__()
        self.body = nn.Sequential(nn.Linear(30, h), nn.ReLU(), nn.Linear(h, h), nn.ReLU())
        self.pi, self.v = nn.Linear(h, A), nn.Linear(h, 1)

    def forward(self, x):
        h = self.body(x)
        return self.pi(h), torch.tanh(self.v(h)).squeeze(-1)


def evaluator(net):
    """给搜索用：输入状态，返回 (先验 P, 价值 v)。非法动作的概率清零后重新归一。"""
    @torch.inference_mode()
    def ev(s):
        logit, v = net(torch.from_numpy(encode(s))[None])
        P = np.zeros(A); L = legal(s)
        q = logit[0].numpy()[L].astype(float); q = np.exp(q - q.max())
        P[L] = q / q.sum()
        return P, float(v)
    return ev


# 棋盘有 8 种旋转和翻转，一局数据可以当 8 局用
_g = np.arange(9).reshape(3, 3)
SYMS = [np.rot90(g, k).ravel() for g in (_g, _g.T) for k in range(4)]


def augment(x, pi, rng):
    m = SYMS[rng.integers(8)]
    return (np.concatenate([x[:9][m], x[9:18][m], x[18:27][m], x[27:]]),
            np.concatenate([pi[:9][m], pi[9:]]))


def selfplay(ev, rng):
    """下一局，返回 [(编码, π, z)] 和棋谱。"""
    s, done, hist, moves = START, False, [], []
    while not done:
        root = search(s, ev, SIMS, noise=rng)
        pi = root.N / root.N.sum()
        a = int(rng.choice(A, p=pi)) if s[4] < 6 else int(pi.argmax())   # 前 6 手按概率下，多探索
        hist.append((encode(s), pi, s[3])); moves.append(NAMES[a])
        s, done = step(s, a)
    black = 1 if area(s[0]) > KOMI else -1
    return [(x, pi, black * c) for x, pi, c in hist], moves, black


def testset(n=1000):
    """标准答案考题：可达、未终局、且“有的着法赢、有的着法输”的局面。"""
    V, Q = exact()
    idx, keys, T = TABLE
    seen, front = [], {0}
    for t in range(12):
        seen += [(t, i) for i in front]
        front = {j for i in front for a, j in enumerate(T[i]) if j >= 0 and not (a == PASS and keys[i][2])}
    seen = sorted(x for x in seen if Q[x].max() == 1 and np.min(Q[x][np.isfinite(Q[x])]) == -1)
    pick = np.random.default_rng(0).choice(len(seen), n, replace=False)
    return [(keys[i] + (t,), Q[t, i]) for t, i in (seen[k] for k in pick)]


def score(ev, tests, sims=0):
    """考题正确率：选出的着法确实是赢棋着法的比例。sims=0 表示只看网络，不搜索。"""
    ok = 0
    for s, q in tests:
        p = search(s, ev, sims).N if sims else ev(s)[0]
        ok += q[int(np.argmax(p))] == 1
    return ok / len(tests)


def main(seed):
    torch.manual_seed(seed); rng = np.random.default_rng(seed)
    net = Net(); opt = torch.optim.Adam(net.parameters(), lr=2e-3, weight_decay=1e-4)
    tests = testset(); chance = np.mean([np.mean(q[np.isfinite(q)] == 1) for _, q in tests])
    buf, frames, t0 = [], [], time.time()
    for it in range(ITERS + 1):
        net.eval(); ev = evaluator(net); clock = time.time() - t0
        P, v = ev(START); root = search(START, ev, SIMS)
        f = dict(it=it, p=P.round(3).tolist(), v=round(v, 3), pi=(root.N / root.N.sum()).round(3).tolist(),
                 acc=score(ev, tests), acc_s=score(ev, tests[:300], SIMS), sec=round(clock, 1))
        t0 = time.time() - clock                                  # 考试时间不算进训练耗时
        if it < ITERS:
            games = [selfplay(ev, rng) for _ in range(GAMES)]
            buf = (buf + [d for g in games for d in g[0]])[-8000:]
            net.train(); lv = lp = 0
            for _ in range(UPDATES):
                b = [buf[i] for i in rng.integers(len(buf), size=BATCH)]
                ag = [augment(x, pi, rng) for x, pi, _ in b]
                x = torch.tensor(np.array([a[0] for a in ag]))
                pi = torch.tensor(np.array([a[1] for a in ag]), dtype=torch.float32)
                z = torch.tensor([float(d[2]) for d in b])
                logit, val = net(x)
                loss_v = F.mse_loss(val, z)                       # (z − v)²
                loss_p = -(pi * F.log_softmax(logit, 1)).sum(1).mean()   # −π·log p
                opt.zero_grad(); (loss_v + loss_p).backward(); opt.step()
                lv += loss_v.item() / UPDATES; lp += loss_p.item() / UPDATES
            f.update(loss_v=round(lv, 3), loss_p=round(lp, 3), game=games[0][1], z=games[0][2],
                     black=np.mean([g[2] == 1 for g in games]).round(3).item())
        frames.append(f)
        print(f"取出 第{it:2d}轮 {f['sec']:5.0f}s v(空盘)={v:+.2f} 网络天元p={P[4]:.2f} 搜索天元π={f['pi'][4]:.2f} "
              f"考题：网络{f['acc']:.0%} 加搜索{f['acc_s']:.0%} 损失 v={f.get('loss_v')} p={f.get('loss_p')}", flush=True)
    save(f"step5_seed{seed}", dict(seed=seed, chance=float(chance), frames=frames,
         cfg=dict(iters=ITERS, games=GAMES, sims=SIMS, params=sum(p.numel() for p in net.parameters()))))
    torch.save(net.state_dict(), f"trace/net_seed{seed}.pt")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 0)
