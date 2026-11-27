"""Parse the translation team's check list into JSON.

The workbook lists fixed rewards for specific entries (articles) or for a
specific section of an entry.  The reward semantics differ per sheet:

* Lore                 - localization reward for the Lore / Areas / Event
                         module only (70% of the original reward);
* Game Mechanics       - full reward for the whole article;
* quest sheets         - localization reward (info/objectives) and the
                         dialogue reward, which is usually the one that counts;
* Anecdotes / Stories  - dialogue reward only.

The parser keeps the raw numbers and the sheet it came from, so the reward
calculator can decide how to apply them later.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import openpyxl

SOURCE = Path(r"D:\Загрузки\Wiki Translation Check List .xlsx")
OUTPUT = Path(__file__).resolve().parents[1] / "data" / "translation_checklist.json"

SHEETS = {
    "Lore": {
        "kind": "lore",
        "scope": "module",
        "module_names": ["Лор", "Lore", "Области", "Areas", "Событие", "Event"],
        "localization_share": 0.7,
    },
    "Game Mechanics": {"kind": "game_mechanics", "scope": "article"},
    "Archon Quests": {"kind": "quest", "scope": "dialogue"},
    "World Quests": {"kind": "quest", "scope": "dialogue"},
    "Anecdotes": {"kind": "anecdote", "scope": "dialogue"},
    "Event Quests": {"kind": "quest", "scope": "dialogue"},
    "Story Quests": {"kind": "quest", "scope": "dialogue"},
    "SelenicTribalTsarist Chronicles": {"kind": "quest", "scope": "dialogue"},
}


def as_number(value: Any) -> float | None:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", ".")
    try:
        return float(text)
    except ValueError:
        return None


def as_entry_id(value: Any) -> int | None:
    number = as_number(value)
    if number is None or number <= 0:
        return None
    return int(number)


def main() -> None:
    workbook = openpyxl.load_workbook(SOURCE, data_only=True)
    result: dict[str, Any] = {
        "source": str(SOURCE),
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sheets": {},
        "by_entry": {},
    }

    for sheet_name, meta in SHEETS.items():
        if sheet_name not in workbook.sheetnames:
            continue
        worksheet = workbook[sheet_name]
        rows: list[dict[str, Any]] = []
        group = ""
        header = next(worksheet.iter_rows(min_row=1, max_row=1, values_only=True))

        def column_index(needle: str) -> int:
            for index, cell in enumerate(header):
                if isinstance(cell, str) and needle.lower() in cell.lower():
                    return index
            return -1

        notes_column = column_index("Sources or Notes")
        reward_column = column_index("reward")
        localization_column = column_index("reward for localization")
        dialogue_column = column_index("reward for dialogue")
        # "Reward" must not match "Reward for Localization"/"Reward for Dialogue".
        if reward_column >= 0 and header[reward_column].strip().lower() != "reward":
            reward_column = -1
        additional_column = column_index("additional reward")

        for row in worksheet.iter_rows(min_row=2, values_only=True):
            if not row:
                continue
            name = row[0]
            if name is None or str(name).strip() == "":
                continue
            name = str(name).strip()
            entry_id = as_entry_id(row[1] if len(row) > 1 else None)
            if entry_id is None:
                # A section header such as "Mondstadt" or "Chapter I Act I".
                group = name
                continue

            record = {
                "sheet": sheet_name,
                "kind": meta["kind"],
                "scope": meta["scope"],
                "group": group,
                "name": name,
                "entry_id": entry_id,
            }
            def cell(index: int) -> Any:
                return row[index] if index >= 0 and index < len(row) else None

            if reward_column >= 0:
                record["reward"] = as_number(cell(reward_column))
            if localization_column >= 0:
                record["localization"] = as_number(cell(localization_column))
            if dialogue_column >= 0:
                record["dialogue"] = as_number(cell(dialogue_column))
            if additional_column >= 0:
                record["additional"] = as_number(cell(additional_column))
            notes = cell(notes_column)
            if isinstance(notes, str) and notes.strip():
                record["notes"] = notes.strip()
            rows.append(record)

        result["sheets"][sheet_name] = {"meta": meta, "rows": rows}
        for record in rows:
            result["by_entry"].setdefault(str(record["entry_id"]), []).append(record)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(OUTPUT, OUTPUT.stat().st_size, "bytes")
    for sheet_name, payload in result["sheets"].items():
        print(f"{sheet_name}: {len(payload['rows'])} rows")
    print("unique entries:", len(result["by_entry"]))


if __name__ == "__main__":
    main()
