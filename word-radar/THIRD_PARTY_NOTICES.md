# 第三方数据与代码

`data/dict.tsv.gz` 由下面两份数据合并、筛选而成，按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 提供。

## wordfreq（词频）

wordfreq, Copyright 2022 Robyn Speer. 代码为 Apache License 2.0，数据可按 CC BY-SA 4.0 再分发。
<https://github.com/rspeer/wordfreq>

本项目读取其英文 large 词表，把同一个词的各种词形的频率相加。wordfreq 的数据来源包括：

- Google Books Ngrams <http://books.google.com/ngrams>
- The Leeds Internet Corpus, University of Leeds Centre for Translation Studies
- Wikipedia <http://www.wikipedia.org>
- ParaCrawl <https://paracrawl.eu>
- OPUS OpenSubtitles 2018 <http://opus.nlpl.eu/OpenSubtitles.php>，源自 <http://www.opensubtitles.org/>
- SUBTLEX 词表（SUBTLEX-US、SUBTLEX-UK 等），作者 Marc Brysbaert 等，可免费获取：
  <http://crr.ugent.be/programs-data/subtitle-frequencies>
- Twitter 流式 API 的词频统计

完整说明见 <https://github.com/rspeer/wordfreq/blob/master/NOTICE.md>。

## ECDICT（音标、中文释义、考试标签、词形）

MIT License, Copyright (c) 2025 Linwei. <https://github.com/skywind3000/ECDICT>

## Defuddle（正文提取）

MIT License, Copyright (c) 2025 Steph Ango (@kepano). <https://github.com/kepano/defuddle>

Obsidian Web Clipper 使用的正文提取引擎，打包在 `content.js` 里。

## Obsidian Web Clipper

MIT License, Copyright (c) 2024 Obsidian. <https://github.com/obsidianmd/obsidian-clipper>

本项目参照了它调用 Defuddle 的方式和读取 Shadow DOM 的做法。

## MIT License 全文

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
