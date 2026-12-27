// Offline lexicon: wordfreq frequencies + ECDICT glosses, built by scripts/build_data.py.
export const TAGS = ['zk', 'gk', 'cet4', 'cet6', 'ky', 'ielts', 'toefl', 'gre'];
export const TAG_LABELS = {
  zk: '中考', gk: '高考', cet4: '四级', cet6: '六级', ky: '考研', ielts: '雅思', toefl: '托福', gre: 'GRE',
};

export function parseDict(tsv) {
  const heads = new Map();
  const forms = new Map();
  for (const line of tsv.split('\n')) {
    const f = line.split('\t');
    if (f.length === 2) forms.set(f[0], f[1].slice(1));
    else if (f.length === 6) heads.set(f[0], line);
  }
  return new Dict(heads, forms);
}

export class Dict {
  constructor(heads, forms) {
    this.heads = heads;
    this.forms = forms;
  }

  /** Headword for a lower-case surface form, or null when the word is not in the lexicon. */
  lemma(word) {
    if (this.heads.has(word)) return word;
    return this.forms.get(word) ?? null;
  }

  entry(lemma) {
    const line = this.heads.get(lemma);
    if (!line) return null;
    const [word, zipf, bits, collins, phonetic, gloss] = line.split('\t');
    return {
      word,
      zipf: zipf / 100,
      tags: TAGS.filter((_, i) => bits & (1 << i)),
      collins: Number(collins),
      phonetic: phonetic.replace(/ә/g, 'ə').replace(/\^/g, 'g'), // ECDICT writes ə in Cyrillic and ɡ as ^
      gloss,
    };
  }
}

export async function loadDict(url) {
  const res = await fetch(url);
  const text = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).text();
  return parseDict(text);
}
