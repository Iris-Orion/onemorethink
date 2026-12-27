import { LEVELS } from './lib/analyze.js';
import { syncToAnki } from './lib/anki.js';
import { TAG_LABELS } from './lib/dict.js';
import { boldInSentence, toAnkiText, toCsv, toFullText, toQuizlet, toWordList } from './lib/export.js';

const $ = (id) => document.getElementById(id);
const DEFAULTS = { level: 'cet6', max: 30, deck: '网页生词', auto: false, ready: false };
const ALL_SITES = { origins: ['http://*/*', 'https://*/*'] };
const fixedTab = Number(new URLSearchParams(location.search).get('tab')) || null;

let tabId = null;
let page = null;
let book = {};
let settings = { ...DEFAULTS };

const ask = async (msg) => {
  const r = await chrome.runtime.sendMessage(msg);
  if (r?.error) toast(r.error);
  return r;
};

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), Math.max(2600, text.length * 110));
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== ''));
  return node;
}

function speak(word) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = 'en-US';
  speechSynthesis.speak(u);
}

function wordCard(w, { meta, actions, onWord }) {
  const sentence = el('p', { className: 'sentence', lang: 'en' });
  sentence.innerHTML = boldInSentence(w); // escaped inside; only <b> is added
  return el('li', {},
    el('div', { className: 'head' },
      el('button', { className: 'word', lang: 'en', textContent: w.word, onclick: onWord, title: onWord ? '定位到正文' : '' }),
      w.phonetic ? el('span', { className: 'dim', textContent: `/${w.phonetic}/` }) : null,
      el('button', { className: 'say', textContent: '发音', ariaLabel: `朗读 ${w.word}`, onclick: () => speak(w.word) })),
    el('p', { className: 'gloss', textContent: w.gloss }),
    w.sentence ? sentence : null,
    el('div', { className: 'meta' }, ...meta.filter(Boolean)),
    el('div', { className: 'acts' }, ...actions));
}

const chip = (text, className = '') => el('span', { textContent: text, className });
const tagText = (w) => w.tags.map((t) => TAG_LABELS[t]).join(' / ');

const MESSAGES = {
  none: ['打开一篇英文文章，然后点工具栏上的词雷达图标。', '分析本页'],
  busy: ['正在读取正文并挑选生词……'],
  blocked: ['Chrome 不允许插件读取这个页面，换一个普通网页试试。'],
  denied: ['还没有读取这个页面的权限。点一下工具栏上的词雷达图标即可。'],
  'not-english': ['这个页面的正文不是英文，或者正文太短。', '重新分析'],
};

function visibleWords() {
  let list = page?.status === 'done' ? page.words : [];
  if ($('only-new').checked) list = list.filter((w) => !w.seen);
  return [...list].sort($('sort').value === 'order' ? (a, b) => a.order - b.order : (a, b) => b.score - a.score || a.order - b.order);
}

function renderPage() {
  $('setup').hidden = settings.ready;
  const done = page?.status === 'done';
  const words = visibleWords();
  $('page-head').hidden = !done;
  $('page-foot').hidden = !done;
  if (done) {
    $('page-title').textContent = page.title;
    const n = page.words.length;
    $('page-stats').textContent = `正文 ${page.total} 词，标出 ${n} 个生词，其中 ${page.words.filter((w) => !w.seen).length} 个第一次遇到。`;
    $('book-all').disabled = words.every((w) => w.inBook);
    $('know-rest').disabled = words.every((w) => w.inBook);
  }
  let [text, button] = MESSAGES[page?.status ?? 'none'] ?? [];
  if (page?.status === 'error') [text, button] = [`分析时出错了：${page.message}`, '重新分析'];
  if (done && !words.length) text = $('only-new').checked && page.words.length ? '没有第一次遇到的词。' : '按你的水平，这篇文章里没有要标的生词。';
  $('page-message').hidden = !text;
  $('page-message').replaceChildren(...(text ? [el('div', { textContent: text })] : []),
    ...(button ? [el('button', { className: 'main', textContent: button, onclick: analyzeTab })] : []));
  $('page-words').replaceChildren(...words.map((w) => wordCard(w, {
    onWord: async () => {
      const r = await ask({ type: 'focus', tabId, word: w.word });
      if (r && r.found === false) toast('正文里没有定位到这个词，页面可能已经变化。');
    },
    meta: [
      w.seen ? chip(`见过 ${w.seen} 次`) : chip('第一次遇到', 'new'),
      chip(`重要度 ${w.score}`), ...w.reasons.map((r) => chip(r)), tagText(w) && chip(tagText(w)),
    ],
    actions: [
      w.inBook
        ? el('button', { textContent: '移出生词本', onclick: () => ask({ type: 'unbook', words: [w.word] }) })
        : el('button', { textContent: '加入生词本', onclick: () => ask({ type: 'book', words: [w.word], tabId }) }),
      el('button', { textContent: '认识了', onclick: () => ask({ type: 'known', words: [w.word] }) }),
    ],
  })));
}

const entries = () => Object.values(book).sort((a, b) => b.added - a.added);
function scoped() {
  const scope = $('scope').value;
  if (scope === 'page') return entries().filter((e) => page?.url && e.url === page.url);
  if (scope === 'today') return entries().filter((e) => new Date(e.added).toDateString() === new Date().toDateString());
  return entries();
}

function renderBook() {
  const total = Object.keys(book).length;
  $('book-count').textContent = total || '';
  $('book-tools').hidden = !total;
  const list = scoped();
  $('book-message').hidden = list.length > 0;
  $('book-message').textContent = total ? '这个范围里没有生词。' : '生词本还是空的。在“本页”里把词加进来，就可以导出到 Anki。';
  $('book-words').replaceChildren(...list.map((e) => {
    const link = el('a', { textContent: e.title || e.url, target: '_blank', rel: 'noreferrer' });
    if (/^https?:/.test(e.url)) link.href = e.url;
    return wordCard(e, {
      onWord: null,
      meta: [tagText(e) && chip(tagText(e)), link],
      actions: [
        el('button', { textContent: '认识了', onclick: () => ask({ type: 'known', words: [e.word] }) }),
        el('button', { textContent: '移出生词本', onclick: () => ask({ type: 'unbook', words: [e.word] }) }),
      ],
    });
  }));
}

function renderSettings() {
  $('level').value = settings.level;
  $('max').value = String(settings.max);
  if (document.activeElement !== $('deck')) $('deck').value = settings.deck;
  $('auto').checked = settings.auto;
}

function analyzeTab() {
  return ask({ type: 'analyze', tabId });
}

function selectTab(name) {
  for (const t of ['page', 'book', 'settings']) {
    $(t).hidden = t !== name;
    $(`tab-${t}`).setAttribute('aria-selected', String(t === name));
  }
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function exportWords(kind) {
  const list = scoped();
  if (!list.length) return toast('这个范围里没有生词。');
  const day = new Date().toLocaleDateString('sv');
  if (kind === 'full') {
    download(`词雷达-生词表-${day}.txt`, toFullText(list), 'text/plain;charset=utf-8');
    toast('已下载完整的 TXT 生词表。');
  } else if (kind === 'anki') {
    download(`词雷达-anki-${day}.txt`, toAnkiText(list, settings.deck), 'text/plain;charset=utf-8');
    toast('已下载。在 Anki 里选“文件 > 导入”，打开这个文件即可。');
  } else if (kind === 'list') {
    download(`词雷达-单词列表-${day}.txt`, toWordList(list), 'text/plain;charset=utf-8');
    toast('已下载，每行一个单词。');
  } else if (kind === 'csv') {
    download(`词雷达-${day}.csv`, toCsv(list), 'text/csv;charset=utf-8');
    toast('已下载 CSV 表格。');
  } else {
    await navigator.clipboard.writeText(toQuizlet(list));
    toast(`已复制 ${list.length} 个词。在 Quizlet 新建学习集时选“导入”，粘贴即可。`);
  }
}

async function syncAnki() {
  const list = scoped();
  if (!list.length) return toast('这个范围里没有生词。');
  const button = $('anki-sync');
  button.disabled = true;
  button.textContent = '正在同步……';
  try {
    const { added, skipped } = await syncToAnki(list, settings.deck);
    toast(`已添加 ${added} 张卡片到“${settings.deck}”${skipped ? `，跳过 ${skipped} 个已有的词` : ''}。`);
  } catch (e) {
    toast(e.message);
  } finally {
    button.disabled = false;
    button.textContent = '同步到 Anki';
  }
}

async function setLevel(level) {
  await ask({ type: 'settings', patch: { level, ready: true } });
  if (page && ['done', 'not-english', 'error'].includes(page.status)) await analyzeTab();
}

async function followTab() {
  if (fixedTab) tabId = fixedTab;
  else tabId = (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id ?? null;
  const key = `tab:${tabId}`;
  page = (await chrome.storage.session.get(key))[key] ?? null;
  renderPage();
  renderBook();
}

const countKnown = (known) => {
  $('known-count').textContent = `已记住 ${Object.keys(known).length} 个认识的词`;
};

function bind() {
  for (const t of ['page', 'book', 'settings']) $(`tab-${t}`).onclick = () => selectTab(t);
  $('sort').onchange = $('only-new').onchange = renderPage;
  $('scope').onchange = renderBook;
  $('book-all').onclick = async () => {
    const words = visibleWords().filter((w) => !w.inBook).map((w) => w.word);
    await ask({ type: 'book', words, tabId });
    toast(`已加入 ${words.length} 个词。到“生词本”里可以导出到 Anki。`);
  };
  $('know-rest').onclick = async () => {
    const words = visibleWords().filter((w) => !w.inBook).map((w) => w.word);
    await ask({ type: 'known', words });
    toast(`${words.length} 个词标为认识，以后不再标出。`);
  };
  $('rescan').onclick = analyzeTab;
  $('unpaint').onclick = () => ask({ type: 'clear', tabId });
  document.querySelectorAll('[data-export]').forEach((b) => (b.onclick = () => exportWords(b.dataset.export)));
  $('anki-sync').onclick = syncAnki;
  for (const [key, { label }] of Object.entries(LEVELS)) {
    $('level').append(el('option', { value: key, textContent: label }));
    $('setup-levels').append(el('button', { textContent: label, onclick: () => setLevel(key) }));
  }
  $('level').onchange = () => setLevel($('level').value);
  $('max').onchange = async () => {
    await ask({ type: 'settings', patch: { max: Number($('max').value) } });
    if (page?.status === 'done') await analyzeTab();
  };
  $('deck').onchange = () => ask({ type: 'settings', patch: { deck: $('deck').value.trim() || DEFAULTS.deck } });
  $('auto').onchange = async () => {
    const on = $('auto').checked;
    const granted = on && (await chrome.permissions.request(ALL_SITES));
    if (!on) await chrome.permissions.remove(ALL_SITES).catch(() => {});
    $('auto').checked = granted;
    await ask({ type: 'settings', patch: { auto: granted, ready: granted || settings.ready } });
  };
  $('known-import').onclick = async () => {
    const r = await ask({ type: 'importKnown', text: $('known-text').value });
    if (r?.error) return;
    $('known-text').value = '';
    toast(`新增 ${r.added} 个认识的词。`);
  };
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes[`tab:${tabId}`]) {
    page = changes[`tab:${tabId}`].newValue ?? null;
    renderPage();
    if ($('scope').value === 'page') renderBook();
  }
  if (area !== 'local') return;
  if (changes.book) {
    book = changes.book.newValue ?? {};
    renderBook();
  }
  if (changes.known) countKnown(changes.known.newValue ?? {});
  if (changes.settings) {
    settings = { ...DEFAULTS, ...changes.settings.newValue };
    renderSettings();
    renderPage();
  }
});
chrome.tabs.onActivated.addListener(followTab);

(async () => {
  bind();
  const s = await chrome.storage.local.get({ settings: {}, book: {}, known: {} });
  settings = { ...DEFAULTS, ...s.settings };
  book = s.book;
  countKnown(s.known);
  renderSettings();
  selectTab('page');
  await followTab();
})();
