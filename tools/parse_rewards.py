from __future__ import annotations

import argparse
import json
import posixpath
import re
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.utils import get_column_letter

OUT = Path(__file__).resolve().parent.parent / "data" / "rewards" / "rewards_rules.json"

NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS_PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
NS_THREADED = "http://schemas.microsoft.com/office/spreadsheetml/2018/threadedcomments"
REL_THREADED = "http://schemas.microsoft.com/office/2017/10/relationships/threadedComment"


def _resolve(base_dir: str, target: str) -> str:
    """Resolve a relationship target against the folder of the source part."""
    if target.startswith("/"):
        return target.lstrip("/")
    return posixpath.normpath(posixpath.join(base_dir, target))


def _read_rels(zf: zipfile.ZipFile, rels_name: str) -> list[dict[str, str]]:
    if rels_name not in zf.namelist():
        return []
    root = ET.fromstring(zf.read(rels_name))
    return [dict(rel.attrib) for rel in root.iter(f"{{{NS_PKG_REL}}}Relationship")]


def read_threaded_comments(path: Path) -> dict[str, list[dict[str, str]]]:
    """Return {sheet name: [{"cell", "text", ...}]} from Excel threaded comments.

    openpyxl only exposes the truncated legacy copy of a comment, so the full
    text is read straight from xl/threadedComments/*.xml. Files are mapped to
    sheets through workbook.xml, its rels and each sheet's rels (no assumptions
    about file numbering). The workbook is only parsed, never executed.
    """
    result: dict[str, list[dict[str, str]]] = {}
    with zipfile.ZipFile(path) as zf:
        workbook = ET.fromstring(zf.read("xl/workbook.xml"))
        wb_targets = {
            rel["Id"]: _resolve("xl", rel["Target"])
            for rel in _read_rels(zf, "xl/_rels/workbook.xml.rels")
        }
        for sheet in workbook.iter(f"{{{NS_MAIN}}}sheet"):
            name = sheet.attrib["name"]
            sheet_part = wb_targets.get(sheet.attrib.get(f"{{{NS_REL}}}id", ""))
            if not sheet_part:
                continue
            rels_name = posixpath.join(
                posixpath.dirname(sheet_part), "_rels", posixpath.basename(sheet_part) + ".rels"
            )
            comments: list[dict[str, str]] = []
            for rel in _read_rels(zf, rels_name):
                if rel.get("Type") != REL_THREADED:
                    continue
                part = _resolve(posixpath.dirname(sheet_part), rel["Target"])
                if part not in zf.namelist():
                    continue
                root = ET.fromstring(zf.read(part))
                for node in root.iter(f"{{{NS_THREADED}}}threadedComment"):
                    text_node = node.find(f"{{{NS_THREADED}}}text")
                    text = clean(text_node.text if text_node is not None else "")
                    # The repository is public: do not copy links to the
                    # team's internal documents.
                    text = re.sub(r"https?://\S+", "[link removed]", text)
                    item = {"cell": node.attrib.get("ref", ""), "text": text}
                    if node.attrib.get("parentId"):
                        item["reply"] = "true"
                    comments.append(item)
            result[name] = comments
    return result


def split_cell(ref: str) -> tuple[int, int]:
    """'E56' -> (row 56, zero-based column 4)."""
    match = re.fullmatch(r"([A-Za-z]+)(\d+)", ref)
    if not match:
        return 0, -1
    col = 0
    for ch in match.group(1).upper():
        col = col * 26 + ord(ch) - 64
    return int(match.group(2)), col - 1


def attach_comments(sheet: dict[str, Any], comments: list[dict[str, str]]) -> None:
    by_row: dict[int, dict[str, Any]] = {}
    for table in sheet["tables"]:
        for rule in table["rules"]:
            by_row[rule["row"]] = {"rule": rule, "table": table}
    unattached: list[dict[str, str]] = []
    for comment in comments:
        row, col = split_cell(comment["cell"])
        hit = by_row.get(row)
        if not hit:
            unattached.append(comment)
            continue
        table = hit["table"]
        column = "other"
        for key, label in (
            ("category_idx", "category"),
            ("subcategory_idx", "subcategory"),
            ("section_idx", "section"),
            ("reward_idx", "reward"),
            ("localization_idx", "localization"),
        ):
            if table.get(key) == col:
                column = label
                break
        entry = {"cell": comment["cell"], "column": column, "text": comment["text"]}
        hit["rule"].setdefault("comments", []).append(entry)
    sheet["unattached_comments"] = unattached
    sheet["stats"]["comments"] = len(comments)
    sheet["stats"]["comments_attached"] = len(comments) - len(unattached)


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


def main() -> None:
    parser = argparse.ArgumentParser(description="Parse the HoYoWiki Rewards spreadsheet into JSON.")
    parser.add_argument("xlsx", type=Path, help="path to the Rewards .xlsx file")
    parser.add_argument("--out", type=Path, default=OUT, help="output JSON (default: %(default)s)")
    args = parser.parse_args()
    path: Path = args.xlsx.expanduser()
    if not path.is_file():
        parser.error(f"file not found: {path}")

    wb = openpyxl.load_workbook(path, data_only=True)
    sheets = [parse_sheet(ws) for ws in wb.worksheets]
    wb.close()
    threaded = read_threaded_comments(path)
    for sheet in sheets:
        attach_comments(sheet, threaded.get(sheet["title"], []))
    result = {"path": path.name, "sheets": sheets}

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print("wrote", args.out)
    for sheet in result["sheets"]:
        print(sheet["title"], sheet["state"], sheet["stats"])


if __name__ == "__main__":
    main()
