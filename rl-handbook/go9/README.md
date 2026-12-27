# 9×9 围棋 AlphaZero，全部用原生 JavaScript

从零开始自学的 9 路围棋。可以和它下棋，看它思考，看它怎么一点点变强，也可以在浏览器里现场训练一个。

- `index.html`：对弈、成长过程、现场训练
- `handout.html` / `handout.pdf`：理论讲义，两种形式内容相同，都由 `handout-src/handout.md` 生成（运行 `handout-src/build.sh`）

整个文件夹是静态文件，路径都是相对的，不用构建，直接放到 GitHub Pages 就能用。在本机看需要起一个小服务器，因为浏览器不允许双击打开的网页使用模块：

```bash
python3 -m http.server 8000     # 然后打开 http://localhost:8000
```

## 代码从哪里读起

| 文件 | 内容 |
|---|---|
| `js/rules.js` | 围棋规则，以及把局面变成网络输入 |
| `js/search.js` | 树搜索：选择、展开、回传 |
| `js/net.js` | 神经网络：前向、反向传播、Adam |
| `js/learn.js` | 自我对弈和学习的循环 |
| `js/kernel.ts` | 唯一不是普通 JS 的部分：矩阵乘法，编译后内嵌在 `kernel.js` |
| `js/page.js`、`js/worker.js` | 只有界面和后台线程，没有算法 |

## 在命令行训练和测棋力

需要 Node.js 22，不用装任何依赖包。

```bash
node node/train.js 60 runs/a                              # 训练 60 分钟，存档在 runs/a
node node/arena.js weights/w060.json mcts 20 200 200      # 和不带网络的树搜索下 20 局，各想 200 次
node node/arena.js weights/w060.json gnugo 10 200 1       # 和 GNU Go 级别 1 下 10 局，要先装 gnugo
```

规则：中国规则数子，黑贴 7.5，禁止全局同形，连续两停终局。死子要真的提掉才算。安全上限 162 手。
