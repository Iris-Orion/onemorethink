// Clicks through the whole reading flow. usage: node test/flow.cjs [screenshots dir]
// Set ANKI=1 when something answering AnkiConnect requests listens on 127.0.0.1:8765.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const shots = process.argv[2];

const FILL = 'People in the town went about their work and talked about the news of the day as they always had. ';
const PAGE = `<!doctype html><html lang="en"><head><title>The Quagmire of Memory</title></head><body>
<nav><ul><li><a href="/">Obfuscate</a></li><li><a href="/x">Perfunctory links</a></li></ul></nav>
<main><article><h1>The Quagmire of Memory</h1>
<p id="p1">${FILL}The ephemeral glow <em>mitigated</em> the austere winter that had settled over the harbour town.</p>
<h2>An austere place</h2>
<p id="p2">${FILL}Nobody could escape the quagmire, and <a href="#">the lugubrious captain</a> said so again and again.</p>
<p>${FILL}${FILL}A single lantern swung above the wharf while Blake Mercury counted the coins he had left.</p>
<pre>const obfuscate = ephemeral();</pre>
</article></main>
<aside class="sidebar"><h3>Related</h3><p>Perfunctory gossip</p></aside>
<footer><p>Obfuscate ephemeral footer</p></footer></body></html>`;

(async () => {
  const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'word-radar-'));
  fs.cpSync(path.join(__dirname, '../dist'), ext, { recursive: true });
  const mf = path.join(ext, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(mf));
  manifest.host_permissions.push('http://localhost/*');
  fs.writeFileSync(mf, JSON.stringify(manifest));
  const server = http.createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(
    q.url === '/long' ? PAGE.replace('</article>', `<p>${FILL.repeat(8)}</p></article>`) : PAGE)).listen(0);
  const base = `http://localhost:${server.address().port}`;
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, viewport: { width: 1000, height: 800 }, acceptDownloads: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/one`);
  const tab = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'http://localhost/*' }))[0].id);
  const panel = await ctx.newPage();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  panel.on('pageerror', (e) => errors.push(String(e)));
  await panel.setViewportSize({ width: 380, height: 800 });
  await panel.goto(`chrome-extension://${id}/panel.html?tab=${tab}`);

  const words = () => panel.locator('#page-words .word').allTextContents();
  const painted = () => page.evaluate(() => Object.fromEntries([...CSS.highlights].map(([k, h]) =>
    [k.replace('word-radar-', ''), [...h].map((r) => [r.toString(), r.startContainer.parentElement.closest('nav,aside,footer,pre,h1,h2,p')?.tagName])])));

  // 1. analyse
  await panel.getByRole('button', { name: '分析本页' }).click();
  await panel.locator('#page-words li').first().waitFor();
  const first = await words();
  for (const w of ['quagmire', 'ephemeral', 'lugubrious', 'mitigate', 'austere']) assert.ok(first.includes(w), w);
  for (const w of ['obfuscate', 'perfunctory', 'mercury']) assert.ok(!first.includes(w), w);
  assert.equal(first[0], 'quagmire');

  // 2. only the title and body are painted, and the DOM is untouched
  let p = await painted();
  const texts = p.new.map(([t]) => t);
  assert.ok(p.new.some(([t, tag]) => t === 'Quagmire' && tag === 'H1'));
  assert.ok(p.new.some(([t, tag]) => t === 'austere' && tag === 'H2'));
  assert.ok(texts.includes('mitigated'));
  assert.equal(texts.filter((t) => t === 'ephemeral').length, 1);
  assert.ok(p.new.every(([, tag]) => ['H1', 'H2', 'P'].includes(tag)));
  assert.equal(await page.locator('#p1').innerHTML(), PAGE.match(/<p id="p1">(.*?)<\/p>/)[1]);

  // 3. hovering a word opens the card
  await page.bringToFront();
  const box = await page.evaluate(() => {
    const r = [...CSS.highlights.get('word-radar-new')].find((x) => x.toString() === 'lugubrious').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(box.x, box.y);
  await page.waitForFunction(() => document.getElementById('word-radar-tip')?.style.display === 'block');
  await page.mouse.move(box.x, box.y + 14, { steps: 4 });
  if (shots) await page.screenshot({ path: `${shots}/flow-tip.png` });
  const tip = await page.evaluate(() => document.getElementById('word-radar-tip').getBoundingClientRect().toJSON());
  await page.mouse.click(tip.right - 60, tip.bottom - 28); // "加入生词本"
  await panel.waitForFunction(() => document.getElementById('book-count').textContent === '1');
  p = await painted();
  assert.deepEqual(p.book.map(([t]) => t), ['lugubrious']);

  // 4. panel actions
  await panel.bringToFront();
  await panel.locator('#page-words li', { hasText: 'austere' }).first().getByRole('button', { name: '认识了' }).click();
  await panel.waitForFunction(() => ![...document.querySelectorAll('#page-words .word')].some((x) => x.textContent === 'austere'));
  assert.ok(!(await painted()).new.some(([t]) => t === 'austere'));
  await panel.getByRole('button', { name: '全部加入生词本' }).click();
  await panel.waitForFunction((n) => document.getElementById('book-count').textContent === String(n), first.length - 1);

  // 5. second page: book words show as such, known words stay hidden, the rest count as seen
  await page.goto(`${base}/two`);
  await panel.evaluate((tabId) => chrome.runtime.sendMessage({ type: 'unbook', words: ['ephemeral'], tabId }), tab);
  await panel.evaluate((tabId) => chrome.runtime.sendMessage({ type: 'analyze', tabId }), tab);
  p = await painted();
  assert.ok(p.seen.some(([t]) => t === 'ephemeral'));
  assert.ok(p.book.some(([t]) => t === 'Quagmire'));
  assert.ok(![...(p.new ?? []), ...p.seen, ...p.book].some(([t]) => t === 'austere'));

  // 6. exports
  await panel.getByRole('tab', { name: /生词本/ }).click();
  if (shots) await panel.screenshot({ path: `${shots}/flow-book.png` });
  const save = async (name) => {
    const [d] = await Promise.all([panel.waitForEvent('download'), panel.getByRole('button', { name }).click()]);
    const file = path.join(os.tmpdir(), `word-radar-export-${process.pid}-${d.suggestedFilename()}`);
    await d.saveAs(file);
    return file;
  };
  const anki = await save('Anki 文件');
  assert.ok(fs.readFileSync(anki, 'utf8').includes('<b>quagmire</b>') || fs.readFileSync(anki, 'utf8').includes('<b>Quagmire</b>'));
  const full = fs.readFileSync(await save('导出完整 TXT'), 'utf8');
  console.log(full);
  assert.ok(full.includes('共 3 个词') && full.includes('例句：Nobody could escape the quagmire') && full.includes('/one'));
  assert.ok(fs.readFileSync(await save('CSV 表格'), 'utf8').startsWith('\ufeff"单词"'));
  assert.match(fs.readFileSync(await save('单词列表'), 'utf8'), /^quagmire$/m);
  await panel.getByRole('button', { name: '复制到 Quizlet' }).click();
  await panel.locator('#toast', { hasText: '已复制' }).waitFor();
  assert.match(await panel.evaluate(() => navigator.clipboard.readText()), /^quagmire\t/m);

  // 7. Anki
  const sync = async () => {
    await panel.evaluate(() => { document.getElementById('toast').textContent = ''; });
    await panel.getByRole('button', { name: '同步到 Anki' }).click();
    await panel.waitForFunction(() => document.getElementById('toast').textContent);
    return panel.locator('#toast').textContent();
  };
  const said = [await sync()];
  if (process.env.ANKI) {
    said.push(await sync());
    assert.match(said[0], /已添加 \d+ 张/);
    assert.match(said[1], /已添加 0 张.*跳过/);
    const rpc = async (action, params) => (await fetch('http://127.0.0.1:8765', { method: 'POST', body: JSON.stringify({ action, params }) })).json();
    console.log(JSON.stringify((await rpc('x-dump')).result?.slice(0, 1), null, 1));
    console.log('import', JSON.stringify(await rpc('x-import', { path: anki })));
    console.log(JSON.stringify((await rpc('x-dump')).result?.slice(-1), null, 1));
  } else assert.match(said[0], /连接不到 Anki/);
  console.log(said);

  // 8. settings
  await panel.getByRole('tab', { name: '设置' }).click();
  await panel.locator('#known-text').fill('ephemeral, mitigated');
  await panel.locator('#known-import').click();
  await panel.locator('#toast', { hasText: '新增 2 个' }).waitFor();
  await panel.locator('#level').selectOption('gre');
  await panel.waitForTimeout(600);
  assert.ok(!(await words()).includes('mitigate'));
  if (shots) await panel.screenshot({ path: `${shots}/flow-settings.png` });

  // 9. automatic mode: English articles are marked on load, short pages are left alone
  await panel.locator('#level').selectOption('cet6');
  await panel.evaluate(() => chrome.runtime.sendMessage({ type: 'settings', patch: { auto: true, ready: true } }));
  await page.goto(`${base}/long`);
  await page.waitForFunction(() => CSS.highlights.size > 0);
  await page.goto(`${base}/one`);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => CSS.highlights.size), 0);
  assert.deepEqual(errors, []);
  console.log('ok', first.join(' '));
  await ctx.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
