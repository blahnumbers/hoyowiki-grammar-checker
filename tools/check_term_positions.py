from __future__ import annotations

import html
import re
from pathlib import Path

import openpyxl

XLSX = Path(r"C:\Users\annia\Downloads\Telegram Desktop\1.0-7.0 Texts EN-RU.xlsx")
TAG = re.compile(r"<[^>]{0,200}>")
PH = re.compile(r"\{[^{}]{0,200}\}|\[[^\[\]]{0,200}\]")
WS = re.compile(r"\s+")


def clean(value):
    if value is None:
        return ""
    text = html.unescape(str(value)).replace("\\n", "\n")
    text = TAG.sub(" ", text)
    text = PH.sub(" ", text)
    return WS.sub(" ", text).strip()


terms = ["Fragile Resin", "Condensed Resin", "Transient Resin", "Acquaint Fate",
         "Intertwined Fate", "Primogem", "Original Resin", "Battle Pass",
         "Serenitea Pot", "Adventure Rank", "Spiral Abyss", "Story Quest",
         "Hangout Event", "Genius Invokation TCG", "Elemental Burst"]

wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
ws = wb.active
hits = {t: [] for t in terms}
for idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
    en = clean(row[0])
    ru = clean(row[1])
    if not en or not ru:
        continue
    for t in terms:
        if t.lower() in en.lower() and len(hits[t]) < 400:
            hits[t].append((idx, en[:160], ru[:200]))
wb.close()

for t in terms:
    print("\n###", t, len(hits[t]))
    for idx, en, ru in hits[t][:6]:
        print("  first", idx, "|", ru)
    for idx, en, ru in hits[t][-6:]:
        print("  last ", idx, "|", ru)
