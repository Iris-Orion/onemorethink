import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { analyze } from '../src/lib/analyze.js';
import { parseDict } from '../src/lib/dict.js';
import { toAnkiText, toCsv, toFullText, toQuizlet, toWordList } from '../src/lib/export.js';
import { normalize, tokens } from '../src/lib/tokenize.js';

const dict = parseDict(gunzipSync(readFileSync(new URL('../public/data/dict.tsv.gz', import.meta.url))).toString());
const opts = (o = {}) => ({ level: 'cet6', max: 30, known: new Set(), seen: () => 0, book: new Set(), ...o });
const FILLER = 'The people in the town went about their work and talked about the news of the day as they always had. ';
const run = (text, o, title = 'A short story') =>
  analyze([{ kind: 'title', text: title }, { kind: 'text', text: FILLER.repeat(4) + text }], dict, opts(o));
const list = (r) => r.words.map((w) => w.word);

test('inflected forms fold into their headword and share its frequency', () => {
  assert.equal(dict.lemma('mitigated'), 'mitigate');
  assert.equal(dict.lemma('overthrew'), 'overthrow');
  assert.equal(dict.lemma('harrowing'), 'harrowing');
  assert.equal(dict.lemma('qwertyzxcv'), null);
  assert.ok(dict.entry('the').zipf > 7);
});

test('rare words are picked, everyday and exam-level words are not', () => {
  const words = list(run('The ephemeral glow mitigated the austere winter, and everyone was happy to abandon the plan.'));
  assert.ok(words.includes('ephemeral'));
  assert.ok(words.includes('mitigate'));
  for (const w of ['winter', 'happy', 'abandon', 'everyone']) assert.ok(!words.includes(w), w);
});

test('a higher level hides words that level already covers', () => {
  const text = 'The ephemeral glow faded.';
  assert.ok(list(run(text)).includes('ephemeral'));
  assert.ok(!list(run(text, { level: 'toefl' })).includes('ephemeral'));
});

test('names, acronyms, typos and identifiers are left out', () => {
  const words = list(run('Then Blake and Mercury met at NATO with recieveed goods from @quixotic and the fooBar_quagmire at www.ephemeral.com.'));
  assert.deepEqual(words, []);
});

test('a word that is also a name counts when the page uses it as a word', () => {
  assert.ok(list(run('They looked at the turnip beside the quagmire.')).includes('quagmire'));
});

test('known words never appear; seen words rank lower; book words always appear', () => {
  const text = 'The ephemeral glow lit the quagmire.';
  assert.ok(!list(run(text, { known: new Set(['quagmire']) })).includes('quagmire'));
  const score = (o) => run(text, o).words.find((w) => w.word === 'quagmire').score;
  assert.ok(score({ seen: (w) => (w === 'quagmire' ? 3 : 0) }) < score());
  assert.ok(list(run('We abandon it.', { book: new Set(['abandon']) })).includes('abandon'));
});

test('title and repetition raise importance', () => {
  const once = run('A quagmire lay near the ephemeral pond.').words;
  const more = run('A quagmire lay near the ephemeral pond. The quagmire grew. No quagmire is good.', {}, 'Into the quagmire').words;
  const s = (ws, w) => ws.find((x) => x.word === w).score;
  assert.ok(s(more, 'quagmire') > s(once, 'quagmire'));
  assert.ok(s(more, 'quagmire') > s(more, 'ephemeral'));
});

test('pages that are not English are reported', () => {
  assert.equal(run('').english, true);
  const fr = "Le projet de loi sur le renseignement massivement approuvé par les députés réunis mardi après-midi dans l'hémicycle pour un vote très attendu.";
  assert.equal(analyze([{ kind: 'text', text: fr }], dict, opts()).english, false);
});

test('tokenizer splits compounds and strips possessives', () => {
  assert.deepEqual([...tokens('war-torn city’s')].map((t) => normalize(t.text)), ['torn', 'city']);
});

test('exports escape page text', () => {
  const e = { word: 'embargo', phonetic: "im'bɑ:gəu", gloss: 'n. 禁运；vt. 禁止', surface: 'embargo', sentence: 'An "embargo" <img src=x onerror=alert(1)>\tnow', title: '=HYPERLINK("x")', url: 'javascript:alert(1)', tags: ['gre'], zipf: 3.3, added: 0 };
  const anki = toAnkiText([e], '我的 牌组');
  assert.ok(anki.startsWith('#separator:Tab\n#html:true\n#notetype:Basic\n'));
  assert.equal(anki.trim().split('\n').at(-1).split('\t').length, 4);
  assert.ok(!anki.includes('<img') && !anki.includes('javascript:'));
  assert.ok(toCsv([e]).includes(`"'=HYPERLINK`));
  const full = toFullText([e, { ...e, tags: [], phonetic: '' }]);
  for (const s of ['共 2 个词', "1. embargo  /im'bɑ:gəu/", '释义：n. 禁运；vt. 禁止', '例句：An "embargo"', '考试：GRE', '2. embargo\r\n']) assert.ok(full.includes(s), s);
  assert.ok(!full.includes('javascript:'));
  assert.equal(toQuizlet([e]).split('\t').length, 2);
  assert.equal(toWordList([e]), 'embargo\n');
});
