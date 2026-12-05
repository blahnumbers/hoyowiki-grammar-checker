"""Normalise Rewards.xlsx rules (sheet 2.2) for the browser extension.

Input:  data/rewards/rewards_rules.json
Output: extension/data/rewards_rules_normalized.json

The source sheet stores every amount as free-form text ("20/Section",
"50 per weapon", "150-500", "50/100/150/200 (depending on the amount: ...)").
This script turns those strings into machine-readable variants, ranges and
tiers, while keeping the original text for the report.
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any


BASE = Path(__file__).resolve().parent.parent
SRC = BASE / "data" / "rewards" / "rewards_rules.json"
OUT = BASE / "extension" / "data" / "rewards_rules_normalized.json"

TABLE_KIND = {0: "basic", 1: "featured", 2: "bonus", 3: "localized"}


def clean(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).replace("\r", "\n")
    text = text.replace("（", "(").replace("）", ")")
    text = text.replace("–", "-").replace("—", "-").replace("~", "-")
    text = re.sub(r"[ \t]+", " ", text)
    return "\n".join(line.strip() for line in text.split("\n") if line.strip()).strip()


def split_multi(value: Any) -> list[str]:
    return [part.strip() for part in clean(value).split("\n") if part.strip()]


def normalise_name(value: str) -> str:
    text = clean(value).lower().replace("ё", "е")
    text = text.replace("&", " and ")
    text = re.sub(r"[^a-zа-я0-9+/ ]+", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def token_set(value: str) -> set[str]:
    stop = {
        "the", "a", "an", "of", "and", "or", "for", "to", "in", "on",
        "with", "per", "each", "all", "other", "additional", "info",
        "information", "section", "sections", "module", "modules",
    }
    return {token for token in normalise_name(value).split() if token not in stop}


# --------------------------------------------------------------------------- #
# Amount parsing
# --------------------------------------------------------------------------- #

NUMBER = r"\d+(?:\.\d+)?"
SLASH_SEQUENCE = re.compile(rf"({NUMBER}(?:\s*/\s*{NUMBER})+)")
RANGE = re.compile(rf"({NUMBER})\s*-\s*({NUMBER})")
MULTIPLIER = re.compile(r"\*\s*([\d.]+)")
THRESHOLD_PART = re.compile(rf"({NUMBER})\s*(?:-\s*({NUMBER}))?\s*(\+)?")
UNIT_RULES: list[tuple[str, str]] = [
    (r"per\s+media\s+info|media\s+info", "mediaInfo"),
    (r"just\s+a\s+link", "link"),
    (r"per\s+section|/\s*section", "section"),
    (r"per\s+image|/\s*image", "image"),
    (r"per\s+module|/\s*module", "module"),
    (r"per\s+skill|/\s*skill", "skill"),
    (r"per\s+gif|/\s*gif", "gif"),
    (r"per\s+weapon", "weapon"),
    (r"per\s+set", "set"),
    (r"per\s+team", "team"),
    (r"per\s+character", "character"),
    (r"each\s+introduction|per\s+introduction", "introduction"),
    (r"per\s+relationship", "relationship"),
    (r"per\s+mention", "mention"),
    (r"per\s+quest|/\s*quest", "quest"),
    (r"per\s+tutorial|/\s*tutorial", "tutorial"),
    (r"per\s+achievement", "achievement"),
    (r"per\s+table|/\s*table", "table"),
    (r"per\s+row", "row"),
    (r"per\s+step", "step"),
    (r"per\s+adoption", "adoption"),
    (r"per\s+video", "video"),
    (r"per\s+item", "item"),
    (r"all\s+objectives", "objectives"),
    (r"\beach\b", "each"),
]


def detect_unit(text: str) -> str:
    lowered = text.lower()
    for pattern, unit in UNIT_RULES:
        if re.search(pattern, lowered):
            return unit
    return "flat"


def parse_thresholds(text: str) -> list[dict[str, float | None]]:
    """Extract the "1-2/3-4/5-6/7-8" part from a tier description."""
    match = re.search(r"\(([^()]*)\)", text)
    if not match:
        return []
    inner = match.group(1)
    inner = re.sub(r"^.*?:\s*", "", inner)
    if "/" not in inner:
        return []
    thresholds: list[dict[str, float | None]] = []
    for part in inner.split("/"):
        part = part.strip()
        m = THRESHOLD_PART.search(part)
        if not m:
            return []
        low = float(m.group(1))
        high = float(m.group(2)) if m.group(2) else (None if m.group(3) else low)
        thresholds.append({"min": low, "max": high})
    return thresholds


def base_variant(text: str, unit: str, min_amount: float, max_amount: float, note: str = "") -> dict[str, Any]:
    return {
        "unit": unit,
        "min": min_amount,
        "max": max_amount,
        "note": note,
    }


def parse_reward(raw: str) -> dict[str, Any]:
    raw = clean(raw)
    if not raw or raw in {"-", "—", "–"}:
        return {"raw": raw, "variants": [], "tiers": [], "thresholds": [], "note": ""}

    text = raw
    multiplier = 1.0
    m = MULTIPLIER.search(text)
    if m:
        multiplier = float(m.group(1))

    note_parts: list[str] = []
    if multiplier != 1.0:
        note_parts.append(f"× {multiplier:g}")

    tiers: list[float] = []
    slash = SLASH_SEQUENCE.search(text)
    if slash:
        tiers = [float(part) for part in re.findall(NUMBER, slash.group(1))]
        if len(tiers) < 2:
            tiers = []

    thresholds = parse_thresholds(text)

    # "50 per media info (...)/20 (just a link)" has two units, not tiers.
    variants: list[dict[str, Any]] = []
    media_match = re.search(
        rf"({NUMBER})\s*per\s*media\s*info.*?/\s*({NUMBER})\s*\(?\s*just\s*a\s*links?",
        text,
        re.IGNORECASE,
    )
    if media_match:
        with_desc = float(media_match.group(1)) * multiplier
        just_link = float(media_match.group(2)) * multiplier
        variants.append(
            base_variant(text, "mediaInfo", with_desc, with_desc, "изображение + ссылка + описание")
        )
        variants.append(base_variant(text, "link", just_link, just_link, "только ссылка"))
        return {
            "raw": raw,
            "variants": variants,
            "tiers": [],
            "thresholds": [],
            "note": "; ".join(note_parts),
        }

    # "300 for writer\n200 for Mod" — keep the writer amount and note the role split.
    role_match = re.search(rf"({NUMBER})\s*for\s*writer.*?({NUMBER})\s*for\s*mod", text, re.IGNORECASE | re.DOTALL)
    if role_match:
        writer = float(role_match.group(1)) * multiplier
        mod = float(role_match.group(2)) * multiplier
        note_parts.append(f"writer {writer:g}, mod {mod:g}")
        return {
            "raw": raw,
            "variants": [base_variant(text, "flat", writer, writer, "; ".join(note_parts))],
            "tiers": [],
            "thresholds": [],
            "note": "; ".join(note_parts),
        }

    unit = detect_unit(text)

    # Ranges such as "150-500", "10-30/Module", "30-140".
    range_match = RANGE.search(text)
    if range_match and not tiers:
        low = float(range_match.group(1)) * multiplier
        high = float(range_match.group(2)) * multiplier
        return {
            "raw": raw,
            "variants": [base_variant(text, unit, low, high, "; ".join(note_parts))],
            "tiers": [],
            "thresholds": [],
            "note": "; ".join(note_parts),
        }

    # Slash tiers such as "50/100/150/200".
    if tiers:
        scaled = [value * multiplier for value in tiers]
        if len(thresholds) != len(scaled):
            thresholds = []
        note = "; ".join(note_parts)
        if len(scaled) == 2 and not thresholds:
            note = "; ".join(filter(None, [note, "варианты 30/20: уточните у модератора"]))
        return {
            "raw": raw,
            "variants": [],
            "tiers": scaled,
            "thresholds": thresholds,
            "note": note,
        }

    # A plain number (possibly with trailing text).
    number_match = re.search(NUMBER, text)
    if number_match:
        amount = float(number_match.group(0)) * multiplier
        return {
            "raw": raw,
            "variants": [base_variant(text, unit, amount, amount, "; ".join(note_parts))],
            "tiers": [],
            "thresholds": [],
            "note": "; ".join(note_parts),
        }

    return {
        "raw": raw,
        "variants": [base_variant(text, unit, 0, 0, "; ".join(note_parts))],
        "tiers": [],
        "thresholds": [],
        "note": "; ".join(note_parts),
    }


def slug(value: str) -> str:
    """Short lowercase ascii slug; parenthetical remarks are dropped."""
    text = re.sub(r"\([^)]*\)?", " ", clean(value))
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    text = text.lower().replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def stable_id(version: str, categories: list[str], subcategories: list[str], sections: list[str]) -> str:
    """Row-independent id: "<version>/<subcategories>/<sections>".

    Several subcategories are joined with "+"; a long group (more than three,
    e.g. all Dressing items) is written as "<category>-group". Rules without a
    subcategory (workflow / combat tables) fall back to the category.
    """
    subs = [slug(item) for item in subcategories if slug(item)]
    if not subs:
        subs = [slug(item) for item in categories if slug(item)] or ["general"]
    if len(subs) > 3:
        cat = slug(categories[0]) if categories and slug(categories[0]) else subs[0]
        sub_part = f"{cat}-group"
    else:
        sub_part = "+".join(subs)
    sec_part = "+".join(filter(None, (slug(item) for item in sections))) or "general"
    return f"{version}/{sub_part}/{sec_part}"


def inherit_unit(reward: dict[str, Any], localization: dict[str, Any]) -> dict[str, Any]:
    """A bare number in the localization column uses the reward's unit.

    "30/Module" with localization "20" means 20 per module, not 20 in total.
    """
    units = {variant["unit"] for variant in reward.get("variants", [])}
    if len(units) != 1 or units == {"flat"}:
        return localization
    if not re.fullmatch(r"\d+(\.\d+)?", localization.get("raw", "").strip()):
        return localization
    unit = next(iter(units))
    for variant in localization.get("variants", []):
        if variant["unit"] == "flat":
            variant["unit"] = unit
    return localization


def split_sections(value: str) -> list[str]:
    parts = split_multi(value)
    out: list[str] = []
    for part in parts:
        # "Properties (...)/Tutorials" is two sections; but keep
        # "Formulas/Combat Basis Factor Tables" together.
        match = re.match(r"^(.*\))\s*/\s*(.+)$", part)
        if match:
            out.append(match.group(1).strip())
            out.append(match.group(2).strip())
        else:
            out.append(part)
    return out


def main() -> None:
    source = json.loads(SRC.read_text(encoding="utf-8"))
    sheet = next(item for item in source["sheets"] if item["state"] == "visible")

    rules: list[dict[str, Any]] = []
    for table_index, table in enumerate(sheet["tables"]):
        kind = TABLE_KIND.get(table_index, f"table-{table_index}")
        for rule in table["rules"]:
            categories = split_multi(rule.get("category")) or [""]
            subcategories = split_multi(rule.get("subcategory")) or [""]
            sections = split_sections(rule.get("section", "")) or [""]
            reward = parse_reward(rule.get("reward", ""))
            localization = parse_reward(rule.get("localization", ""))
            localization = inherit_unit(reward, localization)
            rules.append(
                {
                    "id": stable_id("2.2", categories, subcategories, sections),
                    "row": rule["row"],
                    "table": kind,
                    "heading": table.get("heading", ""),
                    "categories": categories,
                    "subcategories": subcategories,
                    "sections": sections,
                    "sectionNorm": [normalise_name(section) for section in sections],
                    "sectionTokens": [sorted(token_set(section)) for section in sections],
                    "reward": reward,
                    "localization": localization if localization["variants"] or localization["tiers"] else None,
                }
            )
            if rule.get("comments"):
                rules[-1]["comments"] = rule["comments"]

    # Disambiguate colliding ids deterministically: first by table kind, then
    # by a numeric suffix in sheet order.
    counts: dict[str, int] = {}
    for rule in rules:
        counts[rule["id"]] = counts.get(rule["id"], 0) + 1
    seen: set[str] = set()
    for rule in rules:
        if counts[rule["id"]] > 1:
            candidate = f"{rule['id']}@{rule['table']}"
            n = 2
            while candidate in seen:
                candidate = f"{rule['id']}@{rule['table']}-{n}"
                n += 1
            print(f"id collision: {rule['id']} (row {rule['row']}) -> {candidate}")
            rule["id"] = candidate
        seen.add(rule["id"])

    # Owner decisions where the sheet is incomplete (docs/scoring-notes.md).
    # Localization per size tier when the sheet only gives a range.
    localization_tiers = {
        "2.2/offering/properties": [70.0, 100.0, 140.0],  # 2026-12-05
        "2.2/character-archive/artifact-recommendations-2-2-set": [30.0, 70.0, 100.0, 140.0],  # 2026-12-04
    }
    for rule in rules:
        tiers = localization_tiers.get(rule["id"])
        if not tiers:
            continue
        if len(tiers) != len(rule["reward"]["tiers"]):
            raise SystemExit(f"{rule['id']}: localization tiers do not match reward tiers")
        rule["localization"] = {
            "raw": "/".join(f"{value:g}" for value in tiers),
            "variants": [],
            "tiers": tiers,
            "thresholds": rule["reward"]["thresholds"],
            "note": "owner decision",
        }

    # Rates the owner changed (docs/scoring-notes.md): (reward, localization)
    # per unit of the sheet rule.
    rates = {
        "2.2/character-archive/team-recommendations": (20.0, 10.0),  # 2026-12-05
    }
    for rule in rules:
        rate = rates.get(rule["id"])
        if not rate:
            continue
        for side, value in zip(("reward", "localization"), rate):
            for variant in rule[side]["variants"]:
                variant["min"] = variant["max"] = value
            rule[side]["raw"] = f"{value:g} per {rule[side]['variants'][0]['unit']}"
            rule[side]["note"] = "owner decision"

    # Rules the sheet does not have (owner decisions).
    def owner_rule(rule_id: str, categories: list[str], subcategories: list[str], section: str,
                   reward: float, localization: float, unit: str = "flat") -> dict[str, Any]:
        def amount(value: float) -> dict[str, Any]:
            return {
                "raw": f"{value:g}",
                "variants": [{"unit": unit, "min": value, "max": value, "note": ""}],
                "tiers": [],
                "thresholds": [],
                "note": "owner decision",
            }
        return {
            "id": rule_id,
            "row": None,
            "table": "featured",
            "heading": "Owner decision (not in the sheet)",
            "categories": categories,
            "subcategories": subcategories,
            "sections": [section],
            "sectionNorm": [normalise_name(section)],
            "sectionTokens": [sorted(token_set(section))],
            "reward": amount(reward),
            "localization": amount(localization),
        }

    # A block of suggested teammates (ru "Рекомендации по отрядам", es
    # "Compañeros de equipo"): fixed, once per article.  2026-12-05.
    rules.append(owner_rule(
        "2.2/character-archive/teammate-recommendations",
        ["Characters"], ["Character Archive"], "Teammate Recommendations", 100.0, 70.0,
    ))

    menus: dict[str, list[list[str]]] = {
        "Character Archive": [["Characters", "Character Archive"]],
        "NPC Archive": [["Characters", "NPC"]],
        "Weapons": [["Equipment", "Weapons"]],
        "Artifacts": [["Equipment", "Artifacts"]],
        "Teyvat's Resources": [["Materials", "Teyvat's Resources"]],
        "Books": [["Library", "Books"]],
        "Nations": [["Geography", "Nation"], ["Geography", "Nations"]],
        "Affiliations": [["Geography", "Affiliation"]],
        "Definitions": [["Teyvat Dictionary", "Definitions"]],
        "Offering System": [["Adventure Guide", "Offering"]],
        "Tutorial": [["Adventure Guide", "Tutorial"]],
        "Action Cards": [["Genius Invokation TCG", "Action Cards"]],
        "Character Cards": [["Genius Invokation TCG", "Character Cards"]],
        "Card Box": [["Genius Invokation TCG", "Card Box"]],
        "Enemies and Monsters": [["Living Beings", "Enemies & Monsters"]],
        "Wildlife": [["Living Beings", "Wildlife"]],
        "Archon Quests": [["Quests", "Quests"]],
        "World Quests": [["Quests", "Quests"]],
        "Event Quests": [["Quests", "Quests"]],
        "Travelers' Tales": [["Quests", "Quests"]],
        "Quests": [["Quests", "Quests"]],
        "Wind Gliders": [["Dressing", "Wind Gliders"]],
        "Namecards": [["Dressing", "Namecards"]],
        "Thespian Tricks": [["Dressing", "Thespian Tricks"]],
        "Costumes": [["Dressing", "Costumes"]],
        "Radiant Phantasms": [["Dressing", "Radiant Phantasms"]],
        "Avatar Frames": [["Dressing", "Avatar Frames"]],
        "Echoes": [["Dressing", "Echoes"]],
        "Echo": [["Dressing", "Echoes"]],
        "Music Scores": [["Dressing", "Music Scores"]],
        "Character Outfits": [["Dressing", "Costumes"]],
        "Enemy and Monster Cards": [["Genius Invokation TCG", "Enemy Cards"]],
        "Story Quests": [["Quests", "Quests"]],
        "Commission Quests": [["Quests", "Quests"]],
        "Tribal Chronicles": [["Quests", "Quests"]],
        "Selenic Chronicles": [["Quests", "Quests"]],
        "Secret Tsarist Assignment": [["Quests", "Quests"]],
        # Domain rates are not in the sheet; they live in
        # extension/content/scoring/domain.js.
        "Domain": [],
        "Firearm": [],
        "Prime Ice Construct Appearance": [],
    }

    payload = {
        "version": "2.2",
        "source": source.get("path", ""),
        "generated_by": "tools/normalize_rewards.py (do not edit by hand)",
        "menus": menus,
        "rules": rules,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {OUT} ({len(rules)} rules)")


if __name__ == "__main__":
    main()
