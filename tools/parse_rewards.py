from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.utils import get_column_letter

PATH = Path(r"D:\Загрузки\Rewards.xlsx")
OUT = Path(__file__).resolve().parent.parent / "data" / "rewards" / "rewards_rules.json"
OUT.parent.mkdir(parents=True, exist_ok=True)


def clean(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    return "\n".join(line.strip() for line in text.split("\n") if line.strip()).strip()


def load_sheet(ws) -> list[list[str]]:
    grid = [["" for _ in range(ws.max_column)] for _ in range(ws.max_row)]
    for row in ws.iter_rows():
        for cell in row:
            if cell.value is not None:
                grid[cell.row - 1][cell.column - 1] = clean(cell.value)
    for merged in ws.merged_cells.ranges:
        value = clean(ws.cell(merged.min_row, merged.min_col).value)
        if not value:
            continue
        for r in range(merged.min_row, merged.max_row + 1):
            for c in range(merged.min_col, merged.max_col + 1):
                if not grid[r - 1][c - 1]:
                    grid[r - 1][c - 1] = value
    return grid


def parse_sheet(ws) -> dict[str, Any]:
    grid = load_sheet(ws)
    tables: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    last_category = ""
    last_subcategory = ""
    last_heading = ""

    for index, row in enumerate(grid, start=1):
        values = [cell for cell in row]
        non_empty = [cell for cell in values if cell]
        if not non_empty:
            continue

        first = values[0] if values else ""
        if first.startswith(("Article", "The following", "Attention", "Note", "Q:", "Q&A")):
            current = None
            last_category = ""
            last_subcategory = ""
            last_heading = first.split("\n")[0]
            continue

        header_like = any(cell.casefold() == "categories" for cell in values[:6])
        if not header_like and any(
            cell.casefold() in {"date", "update content"} for cell in values[:4]
        ):
            current = None
            continue
        if header_like:
            lowered = [cell.casefold() for cell in values[:6]]
            category_idx = next((i for i, cell in enumerate(lowered) if cell == "categories"), 1)
            subcategory_idx = next((i for i, cell in enumerate(lowered) if cell == "subcategories"), None)
            section_idx = next((i for i, cell in enumerate(lowered) if cell == "sections"), 2)
            reward_idx = next(
                (
                    i
                    for i, cell in enumerate(lowered)
                    if "reward" in cell and "localisation" not in cell and "localization" not in cell
                ),
                None,
            )
            localization_idx = next(
                (
                    i
                    for i, cell in enumerate(lowered)
                    if "localisation" in cell or "localization" in cell
                ),
                None,
            )
            current = {
                "header_row": index,
                "heading": last_heading,
                "columns": values[:6],
                "category_idx": category_idx,
                "subcategory_idx": subcategory_idx,
                "section_idx": section_idx,
                "reward_idx": reward_idx,
                "localization_idx": localization_idx,
                "rules": [],
            }
            tables.append(current)
            last_category = ""
            last_subcategory = ""
            continue

        if current is None:
            continue

        def cell_at(idx: int | None) -> str:
            return values[idx] if idx is not None and idx < len(values) else ""

        category = cell_at(current["category_idx"])
        subcategory = cell_at(current["subcategory_idx"])
        section = cell_at(current["section_idx"])
        reward = cell_at(current["reward_idx"])
        localization = cell_at(current["localization_idx"])
        if not section and not reward:
            continue
        if category and not category.casefold().startswith(("categories", "sections", "reward")):
            last_category = category
        if subcategory and subcategory.casefold() not in {"subcategories", "sections"}:
            last_subcategory = subcategory
        current["rules"].append(
            {
                "row": index,
                "category": category or last_category,
                "subcategory": subcategory or last_subcategory,
                "section": section,
                "reward": reward,
                "localization": localization,
            }
        )

    # Drop header-only tables and de-duplicate categories filled from merges.
    for table in tables:
        table["rules"] = [
            rule for rule in table["rules"]
            if rule["section"] and not rule["section"].casefold().startswith("sections")
        ]
    tables = [table for table in tables if table["rules"]]

    categories: Counter[str] = Counter()
    with_localization = 0
    for table in tables:
        for rule in table["rules"]:
            categories[rule["category"].split("\n")[0]] += 1
            if rule["localization"] and rule["localization"] not in {"-", "–", "—"}:
                with_localization += 1
    return {
        "title": ws.title,
        "state": ws.sheet_state,
        "tables": tables,
        "stats": {
            "tables": len(tables),
            "rules": sum(len(table["rules"]) for table in tables),
            "with_localization": with_localization,
            "categories": dict(categories.most_common()),
        },
    }


wb = openpyxl.load_workbook(PATH, data_only=True)
result = {
    "path": str(PATH),
    "sheets": [parse_sheet(ws) for ws in wb.worksheets],
}
wb.close()

OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
print("wrote", OUT)
for sheet in result["sheets"]:
    print(sheet["title"], sheet["state"], sheet["stats"])
