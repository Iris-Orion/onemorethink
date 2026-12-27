import { extractArticle, locateArticle } from './lib/extract.js';
import { normalize, tokens } from './lib/tokenize.js';

const STYLES = ['new', 'seen', 'book'];
const CSS_TEXT = `
::highlight(word-radar-new) { background-color: rgba(255, 196, 0, .42); text-decoration: underline 2px #d98200; }
::highlight(word-radar-seen) { background-color: rgba(255, 196, 0, .16); text-decoration: underline dotted 2px #d98200; }
::highlight(word-radar-book) { background-color: rgba(64, 145, 255, .20); text-decoration: underline 2px #2f7de1; }
::highlight(word-radar-focus) { background-color: #ff8a00; color: #fff; }`;

function start() {
  let article = null;
  let bySurface = new Map(); // surface form -> word shown on this page
  let hits = new Map(); // text node -> [{ start, end, word }]
  let ranges = new Map(); // headword -> [Range]
  let observer = null;
  let sheet = null;

  function clearPaint() {
    for (const s of [...STYLES, 'focus']) CSS.highlights.delete(`word-radar-${s}`);
    hits = new Map();
    ranges = new Map();
  }

  function paint() {
    clearPaint();
    if (!article || !bySurface.size) return;
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS_TEXT);
    }
    if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const groups = Object.fromEntries(STYLES.map((s) => [s, []]));
    for (const node of locateArticle(document, article)) {
      const list = [];
      for (const t of tokens(node.data, (w) => bySurface.has(w))) {
        const word = bySurface.get(normalize(t.text));
        if (!word) continue;
        const range = document.createRange();
        range.setStart(node, t.start);
        range.setEnd(node, t.end);
        groups[word.style].push(range);
        list.push({ start: t.start, end: t.end, word });
        if (!ranges.has(word.word)) ranges.set(word.word, []);
        ranges.get(word.word).push(range);
      }
      if (list.length) hits.set(node, list);
    }
    // The CSS Custom Highlight API paints ranges without touching the page's DOM.
    for (const s of STYLES) if (groups[s].length) CSS.highlights.set(`word-radar-${s}`, new Highlight(...groups[s]));
  }

  function show(words) {
    bySurface = new Map(words.flatMap((w) => w.surfaces.map((s) => [s, w])));
    paint();
    tip.hide();
    if (!observer) {
      let timer = null;
      observer = new MutationObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if ([...hits.keys()].some((n) => !n.isConnected)) paint();
        }, 800);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    return { painted: ranges.size };
  }

  function clear() {
    observer?.disconnect();
    observer = null;
    bySurface = new Map();
    clearPaint();
    tip.hide();
  }

  function focus(word) {
    const range = ranges.get(word)?.[0];
    if (!range) return { found: false };
    range.startContainer.parentElement.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const h = new Highlight(...ranges.get(word));
    h.priority = 1;
    CSS.highlights.set('word-radar-focus', h);
    setTimeout(() => CSS.highlights.delete('word-radar-focus'), 1600);
    return { found: true };
  }

  function hitAt(x, y) {
    let node, offset;
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      [node, offset] = [p?.offsetNode, p?.offset];
    } else {
      const r = document.caretRangeFromPoint(x, y);
      [node, offset] = [r?.startContainer, r?.startOffset];
    }
    const hit = hits.get(node)?.find((h) => offset >= h.start && offset <= h.end);
    if (!hit) return null;
    const range = document.createRange();
    range.setStart(node, hit.start);
    range.setEnd(node, hit.end);
    // The caret snaps to the nearest text even from the margin, so check the pointer is on the word.
    const rect = [...range.getClientRects()].find((r) => x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 2 && y <= r.bottom + 2);
    return rect ? { word: hit.word, rect } : null;
  }

  const tip = createTip();
  let pending = false;
  document.addEventListener('mousemove', (e) => {
    if (!hits.size || pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (tip.contains(e.target)) return tip.keep();
      const hit = hitAt(e.clientX, e.clientY);
      if (hit) tip.show(hit.word, hit.rect);
      else tip.hideSoon();
    });
  }, { passive: true });
  window.addEventListener('scroll', () => tip.hide(), { passive: true });

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    try {
      if (msg.type === 'extract') {
        article = extractArticle(document);
        reply({ ...article, url: location.href });
      } else if (msg.type === 'show') reply(show(msg.words));
      else if (msg.type === 'clear') reply(clear());
      else if (msg.type === 'focus') reply(focus(msg.word));
      else if (msg.type === 'ping') reply({ ok: true });
    } catch (e) {
      console.error('[词雷达]', e);
      reply({ error: String(e?.message ?? e) });
    }
  });
}

function createTip() {
  const host = document.createElement('div');
  host.id = 'word-radar-tip';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:none';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    .card{box-sizing:border-box;width:300px;padding:12px 14px;border-radius:10px;background:#fff;color:#1d1d1f;
      box-shadow:0 6px 28px rgba(0,0,0,.24);font:14px/1.5 system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
    b{font-size:17px}.ph{color:#6b6b70;margin-left:6px}.gl{margin:4px 0 2px}.why{color:#6b6b70;font-size:12px}
    .row{display:flex;gap:8px;margin-top:10px}button{flex:1;padding:6px 8px;border:1px solid #d0d0d5;border-radius:7px;
      background:#fff;color:inherit;font:inherit;font-size:13px;cursor:pointer}button:hover{background:#f3f3f5}
    button.main{background:#1f6fd6;border-color:#1f6fd6;color:#fff}button.main:hover{background:#195cb3}
    button:focus-visible{outline:2px solid #1f6fd6;outline-offset:2px}
    @media(prefers-color-scheme:dark){.card{background:#2a2a2d;color:#f2f2f4}.ph,.why{color:#a9a9b0}
      button{background:#3a3a3e;border-color:#505055}button:hover{background:#46464b}}
  </style><div class="card"><div><b></b><span class="ph"></span></div><div class="gl"></div><div class="why"></div>
  <div class="row"><button class="known">认识了</button><button class="main"></button></div></div>`;
  const $ = (s) => root.querySelector(s);
  let current = null;
  let timer = null;
  const hide = () => {
    clearTimeout(timer);
    timer = null;
    current = null;
    host.style.display = 'none';
  };
  const send = (msg) => {
    hide();
    // After the extension is updated or reloaded, this old script can no longer reach it.
    chrome.runtime?.sendMessage?.(msg).catch(() => {});
  };
  $('.known').onclick = () => send({ type: 'known', words: [current.word] });
  $('.main').onclick = () => send({ type: current.style === 'book' ? 'unbook' : 'book', words: [current.word] });
  return {
    hide,
    contains: (t) => t === host,
    keep: () => {
      clearTimeout(timer);
      timer = null;
    },
    hideSoon: () => {
      if (current && !timer) timer = setTimeout(hide, 280);
    },
    show(word, rect) {
      clearTimeout(timer);
      timer = null;
      if (current === word && host.style.display === 'block') return;
      current = word;
      $('b').textContent = word.word;
      $('.ph').textContent = word.phonetic ? `/${word.phonetic}/` : '';
      $('.gl').textContent = word.gloss;
      $('.why').textContent = word.note;
      $('.main').textContent = word.style === 'book' ? '移出生词本' : '加入生词本';
      if (!host.isConnected) document.documentElement.append(host);
      host.style.display = 'block';
      const { width, height } = host.getBoundingClientRect();
      host.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - width - 8))}px`;
      host.style.top = `${rect.bottom + height + 10 < innerHeight ? rect.bottom + 6 : Math.max(8, rect.top - height - 6)}px`;
    },
  };
}

if (!globalThis.__wordRadar) {
  globalThis.__wordRadar = true;
  start();
}
