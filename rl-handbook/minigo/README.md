# 3×3 围棋上的 AlphaZero

强化学习讲义的最小样例。每一步是一个 git 提交，先看推导，再看真实运行的中间数值。

双击 `index.html` 就能看，不用安装任何东西。算法全在 Python 里，网页只负责显示。

| 步骤 | 文件 | 内容 |
|---|---|---|
| 1 | `step1_rules.py` | 规则写成环境 |
| 2 | `step2_solve.py` | 解方程得到标准答案 |
| 3 | `step3_rollout.py` | 随机试并取平均 |
| 4 | `step4_mcts.py` | 树搜索 |
| 5 | `step5_train.py` | PyTorch 自我对弈训练 |

## 自己跑

```bash
pip install -r requirements.txt
python step5_train.py    # 重新算，数值写进 trace/，刷新网页就能看到
```

`python step5_train.py 1` 换随机种子。在 2.1 GHz 的单线程 CPU 上，一次训练实测 88 到 118 秒，另外还有考试的时间。

## 切换步骤

```bash
git checkout ":/minigo step1"
git diff ":/minigo step1" ":/minigo step2"
```

规则做了简化：最多 24 手、简单劫、贴目 3.5。标准答案只对这套规则成立。
