"""Verify that the shipped data parts match data-src.

The extension ships split copies of the glossary and the Russian word list.
If someone edits data-src and forgets to run tools/split_large_data.py, the
extension silently keeps the old data.  This script compares the parts.

Run from the repository root:

    python tools/check_data_sync.py
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data-src"
TARGET = ROOT / "extension" / "data"


def split_list(items: list, parts: int) -> list[list]:
    chunk = math.ceil(len(items) / parts) if items else 0
    if not chunk:
        return [[] for _ in range(parts)]
    return [items[index * chunk : (index + 1) * chunk] for index in range(parts)]


def load(path: Path):
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def fail(message: str) -> None:
    print(f"FAIL: {message}")
    raise SystemExit(1)


def check_glossary() -> None:
    data = load(SOURCE / "glossary.json")
    names = data.get("names") or []
    halves = split_list(names, 2)
    expected = [
        {
            "meta": data.get("meta") or {},
            "terms": data.get("terms") or [],
            "slang": data.get("slang") or [],
            "names": halves[0],
        },
        {"names": halves[1]},
    ]
    for index, want in enumerate(expected, start=1):
        path = TARGET / f"glossary-{index}.json"
        if not path.exists():
            fail(f"{path.name} is missing")
        have = load(path)
        if have != want:
            fail(
                f"{path.name} is out of sync with data-src/glossary.json "
                "(run python tools/split_large_data.py)"
            )
    print("glossary parts OK")


def check_words() -> None:
    data = load(SOURCE / "ru_words.json")
    all_words = data.get("all") or []
    lowercase = data.get("lowercase") or []
    all_parts = split_list(all_words, 2)
    lower_parts = split_list(lowercase, 2)
    for index in range(2):
        want = {
            "all": all_parts[index],
            "lowercase": lower_parts[index] if index < len(lower_parts) else [],
        }
        path = TARGET / f"ru_words-{index + 1}.json"
        if not path.exists():
            fail(f"{path.name} is missing")
        have = load(path)
        if have != want:
            fail(
                f"{path.name} is out of sync with data-src/ru_words.json "
                "(run python tools/split_large_data.py)"
            )
    print("ru_words parts OK")


def main() -> None:
    if not (SOURCE / "glossary.json").exists() or not (SOURCE / "ru_words.json").exists():
        fail("data-src/glossary.json and data-src/ru_words.json are required")
    check_glossary()
    check_words()
    print("data sync OK")


if __name__ == "__main__":
    main()
