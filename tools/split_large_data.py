from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data-src"
TARGET = ROOT / "extension" / "data"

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
    for stale in ["glossary.json", "ru_words.json"]:
        path = TARGET / stale
        if path.exists():
            path.unlink()
            print(f"removed extension/data/{stale}")


if __name__ == "__main__":
    main()
