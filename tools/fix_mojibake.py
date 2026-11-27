from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

EXTENSIONS = {".json", ".js", ".css", ".html", ".md", ".mjs", ".py"}
SKIP_PARTS = {"node_modules", ".venv", "__pycache__", ".git"}

# Characters that appear when UTF-8 bytes are decoded as Windows-1252/1251.
MOJIBAKE_RE = re.compile(
    r"(?:[ÃÂÐÑ][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e"
    r"\u0192\u02c6\u02dc\u2013\u2014\u2018\u2019\u201a\u201c\u201d\u201e"
    r"\u2020\u2021\u2022\u2026\u2030\u2039\u203a\u20ac\u2122])"
    r"|(?:â€)|(?:Р[ђѓ])|(?:С[‚ѓ])"
)

CP1252_REVERSE: dict[str, int] = {}
for byte in range(256):
    try:
        char = bytes([byte]).decode("cp1252")
    except UnicodeDecodeError:
        char = chr(byte)
    CP1252_REVERSE[char] = byte


def repair(text: str) -> str | None:
    out = bytearray()
    for char in text:
        if char in CP1252_REVERSE:
            out.append(CP1252_REVERSE[char])
        elif ord(char) < 128:
            out.append(ord(char))
        else:
            return None
    try:
        return out.decode("utf-8")
    except UnicodeDecodeError:
        return None


def score(text: str) -> int:
    return len(MOJIBAKE_RE.findall(text))


def main() -> int:
    apply = "--write" in sys.argv
    changed = 0
    for path in sorted(ROOT.rglob("*")):
        if not path.is_file():
            continue
        if path.suffix.lower() not in EXTENSIONS:
            continue
        if path.name == Path(__file__).name:
            continue
        if SKIP_PARTS & set(path.parts):
            continue
        data = path.read_bytes()
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError as error:
            print(f"NOT UTF-8: {path.relative_to(ROOT)} -> {error}")
            continue
        before = score(text)
        if not before:
            continue
        fixed = repair(text)
        after = score(fixed) if fixed else before
        rel = path.relative_to(ROOT)
        if fixed is not None and after < before:
            print(f"MOJIBAKE: {rel}  markers {before} -> {after}")
            if apply:
                path.write_bytes(fixed.encode("utf-8"))
                changed += 1
        else:
            print(f"SUSPECT (not repaired): {rel}  markers {before}")
    print(f"changed: {changed}" if apply else "dry run")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
