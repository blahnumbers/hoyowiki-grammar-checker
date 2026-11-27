from __future__ import annotations

import json
from pathlib import Path

import openpyxl

PATH = Path(r"D:\Загрузки\Rewards.xlsx")
OUT = Path(__file__).resolve().parent.parent / "data" / "rewards" / "rewards_inspect.json"
OUT.parent.mkdir(parents=True, exist_ok=True)
wb = openpyxl.load_workbook(PATH, data_only=True, read_only=False)

out = {
    "path": str(PATH),
    "sheets": [],
    "defined_names": list(wb.defined_names.keys()) if hasattr(wb.defined_names, "keys") else [],
}
for ws in wb.worksheets:
    sheet = {
        "title": ws.title,
        "max_row": ws.max_row,
        "max_column": ws.max_column,
        "state": ws.sheet_state,
        "merged": [str(rng) for rng in ws.merged_cells.ranges],
        "rows": [],
    }
    for row_index, row in enumerate(ws.iter_rows(min_row=1, max_row=min(ws.max_row or 1, 80), values_only=True), start=1):
        values = ["" if value is None else str(value) for value in row]
        if any(value.strip() for value in values):
            sheet["rows"].append({"row": row_index, "values": values})
    out["sheets"].append(sheet)
wb.close()

OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print("wrote", OUT)
