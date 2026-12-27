// 由 ../index.html 打印出 ../classical-control.pdf。先运行 npm run build。
// 浏览器默认用本机 Chrome，也可用环境变量 CHROME_PATH 指定。
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = 'https://iris-orion.github.io/onemorethink/classical-control/';
const preset = { 'feedback-i': 6, 'pendulum-b': 1 }; // 静态图里比默认值更有代表性的参数

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 627, height: 900 }, colorScheme: 'light' }); // 627 px = A4 减去左右各 22 mm
await page.emulateMedia({ media: 'print', colorScheme: 'light' });
await page.goto(pathToFileURL(path.join(out, 'index.html')).href);
await page.evaluate(async ({ site, preset }) => {
  for (const [id, v] of Object.entries(preset)) { const i = document.getElementById(id); i.value = v; i.oninput(); }
  document.querySelectorAll('details').forEach(d => { d.open = true; });
  for (const f of document.querySelectorAll('figure')) {
    const text = [...f.querySelectorAll('.ctl label')].map(l => {
      const i = l.querySelector('input,select');
      if (i.type === 'checkbox') return `${l.textContent}：${i.checked ? '是' : '否'}`;
      if (i.tagName === 'SELECT') return `${l.querySelector('span').textContent} = ${i.selectedOptions[0].textContent}`;
      return `${l.querySelector('span').textContent} = ${l.querySelector('output').textContent}`;
    }).join('，');
    const p = document.createElement('span'), a = document.createElement('a');
    p.className = 'param'; a.href = `${site}#${f.id}`; a.textContent = '在线调节';
    p.append(`本图参数：${text}。`, a);
    f.querySelector('figcaption').append(p);
  }
  await document.fonts.ready;
  await new Promise(r => setTimeout(r, 800));
}, { site, preset });
await page.pdf({
  path: path.join(out, 'classical-control.pdf'), format: 'A4', printBackground: true, outline: true, tagged: true,
  margin: { top: '20mm', bottom: '20mm', left: '22mm', right: '22mm' }, displayHeaderFooter: true, headerTemplate: '<span></span>',
  footerTemplate: '<div style="width:100%;text-align:center;font:9px serif;color:#666"><span class="pageNumber"></span></div>',
});
await browser.close();
