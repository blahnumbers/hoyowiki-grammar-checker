from __future__ import annotations

from pathlib import Path

import openpyxl

PATH = Path(r"D:\Загрузки\Rewards.xlsx")
OUT = Path(__file__).resolve().parent.parent / "data" / "rewards" / "rewards_dump.txt"
OUT.parent.mkdir(parents=True, exist_ok=True)

wb = openpyxl.load_workbook(PATH, data_only=True)
lines: list[str] = []
for ws in wb.worksheets:
    lines.append("=" * 100)
    lines.append(f"SHEET {ws.title!r} state={ws.sheet_state} rows={ws.max_row} cols={ws.max_column}")
    lines.append("=" * 100)
    for row_index, row in enumerate(ws.iter_rows(values_only=True), start=1):
        cells = []
        for column_index, value in enumerate(row, start=1):
            if value is None:
                continue
            text = str(value).replace("\r", " ").replace("\n", " | ").strip()
            if not text:
                continue
            letter = openpyxl.utils.get_column_letter(column_index)
            cells.append(f"{letter}={text}")
        if cells:
            lines.append(f"{row_index:4d}: " + " || ".join(cells))
    lines.append("")
OUT.write_text("\n".join(lines), encoding="utf-8")
print("wrote", OUT, "lines", len(lines))
