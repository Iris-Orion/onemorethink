// 由 lecture.md 生成 ../index.html。用法：cd src && npm install && npm run build
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import katex from 'katex';
import { marked } from 'marked';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..');
let src = fs.readFileSync(path.join(here, 'lecture.md'), 'utf8');

const held = [];
const hold = html => `HOLD${held.push(html) - 1}X`;
const tex = (s, displayMode) => katex.renderToString(s.trim(), { displayMode, throwOnError: true, strict: 'error' });

src = src.replace(/```[\s\S]*?```/g, m => '\n' + hold(marked.parse(m)) + '\n');
src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, s) => hold(`<div class="eq">${tex(s, true)}</div>`));
// 行内公式与紧随其后的标点放在一起，避免标点落到行首
src = src.replace(/\$([^$\n]+?)\$([，。、；：）,.;:)]?)/g, (_, s, p) =>
  hold(p ? `<span class="nb">${tex(s, false)}${p}</span>` : tex(s, false)));

const diagrams = {
  loop: fs.readFileSync(path.join(here, 'loop.svg'), 'utf8'),
  cascade: fs.readFileSync(path.join(here, 'cascade.svg'), 'utf8'),
  foc: fs.readFileSync(path.join(here, 'foc.svg'), 'utf8'),
};
src = src.replace(/^:::diagram (\w+)$/gm, (_, id) => '\n' + hold(`<div class="diagram">${diagrams[id]}</div>`) + '\n');
src = src.replace(/^:::fig (\w+) (.+)$/gm, (_, id, cap) =>
  '\n' + hold(`<figure id="fig-${id}" data-fig="${id}"><div class="stage"></div><figcaption>${cap}</figcaption></figure>`) + '\n');
src = src.replace(/^:::box (.+)\n([\s\S]*?)^:::$/gm, (_, t, b) =>
  '\n' + hold(`<div class="box"><p><strong>${t}</strong></p>${marked.parse(b)}</div>`) + '\n');
src = src.replace(/^:::ans\n([\s\S]*?)^:::$/gm, (_, b) =>
  '\n' + hold(`<details><summary>答案</summary>${marked.parse(b)}</details>`) + '\n');

let html = marked.parse(src);
const toc = [];
html = html.replace(/<h2>(.*?)<\/h2>/g, (_, t) => {
  const own = t.match(/\{#(.+?)\}/);
  const text = t.replace(/\s*\{#.+?\}/, '');
  const id = own ? own[1] : /^\d/.test(text) ? 'ch' + parseInt(text) : text.replace(/\s.*/, '');
  toc.push(`<li><a href="#${id}">${text}</a></li>`);
  return `<h2 id="${id}">${text}</h2>`;
});
html = html.replace(/href="#%E9%99%84%E5%BD%95a"/g, 'href="#附录a"');
html = html.replace(/<table>/g, '<div class="scroll"><table>').replace(/<\/table>/g, '</table></div>');
const put = s => s.replace(/(?:<p>)?HOLD(\d+)X(?:<\/p>)?/g, (m, i) => {
  const h = held[i], block = /^<(div|figure|details|pre)/.test(h);
  return block ? (m.startsWith('<p>') && !m.endsWith('</p>') ? '<p>' + h : h)
    : (m.startsWith('<p>') ? '<p>' : '') + h + (m.endsWith('</p>') ? '</p>' : '');
});
html = html.replace(/(<\/h1>\s*<p>[^<]*<\/p>)/, `$1<p class="links"><a class="to-pdf" href="classical-control.pdf">PDF 版</a><a class="to-web" href="https://iris-orion.github.io/onemorethink/classical-control/">在线版（图可拖动参数）</a></p>`);
while (/HOLD\d+X/.test(html)) html = put(html);
html = html.replace(/(<h2 id="ch1">)/, `<nav aria-label="目录"><ol class="toc">${toc.join('')}</ol></nav>$1`);

fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>传统控制理论讲义</title>
<meta name="description" content="从传递函数到 PID、电机级联控制、FOC 和平衡机器人，带推导、练习和交互图。">
<link rel="stylesheet" href="katex/katex.min.css">
<link rel="stylesheet" href="style.css">
</head>
<body>
<main>
${html}
</main>
<script src="figures.js"></script>
</body>
</html>
`);

const kd = path.join(path.dirname(require.resolve('katex/package.json')));
fs.mkdirSync(path.join(out, 'katex/fonts'), { recursive: true });
fs.writeFileSync(path.join(out, 'katex/katex.min.css'),
  fs.readFileSync(path.join(kd, 'dist/katex.min.css'), 'utf8').replace(/,url\([^)]*\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, ''));
fs.copyFileSync(path.join(kd, 'LICENSE'), path.join(out, 'katex/LICENSE'));
for (const f of fs.readdirSync(path.join(kd, 'dist/fonts'))) if (f.endsWith('.woff2'))
  fs.copyFileSync(path.join(kd, 'dist/fonts', f), path.join(out, 'katex/fonts', f));
