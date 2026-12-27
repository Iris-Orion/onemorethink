// Reads the article (title + body, nothing else) the way Obsidian Web Clipper does:
// the page goes through Defuddle, and what survives is the text we work on.
import Defuddle from 'defuddle';

const BLOCKS = new Set(
  ('ADDRESS ARTICLE ASIDE BLOCKQUOTE BODY CAPTION DD DETAILS DIV DL DT FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 ' +
    'HEADER LI MAIN NAV OL P SECTION SUMMARY TABLE TBODY TD TFOOT TH THEAD TR UL').split(' '),
);
const SKIP = 'script,style,noscript,template,textarea,select,button,pre,code,kbd,samp,svg,math,[aria-hidden="true"]';

/** Text nodes grouped by their nearest block-level ancestor, in reading order. */
export function textBlocks(root) {
  const doc = root.ownerDocument;
  const blocks = [];
  const byElement = new Map();
  const skipped = new Map();
  const isSkipped = (el) => {
    if (!skipped.has(el)) skipped.set(el, el.closest(SKIP) !== null);
    return skipped.get(el);
  };
  const walker = doc.createTreeWalker(root, 4 /* SHOW_TEXT */);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent || isSkipped(parent)) continue;
    let el = parent;
    while (el !== root && !BLOCKS.has(el.tagName)) el = el.parentElement;
    let block = byElement.get(el);
    if (!block) {
      if (!node.data.trim()) continue;
      byElement.set(el, (block = { el, nodes: [] }));
      blocks.push(block);
    }
    block.nodes.push(node);
  }
  for (const b of blocks) b.text = b.nodes.map((n) => n.data).join('').replace(/\s+/g, ' ').trim();
  return blocks;
}

/** Letters only, so footnote markers, spacing and quote styles cannot break a match. */
export const squash = (s) => s.toLowerCase().replace(/[^\p{L}]+/gu, '');

// Defuddle reads shadow roots from this attribute; Obsidian Web Clipper stamps them the same way.
const STAMP = 'data-defuddle-shadow';
function stampShadowRoots(doc) {
  const stamped = [];
  for (const el of doc.querySelectorAll('*')) {
    if (el.id === 'word-radar-tip' || el.hasAttribute(STAMP)) continue;
    const html = el.shadowRoot?.innerHTML;
    if (html) {
      el.setAttribute(STAMP, html);
      stamped.push(el);
    }
  }
  return () => stamped.forEach((el) => el.removeAttribute(STAMP));
}

export function extractArticle(doc) {
  const unstamp = stampShadowRoots(doc);
  let parsed;
  try {
    // parse(), not parseAsync(): the async path may ask third-party APIs for content.
    parsed = new Defuddle(doc, { url: doc.URL }).parse();
  } finally {
    unstamp();
  }
  const content = new DOMParser().parseFromString(parsed.content || '', 'text/html');
  // Defuddle collects references here; they are not the prose.
  content.querySelectorAll('#footnotes, [role="doc-endnotes"]').forEach((n) => n.remove());
  const title = (parsed.title || doc.title || '').trim();
  const blocks = [];
  if (title) blocks.push({ kind: 'title', text: title });
  for (const b of textBlocks(content.body)) {
    const heading = b.el.closest('h1,h2,h3,h4,h5,h6');
    if (heading && squash(b.text) === squash(title)) continue;
    blocks.push({ kind: heading ? 'heading' : 'text', text: b.text });
  }
  return { title, blocks };
}

/**
 * Defuddle works on a copy of the page, so find the live text nodes its output came from.
 * Long blocks are matched by text; short ones ("Overview") also have to sit inside the
 * container that holds the long matches, which keeps menus and sidebars out.
 */
export function locateArticle(doc, { title, blocks }) {
  const body = blocks.filter((b) => b.kind !== 'title').map((b) => squash(b.text)).filter(Boolean);
  const exact = new Set(body);
  const all = body.join('\n');
  const live = textBlocks(doc.body).map((b) => ({ ...b, key: squash(b.text) })).filter((b) => b.key);

  const nodes = new Set();
  const matched = new Set();
  let weight = 0;
  for (const b of live) {
    if (b.key.length >= 30 && all.includes(b.key)) {
      matched.add(b);
      weight += b.key.length;
    }
  }
  let root = null;
  if (matched.size) {
    const share = new Map();
    for (const b of matched) {
      for (let el = b.el; el; el = el.parentElement) share.set(el, (share.get(el) ?? 0) + b.key.length);
    }
    const biggest = [...matched].reduce((a, b) => (b.key.length > a.key.length ? b : a));
    root = biggest.el;
    while (root.parentElement && share.get(root) < weight * 0.9) root = root.parentElement;
    // A single paragraph is no container; its parent is.
    if (matched.size === 1 && root.parentElement) root = root.parentElement;
  }
  for (const b of live) {
    if (matched.has(b) || (root?.contains(b.el) && exact.has(b.key))) {
      b.nodes.forEach((n) => nodes.add(n));
    } else if (root?.contains(b.el)) {
      // Part of the block was dropped, or the article was split differently.
      for (const n of b.nodes) {
        const key = squash(n.data);
        if (key.length >= 20 && all.includes(key)) nodes.add(n);
      }
    }
  }

  const titleKey = squash(title);
  if (titleKey) {
    const headings = live.filter((b) => b.el.closest('h1,h2'));
    const own = headings.find((b) => b.key === titleKey) ??
      headings.find((b) => b.key.length >= 12 && (titleKey.includes(b.key) || b.key.includes(titleKey)));
    own?.nodes.forEach((n) => nodes.add(n));
  }
  return [...nodes].filter((n) => n.isConnected);
}
