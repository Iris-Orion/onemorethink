// Direct sync through the AnkiConnect add-on (code 2055492159), which listens on this machine only.
import { ankiFields, ankiTags } from './export.js';

export const ANKI_URL = 'http://127.0.0.1:8765';
export const MODEL = '词雷达';
const FIELDS = ['Word', 'Phonetic', 'Meaning', 'Sentence', 'Source'];

async function call(action, params = {}, url = ANKI_URL) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', body: JSON.stringify({ action, version: 6, params }) });
  } catch {
    throw new Error('连接不到 Anki。请先打开 Anki 桌面版，并确认已安装 AnkiConnect 插件（代码 2055492159）。');
  }
  if (!res.ok) throw new Error(`AnkiConnect 返回了 HTTP ${res.status}`);
  const { result, error } = await res.json();
  if (error) throw new Error(`AnkiConnect：${error}`);
  return result;
}

export async function syncToAnki(entries, deck, url = ANKI_URL) {
  const rpc = (action, params) => call(action, params, url);
  const { permission } = await rpc('requestPermission');
  if (permission !== 'granted') throw new Error('Anki 没有允许此插件访问。请重试，并在 Anki 弹出的窗口里点“是”。');
  await rpc('createDeck', { deck });
  if (!(await rpc('modelNames')).includes(MODEL)) {
    await rpc('createModel', {
      modelName: MODEL,
      inOrderFields: FIELDS,
      css: `.card{font:20px/1.6 system-ui,sans-serif;text-align:center;padding:16px}
.w{font-size:34px;font-weight:700}.p,.src{color:#777;font-size:16px}.s{margin-top:14px;text-align:left}.s b{color:#c56a00}.m{margin:12px 0}`,
      cardTemplates: [{
        Name: '认词',
        Front: '<div class="w">{{Word}}</div><div class="s">{{Sentence}}</div>',
        Back: '{{FrontSide}}<hr id="answer"><div class="p">{{Phonetic}}</div><div class="m">{{Meaning}}</div><div class="src">{{Source}}</div>',
      }],
    });
  }
  const notes = entries.map((e) => ({
    deckName: deck,
    modelName: MODEL,
    fields: ankiFields(e),
    tags: ankiTags(e),
    options: { allowDuplicate: false },
  }));
  // addNotes may reject a whole batch over one duplicate, so filter first.
  const ok = await rpc('canAddNotes', { notes });
  const fresh = notes.filter((_, i) => ok[i]);
  const ids = fresh.length ? await rpc('addNotes', { notes: fresh }) : [];
  const added = ids.filter(Boolean).length;
  return { added, skipped: entries.length - added };
}
