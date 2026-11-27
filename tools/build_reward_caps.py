"""Build a compact reward-cap lookup for the extension.

Input:  data/rewards/max_scores.json
Output: extension/data/reward_caps.json

The wiki exposes module ids like "67_customize"; max_scores.json stores the
same ids as module_id.  The extension uses this file to:
  * map an entry_page_id to its menu (category);
  * show the observed maximum per section;
  * calculate ErrorCorrection / UnpublishedContent rewards.
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any


BASE = Path(__file__).resolve().parent.parent
SRC = BASE / "data" / "rewards" / "max_scores.json"
OUT = BASE / "extension" / "data" / "reward_caps.json"


def metric(module: dict[str, Any], key: str) -> float:
    return float((module.get("max") or {}).get(key, 0) or 0)


def main() -> None:
    source = json.loads(SRC.read_text(encoding="utf-8"))

    entries: dict[str, Any] = {}
    for article in source.get("articles", []):
        entry_id = str(article.get("entry_page_id", "")).strip()
        if not entry_id:
            continue
        modules: list[list[Any]] = []
        for module in article.get("modules", []):
            if module.get("blank"):
                continue
            modules.append(
                [
                    str(module.get("module_id", "")),
                    str(module.get("name", "")),
                    metric(module, "FirstTimeEditing"),
                    metric(module, "AddNewContent"),
                    metric(module, "ErrorCorrection"),
                    metric(module, "UnpublishedContent"),
                ]
            )
        entries[entry_id] = {
            "name": article.get("name", ""),
            "menu": article.get("menu", ""),
            # [module_id, name, first, add, error, unpublished]
            "modules": modules,
        }

    menu_sections: list[list[Any]] = []
    for row in source.get("aggregate", []):
        menu_sections.append(
            [
                row.get("menu", ""),
                row.get("section", ""),
                int(row.get("articles", 0) or 0),
                float(row.get("FirstTimeEditing", 0) or 0),
                float(row.get("AddNewContent", 0) or 0),
                float(row.get("ErrorCorrection", 0) or 0),
                float(row.get("UnpublishedContent", 0) or 0),
            ]
        )

    payload = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "source_generated_at": source.get("generated_at", ""),
        "entries": entries,
        # [menu, section, articles, first, add, error, unpublished]
        "menu_sections": menu_sections,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_mb = OUT.stat().st_size / (1024 * 1024)
    print(f"wrote {OUT} ({len(entries)} entries, {size_mb:.1f} MB)")


if __name__ == "__main__":
    main()
