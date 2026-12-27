// 把两份讲义的 index.html 打印成同名 PDF。先运行 npm run build。
// 浏览器默认用本机 Chrome，也可用环境变量 CHROME_PATH 指定。
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { docs, root, site } from './docs.mjs';

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
for (const { dir, preset } of docs) {
const out = path.join(root, dir);
const page = await browser.newPage({ viewport: { width: 627, height: 900 }, colorScheme: 'light' }); // 627 px = A4 减去左右各 22 mm
await page.emulateMedia({ media: 'print', colorScheme: 'light' });
await page.goto(pathToFileURL(path.join(out, 'index.html')).href);
await page.evaluate(async ({ site, dir, preset }) => {
  // 相对链接在 PDF 里会变成本机路径，换成线上地址
  document.querySelectorAll('a[href^="../"]').forEach(a => { a.href = site + a.getAttribute('href').slice(3).replace('index.html', ''); });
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
    p.className = 'param'; a.href = `${site}${dir}/#${f.id}`; a.textContent = '在线调节';
    p.append(`本图参数：${text}。`, a);
    f.querySelector('figcaption').append(p);
  }
  await document.fonts.ready;
  await new Promise(r => setTimeout(r, 800));
}, { site, dir, preset });
await page.pdf({
  path: path.join(out, `${dir}.pdf`), format: 'A4', printBackground: true, outline: true, tagged: true,
  margin: { top: '20mm', bottom: '20mm', left: '22mm', right: '22mm' }, displayHeaderFooter: true, headerTemplate: '<span></span>',
  footerTemplate: '<div style="width:100%;text-align:center;font:9px serif;color:#666"><span class="pageNumber"></span></div>',
});
await page.close();
}
await browser.close();
