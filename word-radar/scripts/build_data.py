#!/usr/bin/env python3
"""Build public/data/dict.tsv.gz from wordfreq's English list and ECDICT.

usage: python scripts/build_data.py <wordfreq checkout> <ecdict.csv>
needs: pip install msgpack

Output is one record per line, tab separated:
  word  zipf*100  tag-bits  collins  phonetic  translation   (a headword)
  form  >headword                                            (an inflected form)
A headword's zipf is the combined frequency of the word and its inflected forms.
"""
import collections
import csv
import gzip
import math
import pathlib
import re
import sys

import msgpack

TAGS = ["zk", "gk", "cet4", "cet6", "ky", "ielts", "toefl", "gre"]
WORD = re.compile(r"[a-z]+(?:[-'][a-z]+)*\Z")
MAX_GLOSS = 110


def load_wordfreq(root):
    """word -> frequency. Bucket i of a cBpack file holds words of 10^(-i/100)."""
    path = pathlib.Path(root) / "wordfreq/data/large_en.msgpack.gz"
    with gzip.open(path, "rb") as f:
        header, *buckets = msgpack.load(f, raw=False)
    assert header == {"format": "cB", "version": 1}, header
    return {w: 10 ** (-i / 100) for i, bucket in enumerate(buckets) for w in bucket}


def gloss(text):
    lines = [re.sub(r"\s+", " ", x).strip() for x in text.replace("\\n", "\n").split("\n")]
    lines = [x for x in lines if x and not x.startswith("[网络]")]
    # Subject-specific senses such as "[医] ..." only matter when nothing else is there.
    general = [x for x in lines if not x.startswith("[")] or lines
    out = ""
    for line in general:
        joined = f"{out}；{line}" if out else line
        if len(joined) > MAX_GLOSS:
            if not out:
                out = line[:MAX_GLOSS].rstrip(",， ") + "…"
            break
        out = joined
    return out


def main(wordfreq_root, ecdict):
    freq = load_wordfreq(wordfreq_root)
    csv.field_size_limit(10**9)
    rows, lemma_of, listed = {}, {}, {}
    with open(ecdict, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            w = r["word"]
            if len(w) < 2 or not WORD.match(w):
                continue
            tags = r["tag"].split()
            # wordfreq splits at hyphens, so it cannot say how rare "time-consuming" is.
            if w not in freq and (not tags or "-" in w):
                continue
            exchange = dict(x.split(":", 1) for x in r["exchange"].split("/") if ":" in x)
            base = exchange.get("0", "")
            if base and base != w and WORD.match(base):
                lemma_of[w] = base
            for kind, form in exchange.items():
                if kind in "dpi3srt" and form != w:
                    listed.setdefault(form, w)
            rows[w] = {
                "bits": sum(1 << TAGS.index(t) for t in set(tags) if t in TAGS),
                "collins": int(r["collins"] or 0),
                "phonetic": r["phonetic"].strip().replace("\t", " "),
                "gloss": gloss(r["translation"]),
            }

    # Some inflections are only described in words, e.g. "overthrow的过去式".
    for w, r in rows.items():
        m = re.match(r"(?:[a-z]+\. ?)?([a-z]+) ?的(?:过去|现在分词|复数|第三人称|名词复数)", r["gloss"])
        if m and m[1] != w and m[1] in rows:
            lemma_of.setdefault(w, m[1])

    # An inflected form keeps its own entry when dictionaries treat it as a word in
    # its own right ("harrowing", "criteria"); otherwise it folds into its headword.
    forms = {}
    for w, base in lemma_of.items():
        if not (rows[w]["bits"] or rows[w]["collins"]):
            forms[w] = base
    for form, base in listed.items():
        if form not in rows and form in freq and WORD.match(form):
            forms[form] = base
    for w in list(forms):
        base, hops = forms[w], 0
        while base in forms and hops < 5:
            base, hops = forms[base], hops + 1
        if base in rows and base not in forms and rows[base]["gloss"]:
            forms[w] = base
        else:
            del forms[w]

    total = collections.Counter()
    for w in rows:
        if w not in forms:
            total[w] += freq.get(w, 0)
    for w, base in forms.items():
        total[base] += freq.get(w, 0)

    lines = []
    for w in sorted(total):
        r = rows.get(w)
        if not r or not r["gloss"]:
            continue
        zipf = round(100 * (math.log10(total[w]) + 9)) if total[w] else 0
        lines.append("\t".join([w, str(zipf), str(r["bits"]), str(r["collins"]), r["phonetic"], r["gloss"]]))
    heads = len(lines)
    lines += [f"{w}\t>{b}" for w, b in sorted(forms.items())]
    out = pathlib.Path(__file__).resolve().parent.parent / "public/data/dict.tsv.gz"
    with open(out, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", compresslevel=9, mtime=0, filename="") as z:
        z.write("\n".join(lines).encode())
    print(f"{heads} headwords, {len(forms)} forms, {out.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main(*sys.argv[1:])
