import { normalize, tokens } from './tokenize.js';

/**
 * What a reader of each level is assumed to know already: every word on that exam's
 * list, and every word at least as frequent as `zipf` (wordfreq's scale: 3 = once per
 * million words, 6 = once per thousand).
 */
export const LEVELS = {
  gk: { label: '高考', zipf: 4.3, tags: ['zk', 'gk'] },
  cet4: { label: '四级', zipf: 4.0, tags: ['zk', 'gk', 'cet4'] },
  cet6: { label: '六级 / 考研', zipf: 3.7, tags: ['zk', 'gk', 'cet4', 'cet6', 'ky'] },
  toefl: { label: '雅思 / 托福', zipf: 3.4, tags: ['zk', 'gk', 'cet4', 'cet6', 'ky', 'ielts', 'toefl'] },
  gre: { label: 'GRE', zipf: 2.9, tags: ['zk', 'gk', 'cet4', 'cet6', 'ky', 'ielts', 'toefl', 'gre'] },
};

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const NAME_GLOSS = /^abbr|人名|男子名|女子名|姓氏|地名|商标|（[^）]*(?:作家|城市|首都|河流|州名)[^）]*）|\([^)]*(?:作家|城市|首都|河流|州名)[^)]*\)/;

function sentences(text) {
  if (!sentences.seg) sentences.seg = new Intl.Segmenter('en', { granularity: 'sentence' });
  return [...sentences.seg.segment(text)].map((s) => ({ start: s.index, text: s.segment }));
}

/** "quietly", "unripe", "boldness": the meaning is plain to anyone who knows the base word. */
export function transparentBase(word, dict, isKnown) {
  const tries = [];
  if (word.endsWith('ily')) tries.push(word.slice(0, -3) + 'y');
  if (word.endsWith('ly')) tries.push(word.slice(0, -2), word.slice(0, -1) + 'e');
  if (word.endsWith('iness')) tries.push(word.slice(0, -5) + 'y');
  if (word.endsWith('ness')) tries.push(word.slice(0, -4));
  if (/^(un|non)/.test(word)) tries.push(word.replace(/^(un|non)-?/, ''));
  return tries.find((b) => b.length > 3 && dict.entry(b) && isKnown(dict.entry(b))) ?? null;
}

/**
 * blocks: [{ text, kind: 'title' | 'heading' | 'text' }] in reading order.
 * opts:   { level, max, known: has(lemma), seen: lemma -> earlier pages, book: has(lemma) }
 */
export function analyze(blocks, dict, opts) {
  const level = LEVELS[opts.level] ?? LEVELS.cet6;
  const assumedKnown = (e) => {
    if (e.tags.some((t) => level.tags.includes(t))) return true;
    // On a harder exam's list only: common enough to meet, but not yet taught at this level.
    return e.zipf >= level.zipf + (e.tags.length ? 0.25 : 0);
  };
  const has = (w) => dict.lemma(w) !== null;
  const found = new Map();
  let total = 0;
  let recognized = 0;

  blocks.forEach((block, blockIndex) => {
    for (const s of sentences(block.text)) {
      let first = true;
      const words = [...tokens(s.text, has)];
      const capitals = words.filter((w) => /^[A-Z]/.test(w.text)).length;
      // Headline Case says nothing about whether a word is a name.
      const titleCase = words.length > 1 && capitals / words.length > 0.6;
      for (const t of words) {
        total++;
        const surface = normalize(t.text);
        const lemma = dict.lemma(surface);
        const atStart = first;
        first = false;
        if (!lemma) continue;
        recognized++;
        let w = found.get(lemma);
        if (!w) {
          found.set(lemma, (w = { lemma, count: 0, lower: 0, name: 0, acronym: 0, blocks: new Set(), surfaces: new Set(), kinds: new Set(), first: total, uses: [] }));
        }
        w.count++;
        w.blocks.add(blockIndex);
        w.surfaces.add(surface);
        w.kinds.add(block.kind);
        if (/^[^A-Z]+$/.test(t.text)) w.lower++;
        else if (/^[A-Z]{2,}$/.test(t.text) && !titleCase) w.acronym++;
        else if (!atStart && !titleCase) w.name++;
        w.uses.push({ sentence: s.text.trim().replace(/\s+/g, ' '), surface: t.text, kind: block.kind });
      }
    }
  });

  const english = total >= 20 && recognized / total >= 0.5;
  const words = [];
  for (const w of found.values()) {
    const e = dict.entry(w.lemma);
    const inBook = opts.book.has(w.lemma);
    if (w.lemma.length < 3 || opts.known.has(w.lemma)) continue;
    if (w.lower === 0 && (w.name || w.acronym)) continue;
    if (w.lower < w.name) continue;
    // Only ever seen at the start of a sentence or in a headline: could be a name, so ask for proof.
    if (w.lower === 0 && !e.tags.length && !e.collins) continue;
    if (!inBook && (assumedKnown(e) || NAME_GLOSS.test(e.gloss))) continue;

    const seen = opts.seen(w.lemma);
    const base = transparentBase(w.lemma, dict, assumedKnown);
    // How much this article leans on the word.
    const salience =
      0.5 * clamp(Math.log2(1 + w.count) / 3) +
      0.25 * (w.kinds.has('title') ? 1 : w.kinds.has('heading') ? 0.6 : 0) +
      0.15 * clamp((w.blocks.size - 1) / 3) +
      0.1 * (w.first <= Math.max(60, total * 0.15) ? 1 : 0);
    // How over-represented it is here compared with ordinary English.
    const ratio = Math.log10(w.count / Math.max(total, 200)) - (Math.max(e.zipf, 1) - 9);
    const keyness = clamp((ratio - 1) / 3);
    // How likely it is to pay off elsewhere; the most obscure words score low here.
    const value =
      (e.tags.length ? 0.45 + 0.05 * Math.min(e.tags.length, 3) : 0) +
      0.05 * Math.min(e.collins, 2) +
      0.3 * clamp((e.zipf - 1) / 1.5);
    let score = 0.4 * salience + 0.25 * keyness + 0.35 * value;
    if (base) score *= 0.6;
    score *= Math.max(0.6, 0.9 ** seen);

    const reasons = [];
    if (w.kinds.has('title')) reasons.push('标题词');
    else if (w.kinds.has('heading')) reasons.push('小标题词');
    if (w.count > 1) reasons.push(`文中 ${w.count} 次`);
    if (base) reasons.push(`由 ${base} 派生`);
    const use = w.uses.find((u) => u.kind === 'text' && u.sentence.length >= 40 && u.sentence.length <= 320) ??
      w.uses.find((u) => u.kind === 'text') ?? w.uses[0];
    words.push({
      ...e,
      score: Math.round(score * 100),
      count: w.count,
      order: w.first,
      surfaces: [...w.surfaces],
      surface: use.surface,
      sentence: use.sentence.length > 400 ? clip(use.sentence, use.surface) : use.sentence,
      reasons,
      seen,
      inBook,
    });
  }

  words.sort((a, b) => b.score - a.score || a.order - b.order);
  // Keep the page readable: a cap from settings, and never more than one word in fifteen.
  const limit = Math.min(opts.max, Math.max(5, Math.floor(total / 15)));
  const fresh = words.filter((w) => !w.inBook).slice(0, limit);
  const picked = words.filter((w) => w.inBook).concat(fresh).sort((a, b) => b.score - a.score || a.order - b.order);
  return { english, total, candidates: words.length, words: picked };
}

function clip(sentence, surface) {
  const at = Math.max(0, sentence.indexOf(surface));
  const from = Math.max(0, at - 180);
  return (from ? '… ' : '') + sentence.slice(from, at + 180).trim() + ' …';
}
