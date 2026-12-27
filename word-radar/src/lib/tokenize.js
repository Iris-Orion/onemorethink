// One tokenizer for both scoring and highlighting, so the two always agree.
const WORD_RE = /[A-Za-z\u00C0-\u024F]+(?:['’\-‑][A-Za-z\u00C0-\u024F]+)*/g;

/** Yields {text, start, end}. Compounds the lexicon does not list are split at hyphens. */
export function* tokens(text, hasWord = () => false) {
  for (const m of text.matchAll(WORD_RE)) {
    // Letters glued to digits, @, #, /, _ or a dot are identifiers, handles or URLs.
    const before = text[m.index - 1] ?? ' ';
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 2);
    if (/[\d@#/_\\]/.test(before) || /^(?:[\d@/_\\]|\.[a-z])/i.test(after)) continue;
    if (before === '.' && /[A-Za-z0-9]/.test(text[m.index - 2] ?? ' ')) continue;
    const word = m[0];
    if (!/[-‑]/.test(word) || hasWord(normalize(word))) {
      yield { text: word, start: m.index, end: m.index + word.length };
      continue;
    }
    let at = m.index;
    for (const part of word.split(/[-‑]/)) {
      // Short pieces of a compound (add-ons, en-masse) are not words to learn.
      if (part.length > 3) yield { text: part, start: at, end: at + part.length };
      at += part.length + 1;
    }
  }
}

export function normalize(word) {
  return word.toLowerCase().replace(/’/g, "'").replace(/‑/g, '-').replace(/'s$/, '');
}
