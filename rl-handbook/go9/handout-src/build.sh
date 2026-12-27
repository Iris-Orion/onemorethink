#!/bin/sh
# 同一份 handout.md 生成网页和 PDF。需要 pandoc、xelatex 和 Noto CJK 字体
export LC_ALL=C.UTF-8; cd "$(dirname "$0")"
pandoc handout.md -s -o ../handout.html --mathml -N --toc --toc-depth=1 --template=page.html
pandoc handout.md -o ../handout.pdf --pdf-engine=xelatex -N --toc --toc-depth=1 -H pdf-head.tex \
  -V documentclass=ctexart -V classoption=fontset=none -V papersize=a4 -V geometry:margin=26mm -V fontsize=11pt \
  -V CJKmainfont='Noto Serif CJK SC' -V CJKsansfont='Noto Sans CJK SC' -V linestretch=1.25 -V colorlinks -V linkcolor=black -V urlcolor=RedOrange
