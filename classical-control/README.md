# 传统控制理论讲义

从传递函数到 PID、电机级联控制、FOC 和平衡机器人，共 12 章，带推导、带答案的练习和 16 张交互图。

- [在线版](https://iris-orion.github.io/onemorethink/classical-control/)：图可以拖动参数。下载后直接打开 `index.html` 也能看，不需要联网
- [PDF 版](classical-control.pdf)：内容相同，图固定在一组代表参数，练习答案已展开

- 正文：`src/lecture.md`，框图：`src/*.svg`，交互图：`figures.js`
- 修改正文后重新生成：`cd src && npm install && npm run build && npm run pdf`（PDF 需要本机装有 Chrome 和中文宋体类字体）
- 参考资料：Texas Instruments 的 Control Theory Seminar 与 Motor Control Training Series，链接见讲义附录 A
- 公式渲染：[KaTeX](https://katex.org)（MIT，见 `katex/LICENSE`）
