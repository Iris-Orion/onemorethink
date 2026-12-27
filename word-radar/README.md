# 词雷达 WordRadar

一个 Chrome 插件：打开英文文章，点一下图标，它会在标题和正文里标出**重要、罕见、你还没见过**的词，给出中文释义和原文例句，并把生词表导入 Anki 或其他学习网站。

## 安装

**[下载词雷达 word-radar.zip](https://github.com/Iris-Orion/onemorethink/raw/main/word-radar/word-radar.zip)**（只含这个插件，约 3.4 MB）

1. 解压 `word-radar.zip`，得到 `word-radar` 文件夹，放到一个不会删掉的位置。
2. 打开 `chrome://extensions`，开启右上角的“开发者模式”。
3. 点“加载已解压的扩展程序”，选择 `word-radar` 文件夹，也就是直接能看到 `manifest.json` 的那一层。
4. 建议把词雷达固定到工具栏。快捷键是 `Alt+Shift+W`。

更新时重新下载，用新文件覆盖原来的文件夹，再到 `chrome://extensions` 点刷新，生词本会保留。

需要 Chrome 116 或更高版本。

## 使用

- 点工具栏图标，正文里的生词会被标出，右侧打开生词列表。第一次使用时先选你的英语水平。
- 鼠标停在标出的词上，可以看释义，点“认识了”或“加入生词本”。点“认识了”的词以后不再出现。
- 黄底是第一次遇到的词，浅黄底加点线是以前见过但还没处理的词，蓝底是生词本里的词。
- 在设置里可以打开“自动标注”，也可以粘贴一批已经认识的词。

## 导出

| 去向 | 做法 |
| --- | --- |
| 完整 TXT（默认） | 点“导出完整 TXT”，每个词都带音标、释义、例句、来源、考试标签和词频，直接打开就能看 |
| Anki（直接同步） | 装好 [AnkiConnect](https://ankiweb.net/shared/info/2055492159)，打开 Anki，点“同步到 Anki”。牌组和卡片模板会自动建立，已有的词会跳过 |
| Anki（文件） | 点“Anki 文件”，在 Anki 里选“文件 > 导入” |
| Quizlet | 点“复制到 Quizlet”，在新建学习集的导入框里粘贴 |
| Vocabulary.com 等支持粘贴单词的网站 | 点“单词列表”，得到每行一个单词的文本 |
| 表格或其他工具 | 点“CSV 表格” |

## 怎样挑词

1. **读正文**：用 [Obsidian Web Clipper](https://github.com/obsidianmd/obsidian-clipper) 的正文提取引擎 Defuddle 取出标题和正文，菜单、侧栏、页脚、代码块和参考文献不参与。
2. **排除你认识的词**：考试词表里不高于你水平的词、比该水平的词频线更常见的词，以及你标过“认识了”的词。词频来自 [wordfreq](https://github.com/rspeer/wordfreq)，同一个词的各种词形合并计算。
3. **排除不是生词的词**：人名、地名、缩写、拼写错误、网址和代码标识符。
4. **打分排序**（0 到 100）：
   - 40% 看它在本文的分量：出现次数、是否在标题或小标题、分布在几段、是否靠前。
   - 25% 看它在本文比在日常英语里多出现多少。
   - 35% 看学会它的价值：是否在四六级、雅思、托福、GRE 等词表里，以及是否生僻到以后很难再遇到。
   - 能从认识的词直接推出来的派生词（如 quiet → quietly）降权，以前见过的词也略微降权。

每页最多标 30 个词（可调），并且不超过正文词数的十五分之一。算法在 `src/lib/analyze.js`。

## 隐私

分析全部在本机完成，不向外发送网页内容。插件默认只读取你点了图标的页面。同步 Anki 时只访问本机的 `127.0.0.1:8765`。

## 开发

```sh
cd word-radar
npm install
npm test            # 算法和导出的单元测试
npm run build       # 生成 dist/ 和 word-radar.zip
node test/toolbar.cjs                    # 在 Chromium 里按下工具栏图标（需要 playwright）
node test/flow.cjs                       # 走一遍完整流程
node test/e2e.cjs <网页目录>              # 用保存下来的真实网页测试
```

重建词库：`python scripts/build_data.py <wordfreq 仓库> <ecdict.csv>`，需要 `msgpack`，`ecdict.csv` 来自 [ECDICT](https://github.com/skywind3000/ECDICT)。

## 已知限制

- 只支持英文文章，释义为中文。
- 词库里没有的新词和行话不会标出。
- 用 Shadow DOM 渲染的正文会进入生词列表，但页面上不会高亮。
- wordfreq 的数据截至 2021 年，之后才流行的词会显得比实际更罕见。

## 许可

代码为 MIT。词库数据为 CC BY-SA 4.0，来源见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
