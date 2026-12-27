import { TAG_LABELS } from './dict.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const safeUrl = (u) => (/^https?:\/\//i.test(u ?? '') ? u : '');

export function boldInSentence(e) {
  const sentence = esc(oneLine(e.sentence));
  const surface = esc(e.surface || e.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return sentence.replace(new RegExp(`(?<![A-Za-z])${surface}(?![A-Za-z])`), (m) => `<b>${m}</b>`);
}

function source(e) {
  const url = safeUrl(e.url);
  const title = esc(oneLine(e.title) || url);
  return url ? `<a href="${esc(url)}">${title}</a>` : title;
}

export const ankiTags = (e) => ['词雷达', ...e.tags.map((t) => TAG_LABELS[t])];

export const ankiFields = (e) => ({
  Word: esc(e.word),
  Phonetic: e.phonetic ? `/${esc(e.phonetic)}/` : '',
  Meaning: esc(e.gloss).replace(/；(?=(?:[a-z]+\.|\[))/g, '<br>'),
  Sentence: boldInSentence(e),
  Source: source(e),
});

/**
 * Text file for Anki's File > Import. Two plain fields fit any basic note type, whatever it is
 * called in the user's language; the deck column makes Anki create the deck when it is missing.
 */
export function toAnkiText(entries, deck) {
  const cell = (s) => `"${s.replace(/[\t\r\n]+/g, ' ').replace(/"/g, '""')}"`;
  const head = ['#separator:Tab', '#html:true', '#notetype:Basic', '#deck column:3', '#tags column:4'];
  const rows = entries.map((e) => {
    const f = ankiFields(e);
    const back = [f.Phonetic, f.Meaning, `<br>${f.Sentence}`, `<small>${f.Source}</small>`].filter(Boolean).join('<br>');
    return [f.Word, back, deck, ankiTags(e).join(' ')].map(cell).join('\t');
  });
  return [...head, ...rows].join('\n') + '\n';
}

/** Term, tab, definition, one per line: Quizlet's import box and most flashcard sites take this. */
export const toQuizlet = (entries) =>
  entries.map((e) => `${e.word}\t${oneLine([e.phonetic && `/${e.phonetic}/`, e.gloss, e.sentence].filter(Boolean).join(' '))}`).join('\n');

export const toWordList = (entries) => entries.map((e) => e.word).join('\n') + '\n';

/** Everything about each word, laid out for reading. The BOM and CRLF keep Windows Notepad happy. */
export function toFullText(entries) {
  const day = (t) => new Date(t).toLocaleDateString('sv');
  const blocks = entries.map((e, i) => [
    `${i + 1}. ${e.word}${e.phonetic ? `  /${e.phonetic}/` : ''}`,
    `释义：${oneLine(e.gloss)}`,
    e.sentence && `例句：${oneLine(e.sentence)}`,
    `来源：${[oneLine(e.title), safeUrl(e.url)].filter(Boolean).join('  ')}`,
    e.tags.length && `考试：${e.tags.map((t) => TAG_LABELS[t]).join('、')}`,
    `词频：${e.zipf.toFixed(2)}（Zipf，数字越小越罕见）`,
    `加入：${day(e.added)}`,
  ].filter(Boolean).join('\r\n'));
  return '\ufeff' + [`词雷达生词表，共 ${entries.length} 个词`, ...blocks].join('\r\n\r\n') + '\r\n';
}

export function toCsv(entries) {
  const cell = (v) => {
    let s = oneLine(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // page text must not run as a spreadsheet formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = entries.map((e) => [
    e.word, e.phonetic, e.gloss, e.sentence, e.title, safeUrl(e.url),
    e.zipf.toFixed(2), e.tags.map((t) => TAG_LABELS[t]).join(' '), new Date(e.added).toISOString().slice(0, 10),
  ]);
  return '\ufeff' + [['单词', '音标', '释义', '例句', '来源标题', '来源网址', '词频(Zipf)', '考试标签', '加入日期'], ...rows]
    .map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
