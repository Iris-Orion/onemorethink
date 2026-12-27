# 传统控制理论讲义

从传递函数到 PID、数字实现和动量轮平衡，共 10 章，带推导、带答案的练习和交互图。电机部分在[电机控制讲义](../motor-control/README.md)。

- [在线版](https://iris-orion.github.io/onemorethink/classical-control/)：图可以拖动参数。下载整个仓库后直接打开 `index.html` 也能看，不需要联网
- [PDF 版](classical-control.pdf)：内容相同，图固定在一组代表参数，练习答案已展开

## 修改

两份讲义共用这个文件夹里的样式、公式字体、交互图和生成脚本。

- 正文：各自的 `src/lecture.md`，框图：各自的 `src/*.svg`，交互图：`figures.js`
- 重新生成两份的网页和 PDF：`cd src && npm install && npm run build && npm run pdf`（PDF 需要本机装有 Chrome 和中文宋体类字体）
- 参考资料：Texas Instruments 的 Control Theory Seminar，链接见讲义附录 A
- 公式渲染：[KaTeX](https://katex.org)（MIT，见 `katex/LICENSE`）
