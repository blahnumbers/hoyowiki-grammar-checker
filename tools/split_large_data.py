"""Split the large reference JSON files into parts below 5 MB.

The Firefox add-on validator (addons-linter) refuses to parse any non-binary
file larger than 5 MB (FILE_TOO_LARGE is an error, not a warning), which blocks
signing on addons.mozilla.org.  The Chrome Web Store has no such limit, but
using the same package everywhere keeps the builds identical.

Input (repository sources):
    data-src/glossary.json   { meta, terms, names, slang }
    data-src/ru_words.json   { all, lowercase }

Output (shipped with the extension):
    extension/data/glossary-1.json   meta, terms, slang, first half of names
    extension/data/glossary-2.json   second half of names
    extension/data/ru_words-1.json   first half of all/lowercase
    extension/data/ru_words-2.json   second half

Run from the repository root:

    python tools/split_large_data.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data-src"
TARGET = ROOT / "extension" / "data"

# Keep every part comfortably below the 5 MB parser limit.
MAX_PART_BYTES = 4_500_000


def dump(path: Path, payload: object) -> int:
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    size = len(text.encode("utf-8"))
    path.write_text(text, encoding="utf-8", newline="")
    return size


def split_list(items: list, parts: int) -> list[list]:
    chunk = math.ceil(len(items) / parts)
    return [items[index * chunk : (index + 1) * chunk] for index in range(parts)]


def split_glossary() -> None:
    data = json.loads((SOURCE / "glossary.json").read_text(encoding="utf-8"))
    names = data.get("names") or []
    halves = split_list(names, 2)
    first = {
        "meta": data.get("meta") or {},
        "terms": data.get("terms") or [],
        "slang": data.get("slang") or [],
        "names": halves[0],
    }
    second = {"names": halves[1]}
    size1 = dump(TARGET / "glossary-1.json", first)
    size2 = dump(TARGET / "glossary-2.json", second)
    print(f"glossary-1.json {size1 / 1_048_576:.2f} MB")
    print(f"glossary-2.json {size2 / 1_048_576:.2f} MB")
    for size in (size1, size2):
        if size > MAX_PART_BYTES:
            raise SystemExit("glossary part is still too large; split into more parts")


def split_words() -> None:
    data = json.loads((SOURCE / "ru_words.json").read_text(encoding="utf-8"))
    all_words = data.get("all") or []
    lowercase = data.get("lowercase") or []
    parts = 2
    all_parts = split_list(all_words, parts)
    lower_parts = split_list(lowercase, parts)
    for index in range(parts):
        payload = {
            "all": all_parts[index],
            "lowercase": lower_parts[index] if index < len(lower_parts) else [],
        }
        size = dump(TARGET / f"ru_words-{index + 1}.json", payload)
        print(f"ru_words-{index + 1}.json {size / 1_048_576:.2f} MB")
        if size > MAX_PART_BYTES:
            raise SystemExit("ru_words part is still too large; split into more parts")


def main() -> None:
    if not (SOURCE / "glossary.json").exists() or not (SOURCE / "ru_words.json").exists():
        raise SystemExit(
            "data-src/glossary.json and data-src/ru_words.json are required "
            "(the original single-file data)"
        )
    TARGET.mkdir(parents=True, exist_ok=True)
    split_glossary()
    split_words()
    # The single-file versions must not be shipped: the linter reads every file
    # in the package, not only the ones referenced by the manifest.
    for stale in ["glossary.json", "ru_words.json"]:
        path = TARGET / stale
        if path.exists():
            path.unlink()
            print(f"removed extension/data/{stale}")


if __name__ == "__main__":
    main()
