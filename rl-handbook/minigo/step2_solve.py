"""第 2 步：棋盘够小，直接用贝尔曼最优方程从终局往回算，得到标准答案。
v(s) = max_a [ 终局 ? 奖励 : −v(s') ]，负号是因为 s' 轮到对手。
"""
import numpy as np
from step1_rules import *


def build():
    """枚举所有可达的 (棋盘, 劫, 停, 轮到谁)，记下每个动作通向哪里。"""
    idx, todo, trans = {START[:4]: 0}, [START[:4]], []
    for k in todo:                      # todo 边遍历边变长
        row = [-1] * A
        for a in legal(k + (0,)):
            n = step(k + (0,), a)[0][:4]
            if n not in idx: idx[n] = len(todo); todo.append(n)
            row[a] = idx[n]
        trans.append(row)
    return idx, todo, np.array(trans)


def solve(final, cap=CAP):
    """final[i] = 若在状态 i 终局，轮到方的得分。返回 V[t, i] 和 Q[t, i, a]。"""
    idx, keys, T = TABLE
    ok = T >= 0
    passed = np.array([k[2] for k in keys])
    V = np.zeros((cap + 1, len(keys))); V[cap] = final
    Q = np.full((cap, len(keys), A), -np.inf)
    for t in range(cap - 1, -1, -1):
        nxt = np.where(ok, -V[t + 1][T], -np.inf)
        end = np.where(passed, -final[T[:, PASS]], nxt[:, PASS])   # 连续两停，终局
        nxt[:, PASS] = end
        Q[t] = nxt; V[t] = nxt.max(1)
    return V, Q


TABLE = build()
def exact(margin=False, cap=CAP):
    keys = TABLE[1]
    f = [area(k[0]) * k[3] if margin else reward(k + (0,)) for k in keys]
    return solve(np.array(f, float), cap)


if __name__ == "__main__":
    print("取出 不计手数的状态数 =", len(TABLE[1]), " 不同棋盘数 =", len({k[0] for k in TABLE[1]}))
    for cap in (16, 20, 23, 24, 25, 30):
        V, Q = exact(True, cap)
        print(f"取出 上限{cap:2d}手 数子差 v(空盘)={V[0,0]:+.0f}  各首手", dict(zip(NAMES, Q[0, 0].astype(int).tolist())))
    Vm, Qm = exact(True)
    V, Q = exact()
    print("取出 胜负 v(空盘) =", V[0, 0], dict(zip(NAMES, Q[0, 0].astype(int).tolist())))
    save("step2", dict(states=len(TABLE[1]), boards=len({k[0] for k in TABLE[1]}),
                       margin=Qm[0, 0].tolist(), win=Q[0, 0].tolist()))
