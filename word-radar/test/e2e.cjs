// End-to-end check in a real Chromium. usage: node test/e2e.cjs <pages dir> [screenshots dir]
// Each page is <dir>/<name>/source.html, as in mozilla/readability's test/test-pages.
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const [pagesDir, shots] = process.argv.slice(2);
const names = (process.env.PAGES || 'nytimes-1,bbc-1,wikipedia,medium-1,ars-1').split(',');

(async () => {
  // The toolbar icon cannot be clicked from a script, so grant the local test server directly.
  const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'word-radar-'));
  fs.cpSync(path.join(__dirname, '../dist'), ext, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json')));
  manifest.host_permissions.push('http://localhost/*');
  fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(manifest));

  const server = http.createServer((req, res) => {
    const file = path.join(pagesDir, path.basename(req.url), 'source.html');
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(fs.readFileSync(file));
  }).listen(0);
  const base = `http://localhost:${server.address().port}`;
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, acceptDownloads: true, viewport: { width: 1200, height: 900 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
  });
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  const results = [];
  for (const name of names) {
    const page = await ctx.newPage();
    await page.goto(`${base}/${name}`, { waitUntil: 'domcontentloaded' });
    const tab = await worker.evaluate(async (u) => (await chrome.tabs.query({ url: u + '*' }))[0].id, `${base.replace(/:\d+$/, '')}/${name}`);
    const panel = await ctx.newPage();
    panel.on('pageerror', (e) => results.push({ name, pageerror: String(e) }));
    await panel.setViewportSize({ width: 380, height: 900 });
    await panel.goto(`chrome-extension://${id}/panel.html?tab=${tab}`);
    const t0 = Date.now();
    const state = await panel.evaluate(async (tabId) => {
      await chrome.runtime.sendMessage({ type: 'analyze', tabId });
      return (await chrome.storage.session.get(`tab:${tabId}`))[`tab:${tabId}`];
    }, tab);
    const ms = Date.now() - t0;
    results.push({ name, ms, ...state, words: state.words?.map((w) => `${w.word}(${w.score},${w.zipf})`).join(' ') });
    if (shots) {
      await panel.screenshot({ path: `${shots}/${name}-panel.png` });
      await panel.evaluate(([tabId, word]) => chrome.runtime.sendMessage({ type: 'focus', tabId, word }), [tab, state.words?.[0]?.word]);
      await page.bringToFront();
      await page.waitForTimeout(2300);
      await page.screenshot({ path: `${shots}/${name}.png` });
    }
    await page.close();
    await panel.close();
  }
  console.log(JSON.stringify(results, null, 1));
  await ctx.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
