import { analyze } from './lib/analyze.js';
import { loadDict } from './lib/dict.js';

const DEFAULTS = { level: 'cet6', max: 30, deck: '网页生词', auto: false, ready: false };
const MAX_SEEN = 20000;

let dictPromise = null;
const getDict = () => (dictPromise ??= loadDict(chrome.runtime.getURL('data/dict.tsv.gz')).catch((e) => {
  dictPromise = null;
  throw e;
}));

const load = async () => {
  const s = await chrome.storage.local.get({ settings: {}, known: {}, book: {}, seen: {} });
  return { ...s, settings: { ...DEFAULTS, ...s.settings } };
};
const tabKey = (id) => `tab:${id}`;
const getTab = async (id) => (await chrome.storage.session.get(tabKey(id)))[tabKey(id)];
const setTab = (id, value) => chrome.storage.session.set({ [tabKey(id)]: value });

// Every write is read-modify-write, so they run one at a time.
let queue = Promise.resolve();
const inOrder = (fn) => {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
};

async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const send = async (tabId, msg) => {
  const r = await chrome.tabs.sendMessage(tabId, msg, { frameId: 0 });
  if (r?.error) throw new Error(r.error);
  return r;
};

const rarity = (z) => (z < 2 ? '极罕见' : z < 3 ? '罕见' : z < 3.7 ? '少见' : '较常见');
const styleOf = (w) => (w.inBook ? 'book' : w.seen ? 'seen' : 'new');
const paint = (tabId, words) => send(tabId, {
  type: 'show',
  words: words.map((w) => ({
    word: w.word, phonetic: w.phonetic, gloss: w.gloss, surfaces: w.surfaces, style: styleOf(w),
    note: [rarity(w.zipf), ...w.reasons, w.seen ? `之前见过 ${w.seen} 次` : ''].filter(Boolean).join(' · '),
  })),
});

async function run(tabId, { auto = false } = {}) {
  if (!auto) await setTab(tabId, { status: 'busy' });
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  } catch (e) {
    if (auto) return;
    const store = /chrome:|webstore|extensions gallery|cannot be scripted|edge:|about:/i.test(e.message);
    return setTab(tabId, { status: store ? 'blocked' : 'denied' });
  }
  try {
    const [article, dict] = await Promise.all([send(tabId, { type: 'extract' }), getDict()]);
    const { settings, known, book, seen } = await load();
    const pageId = await hash(article.url.split('#')[0]);
    const earlier = (w) => {
      const s = Object.hasOwn(seen, w) ? seen[w] : null;
      return s ? s.n - (s.p === pageId ? 1 : 0) : 0;
    };
    const result = analyze(article.blocks, dict, {
      level: settings.level,
      max: settings.max,
      known: { has: (w) => Object.hasOwn(known, w) },
      book: { has: (w) => Object.hasOwn(book, w) },
      seen: earlier,
    });
    if (auto && (!result.english || result.total < 150)) return;
    if (!result.english) return await setTab(tabId, { status: 'not-english', title: article.title });
    const { painted } = await paint(tabId, result.words);
    await setTab(tabId, {
      status: 'done', title: article.title, url: article.url, total: result.total, candidates: result.candidates,
      painted, words: result.words, level: settings.level,
    });
    await inOrder(() => remember(result.words, pageId));
  } catch (e) {
    console.error('[词雷达]', e);
    if (!auto) await setTab(tabId, { status: 'error', message: String(e?.message ?? e) });
  }
}

async function remember(words, page) {
  const { seen } = await chrome.storage.local.get({ seen: {} });
  const now = Date.now();
  for (const { word } of words) {
    const s = Object.hasOwn(seen, word) ? seen[word] : { n: 0 };
    seen[word] = { n: s.p === page ? s.n : s.n + 1, p: page, t: now };
  }
  const all = Object.entries(seen);
  const kept = all.length > MAX_SEEN ? all.sort((a, b) => b[1].t - a[1].t).slice(0, MAX_SEEN) : all;
  await chrome.storage.local.set({ seen: Object.fromEntries(kept) });
}

/** Applies a change to every open result, so all tabs agree with the word book. */
async function refreshTabs(change) {
  const all = await chrome.storage.session.get(null);
  for (const [key, tab] of Object.entries(all)) {
    if (!key.startsWith('tab:') || tab.status !== 'done') continue;
    const words = change(tab.words);
    if (!words) continue;
    await chrome.storage.session.set({ [key]: { ...tab, words } });
    await paint(Number(key.slice(4)), words).catch(() => {});
  }
}

const actions = {
  async analyze({ tabId }) {
    await run(tabId);
  },

  async focus({ tabId, word }) {
    return send(tabId, { type: 'focus', word });
  },

  async clear({ tabId }) {
    await send(tabId, { type: 'clear' }).catch(() => {});
    await chrome.storage.session.remove(tabKey(tabId));
  },

  known: ({ words }) => inOrder(async () => {
    const { known, book } = await load();
    for (const w of words) {
      known[w] = Date.now();
      delete book[w];
    }
    await chrome.storage.local.set({ known, book });
    const gone = new Set(words);
    await refreshTabs((list) => (list.some((w) => gone.has(w.word)) ? list.filter((w) => !gone.has(w.word)) : null));
  }),

  /** Adds words from the page shown in `tabId`, or from the tab the message came from. */
  book: ({ words, tabId }, sender) => inOrder(async () => {
    const tab = await getTab(tabId ?? sender.tab?.id);
    if (tab?.status !== 'done') return;
    const { book } = await load();
    const wanted = new Set(words);
    for (const w of tab.words) {
      if (!wanted.has(w.word) || Object.hasOwn(book, w.word)) continue;
      const { word, zipf, tags, collins, phonetic, gloss, surface, sentence } = w;
      book[word] = { word, zipf, tags, collins, phonetic, gloss, surface, sentence, title: tab.title, url: tab.url, added: Date.now() };
    }
    await chrome.storage.local.set({ book });
    await refreshTabs((list) => (list.some((w) => wanted.has(w.word)) ? list.map((w) => (wanted.has(w.word) ? { ...w, inBook: true } : w)) : null));
  }),

  unbook: ({ words }) => inOrder(async () => {
    const { book } = await load();
    for (const w of words) delete book[w];
    await chrome.storage.local.set({ book });
    const gone = new Set(words);
    await refreshTabs((list) => (list.some((w) => gone.has(w.word)) ? list.map((w) => (gone.has(w.word) ? { ...w, inBook: false } : w)) : null));
  }),

  settings: ({ patch }) => inOrder(async () => {
    const { settings } = await load();
    await chrome.storage.local.set({ settings: { ...settings, ...patch } });
  }),

  importKnown: ({ text }) => inOrder(async () => {
    const dict = await getDict();
    const { known } = await load();
    let added = 0;
    for (const raw of text.toLowerCase().match(/[a-z]+(?:['-][a-z]+)*/g) ?? []) {
      const lemma = dict.lemma(raw);
      if (lemma && !Object.hasOwn(known, lemma)) {
        known[lemma] = Date.now();
        added++;
      }
    }
    await chrome.storage.local.set({ known });
    return { added };
  }),
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !Object.hasOwn(actions, msg.type)) return;
  Promise.resolve(actions[msg.type](msg, sender)).then(
    (r) => reply(r ?? {}),
    (e) => reply({ error: String(e?.message ?? e) }),
  );
  return true;
});

chrome.action.onClicked.addListener((tab) => {
  // open() has to be called right inside the click, before anything is awaited.
  chrome.sidePanel.open({ windowId: tab.windowId });
  run(tab.id);
});

chrome.tabs.onRemoved.addListener((id) => chrome.storage.session.remove(tabKey(id)));
chrome.tabs.onUpdated.addListener(async (id, info, tab) => {
  if (info.status === 'loading') await chrome.storage.session.remove(tabKey(id));
  if (info.status !== 'complete' || !/^https?:/.test(tab.url ?? '')) return;
  const { settings } = await load();
  if (settings.auto && settings.ready) run(id, { auto: true });
});
