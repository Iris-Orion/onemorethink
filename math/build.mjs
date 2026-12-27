// 由 main.tex 生成 index.html。定理编号按文档顺序计算，并与 LaTeX 的 math.aux 核对。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import katex from 'katex';

const PDF = 'math.pdf';
const read = f => fs.readFileSync(f, 'utf8');

// 1. LaTeX -> HTML。\theoremstyle{definition} 只为让 pandoc 不把正文设成斜体。
const tex = read('main.tex')
  .replace(/\\input\{(\w+)\}/g, (_, f) => read(f + '.tex'))
  .replace('\\theoremstyle{zh}', '\\theoremstyle{definition}')
  .replace(/\\DeclarePairedDelimiter.*\n/g, m => m.replace(/\\DeclarePairedDelimiter\{\\(\w+)\}\{(\\\w+)\}\{(\\\w+)\}/g, '\\newcommand{\\$1}[2][]{#1$2 #2#1$3}'));
let html = execFileSync('pandoc', ['-f', 'latex+east_asian_line_breaks', '-t', 'html', '--mathjax', '--wrap=none'], { input: tex, encoding: 'utf8' });

// 2. 编号：定义、定理、例共用一个按节重置的计数器，与 main.tex 的设置相同。
let sec = 0, n = 0;
const num = {}, toc = [];
html = html.replace(/<h([1-3])([^>]*)>([\s\S]*?)<\/h\1>|<div (?:id="([^"]*)" )?class="(theorem|definition|example|lemma|corollary|remark)">\s*<p><strong>(\S+) \d+<\/strong>( \((?:(?!<\/p>)[\s\S])*?\))?\. ?/g,
  (_, lv, attr, title, id, cls, label, name) => {
    if (lv) {
      const plain = title.trim().replace(/^(第.部分|附录)\s*/, "$1　");
      const numbered = !/unnumbered/.test(attr);
      const part = /部分/.test(plain);
      if (numbered) { sec++; n = 0; }
      const hid = numbered ? 's' + sec : 'p' + toc.length;
      const text = numbered ? `${sec}　${plain}` : plain;
      toc.push({ part, hid, text });
      const tag = part ? 'h2' : 'h3';
      return `<${tag} id="${hid}">${text}</${tag}>`;
    }
    if (cls === 'remark') return `<div class="remark">\n<p><strong>${label}</strong>　`;
    const no = `${sec}.${++n}`;
    if (id) num[id] = no;
    return `<div class="${cls}" id="${id || 't' + no}">\n<p><strong>${label} ${no}</strong>${name || ''}　`;
  });

const aux = read('math.aux');
let checked = 0;
for (const [, id, no] of aux.matchAll(/\\newlabel\{(thm:\w+)\}\{\{([\d.]+)\}/g)) {
  if (num[id] !== no) throw new Error(`${id}: 网页 ${num[id]}，PDF ${no}`);
  checked++;
}
html = html.replace(/<a href="#([^"]+)" data-reference-type="ref"[^>]*>[^<]*<\/a>/g, (_, id) => {
  if (!num[id]) throw new Error('未定义的引用 ' + id);
  return `<a href="#${id}">${num[id]}</a>`;
});
html = html.replace(/<em>Proof\.<\/em> ?/g, '<strong>证明</strong>　').replace(/ ?◻/g, ' □');

// 3. 公式在生成时渲染，页面不需要脚本。任何公式出错都会中止。
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
let formulas = 0;
const render = (s, displayMode) => (formulas++, katex.renderToString(s, { displayMode, throwOnError: true, strict: 'ignore' }));
html = html.replace(/([（“(]?)<span class="math (inline|display)">\\[([]([\s\S]*?)\\[)\]]<\/span>([，。、；：）”),.;]*)/g, (_, pre, kind, src, post) => {
  const s = unesc(src);
  if (kind === 'display') return `${pre}<span class="eq">${render(s, true)}</span>${post}`;
  const out = render(s, false);
  if ((pre || post) && s.length < 45) return `<span class="nb">${pre}${out}${post}</span>`;
  // 长公式允许换行，把后面的标点放进最后一段，避免标点单独落到下一行开头。
  return pre + (post ? out.replace(/<\/span><\/span><\/span>$/, `<span class="punct">${post}</span>$&`) : out);
});
html = html.replace(/<table>[\s\S]*?<\/table>/g, t => `<div class="scroll">${t.replace(/ style="[^"]*"/g, '')}</div>`);

// 4. 目录、互相链接、页面外壳。
let nav = '', open = false;
for (const t of toc) {
  if (t.part) { nav += `${open ? '</ul>' : ''}<p>${t.text}</p><ul>`; open = true; }
  else nav += `<li><a href="#${t.hid}">${t.text}</a></li>`;
}
nav = `<nav aria-label="目录">${nav}</ul></nav>`;
const swap = html.replace(/<p>网页版：[\s\S]*?<\/p>/, `<p>PDF 版：<a href="${PDF}">${PDF}</a></p>\n${nav}`);
if (swap === html) throw new Error('没有找到网页版链接');
const title = '线性代数与概率论基础';
fs.writeFileSync('index.html', `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="katex/katex.min.css">
<link rel="stylesheet" href="style.css">
</head>
<body>
<main>
<h1>${title}</h1>
${swap}</main>
</body>
</html>
`);

// 5. KaTeX 样式与字体。
fs.rmSync('katex', { recursive: true, force: true });
fs.mkdirSync('katex/fonts', { recursive: true });
const dist = 'node_modules/katex/dist/';
fs.copyFileSync(dist + 'katex.min.css', 'katex/katex.min.css');
fs.copyFileSync('node_modules/katex/LICENSE', 'katex/LICENSE');
for (const f of fs.readdirSync(dist + 'fonts')) if (f.endsWith('.woff2')) fs.copyFileSync(dist + 'fonts/' + f, 'katex/fonts/' + f);
console.log(`${sec} 节，${formulas} 个公式，${checked} 个编号与 PDF 一致`);
