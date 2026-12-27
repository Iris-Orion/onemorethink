"""第 1 步：把 3×3 围棋写成“状态、动作、转移、奖励”。
规则：提子、禁自杀、简单劫、连续两次停一手终局、数子计分；最多 CAP 手，到了也终局。
真实围棋没有手数上限，这里加上限是为了保证每局一定结束，从而能算出精确答案。
"""
import json, os
import numpy as np

N, A, PASS = 3, 10, 9          # 棋盘边长；动作数 = 9 个交叉点 + 停一手
CAP, KOMI = 24, 3.5            # 手数上限；贴目（黑棋要多出 4 子才算赢）
NB = [[q for q in (p - N, p + N, p - 1 if p % N else -1, p + 1 if p % N < N - 1 else -1)
       if 0 <= q < N * N] for p in range(N * N)]
NAMES = [f"{'ABC'[p % N]}{N - p // N}" for p in range(9)] + ["停"]

# 状态 = (棋盘, 劫禁点, 上一手是否停, 轮到谁, 已下手数)。1 是黑，-1 是白。
START = ((0,) * 9, -1, False, 1, 0)


def group(b, p):
    """从 p 出发找整块棋，返回 (棋子集合, 气的集合)。"""
    seen, libs, todo = {p}, set(), [p]
    while todo:
        for q in NB[todo.pop()]:
            if b[q] == 0:
                libs.add(q)
            elif b[q] == b[p] and q not in seen:
                seen.add(q); todo.append(q)
    return seen, libs


_cache = {}
def place(b, p, c):
    """c 方在 p 落子。返回 (新棋盘, 新劫禁点)；自杀则返回 None。"""
    key = (b, p, c)
    if key not in _cache:
        n = list(b); n[p] = c
        dead = set()
        for q in NB[p]:
            if n[q] == -c:
                g, libs = group(n, q)
                if not libs: dead |= g
        for q in dead: n[q] = 0
        g, libs = group(n, p)
        ko = next(iter(dead)) if len(dead) == 1 and len(g) == 1 and len(libs) == 1 else -1
        _cache[key] = (tuple(n), ko) if libs else None
    return _cache[key]


def legal(s):
    b, ko, _, c, _ = s
    return [p for p in range(9) if b[p] == 0 and p != ko and place(b, p, c)] + [PASS]


def step(s, a):
    """转移：返回 (新状态, 是否终局)。围棋里这一步是确定的，没有随机性。"""
    b, ko, passed, c, t = s
    if a == PASS:
        return (b, -1, True, -c, t + 1), passed or t + 1 >= CAP
    n, k = place(b, a, c)
    return (n, k, False, -c, t + 1), t + 1 >= CAP


_area = {}
def area(b):
    """数子：黑方（子 + 只挨着黑的空）减去白方。"""
    if b not in _area:
        total, seen = sum(b), set()
        for p in range(9):
            if b[p] == 0 and p not in seen:
                reg, edge, todo = {p}, set(), [p]
                while todo:
                    for q in NB[todo.pop()]:
                        if b[q]: edge.add(b[q])
                        elif q not in reg: reg.add(q); todo.append(q)
                seen |= reg
                if len(edge) == 1: total += edge.pop() * len(reg)
        _area[b] = total
    return _area[b]


def reward(s):
    """终局奖励，站在“此刻轮到的一方”看：赢 +1，输 −1。"""
    black = 1 if area(s[0]) > KOMI else -1
    return black * s[3]


def save(name, obj):
    """把中间数值存成 trace/名字.json，再把全部 json 合成 data.js，网页双击就能打开。"""
    os.makedirs("trace", exist_ok=True)
    with open(f"trace/{name}.json", "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    every = {}
    for n in sorted(os.listdir("trace")):
        if n.endswith(".json"):
            with open(f"trace/{n}", encoding="utf-8") as f:
                every[n[:-5]] = json.load(f)
    with open("trace/data.js", "w", encoding="utf-8") as f:
        f.write("window.TRACE=" + json.dumps(every, ensure_ascii=False, separators=(",", ":")) + ";\n")


def show(b):
    return "\n".join(" ".join(".XO"[v] for v in b[i:i + 3]) for i in (0, 3, 6))


if __name__ == "__main__":
    rng = np.random.default_rng(3)
    s, done, frames = START, False, [dict(b=START[0], a=None, n=len(legal(START)))]
    while not done:
        a = int(rng.choice(legal(s)))
        who = s[3]
        s, done = step(s, a)
        frames.append(dict(b=s[0], a=NAMES[a], who=who, n=len(legal(s)), area=area(s[0])))
        print(f"取出 第{s[4]}手 {'黑' if who == 1 else '白'}{NAMES[a]}  合法动作={len(legal(s))} 数子差={area(s[0])}")
        print(show(s[0]))
    r = 1 if area(s[0]) > KOMI else -1
    print(f"取出 终局：数子差 {area(s[0])}，贴目 {KOMI}，黑方奖励 z = {r:+d}")
    save("step1", dict(frames=frames, z=r))
