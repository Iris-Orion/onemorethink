// Presses the real toolbar button with the shipped manifest: checks activeTab, side panel and highlights.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');

(async () => {
  const fill = 'People in the town went about their work and talked about the news of the day as they always had. ';
  const server = http.createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(
    `<title>The Quagmire</title><article><h1>The Quagmire</h1><p>${fill}The ephemeral glow faded over the quagmire.</p><p>${fill}${fill}</p></article>`)).listen(0);
  const ext = path.join(__dirname, '../dist');
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--enable-unsafe-extension-debugging'],
  });
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  const cdp = await ctx.browser().newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const targetId = targetInfos.find((t) => t.url.includes('localhost')).targetId;
  await cdp.send('Extensions.triggerAction', { id: new URL(worker.url()).host, targetId });
  await page.waitForFunction(() => CSS.highlights.has('word-radar-new'));
  const kinds = await worker.evaluate(async () => (await chrome.runtime.getContexts({})).map((c) => c.contextType));
  assert.ok(kinds.includes('SIDE_PANEL'));
  console.log('ok toolbar');
  await ctx.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
