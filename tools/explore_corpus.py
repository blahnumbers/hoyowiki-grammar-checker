"""Quick exploration of the EN-RU Genshin text corpus.

Collects high-precision short translation pairs and example sentences for a
curated list of game terms. The output is used to tune the glossary builder.
"""
from __future__ import annotations

import collections
import html
import json
import re
import time
from pathlib import Path

import openpyxl

XLSX = Path(r"C:\Users\annia\Downloads\Telegram Desktop\1.0-7.0 Texts EN-RU.xlsx")
OUT = Path(__file__).resolve().parent.parent / "data" / "explore"
OUT.mkdir(parents=True, exist_ok=True)

TAG = re.compile(r"<[^>]{0,200}>")
PH = re.compile(r"\{[^{}]{0,200}\}|\[[^\[\]]{0,200}\]")
WS = re.compile(r"\s+")
ENW = re.compile(r"[A-Za-z][A-Za-z'’\-]*")
RUW = re.compile(r"[А-Яа-яЁё][А-Яа-яЁё'’\-]*")


def clean(value: object) -> str:
    if value is None:
        return ""
    text = html.unescape(str(value)).replace("\\n", "\n")
    text = TAG.sub(" ", text)
    text = PH.sub(" ", text)
    return WS.sub(" ", text).strip()


def termlike(en: str, ru: str) -> bool:
    if not en or not ru:
        return False
    if not (2 <= len(en) <= 70 and 2 <= len(ru) <= 80):
        return False
    ew = ENW.findall(en)
    rw = RUW.findall(ru)
    if not (1 <= len(ew) <= 7 and 1 <= len(rw) <= 8):
        return False
    if re.search(r"[.!?;:]\s", en) or re.search(r"[.!?;:]\s", ru):
        return False
    if len(en.split()) > 7 or len(ru.split()) > 8:
        return False
    if not re.search(r"[A-ZА-ЯЁ]", en):
        return False
    if not re.search(r"[А-ЯЁ]", ru):
        return False
    if re.search(r"[\u4e00-\u9fff]", ru):
        return False
    if en.lower() == ru.lower():
        return False
    return True


SEEDS = [
    "Primogem", "Intertwined Fate", "Acquaint Fate", "Original Resin",
    "Condensed Resin", "Fragile Resin", "Transient Resin", "Adventure Rank",
    "Adventure EXP", "Elemental Burst", "Elemental Skill", "Normal Attack",
    "Charged Attack", "Plunging Attack", "Elemental Mastery", "Energy Recharge",
    "CRIT Rate", "CRIT DMG", "Healing Bonus", "Shield Strength", "Stamina",
    "Friendship", "Battle Pass", "Welkin Moon", "Genesis Crystal",
    "Masterless Starglitter", "Masterless Stardust", "Mora", "Ley Line",
    "Domain", "Weekly Boss", "World Boss", "Commission", "Reputation",
    "Offering", "Statue of The Seven", "Teleport Waypoint", "Serenitea Pot",
    "Realm", "Furnishing", "Companion", "Expedition", "Parametric Transformer",
    "Sanctifying Essence", "Sanctifying Unction", "Mystic Offering", "Artifact",
    "Weapon", "Talent", "Constellation", "Ascension", "Refinement",
    "Elemental Resonance", "Reaction", "Vaporize", "Melt", "Freeze",
    "Superconduct", "Electro-Charged", "Swirl", "Crystallize", "Bloom",
    "Hyperbloom", "Burgeon", "Aggravate", "Spread", "Quicken", "Burning",
    "Shattered", "Wish", "Event", "Version", "Character", "Quest",
    "Archon Quest", "World Quest", "Story Quest", "Hangout Event",
    "Daily Commission", "Spiral Abyss", "Abyss", "Teyvat", "Vision", "Delusion",
    "Gnosis", "Fatui", "Harbinger", "Adeptus", "Archon", "Traveler", "Paimon",
    "Abyss Order", "Knights of Favonius", "Qixing", "Liyue", "Inazuma",
    "Sumeru", "Fontaine", "Natlan", "Snezhnaya", "Khaenri'ah", "Mondstadt",
    "Dragonspine", "The Chasm", "Enkanomiya", "Genius Invokation TCG", "TCG",
    "Namecard", "Talent Level-Up Material", "Character EXP Material",
    "Weapon Enhancement Material", "Artifact Enhancement Material", "Specialty",
    "Local Specialty", "Cooking Ingredient", "Furnishing Material", "Wish Item",
    "Paimon Menu", "Adventure Handbook", "Battle Pass Level", "Stellar Reunion",
    "Companion EXP", "Friendship EXP", "World Level", "Adventure Rank EXP",
    "Resin", "Moon Sign", "Daily Check-In", "Housing", "Teapot", "Trust Rank",
    "Realm Currency", "Adeptal Energy", "Furnishing Set", "Radiant Spincrystal",
    "Euphonium Unbound", "Dream Solvent", "Crown of Insight", "Talent Book",
    "Weapon Ascension Material", "Artifact Set", "Artifact Piece", "Main Stat",
    "Substat", "Sub-Stat", "Flat ATK", "ATK%", "Elemental DMG Bonus",
    "Physical DMG Bonus", "Elemental Absorption", "Elemental Infusion",
    "Cooldown", "Energy Cost", "Energy Generation", "Particle", "Orb",
    "Rotation", "Team", "Party", "Co-Op Mode", "Elemental Type", "Alignment",
    "Weapon Type", "Sword", "Claymore", "Polearm", "Catalyst", "Bow",
    "5-Star", "4-Star", "Standard Banner", "Event Banner", "Weapon Banner",
    "Character Banner", "Pity", "Soft Pity", "Hard Pity", "Guarantee",
]


def main() -> None:
    seed_l = {s.lower(): s for s in SEEDS}
    pairs: collections.Counter[tuple[str, str]] = collections.Counter()
    seed_examples: dict[str, list[tuple[str, str]]] = {s: [] for s in SEEDS}
    seed_counts: collections.Counter[str] = collections.Counter()
    started = time.time()
    rows = 0

    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    ws = wb.active
    for row in ws.iter_rows(min_row=2, values_only=True):
        rows += 1
        if rows % 100000 == 0:
            print(f"rows {rows} pairs {len(pairs)} time {time.time()-started:.0f}s", flush=True)
        en = clean(row[0])
        ru = clean(row[1])
        if not en or not ru:
            continue
        if termlike(en, ru):
            pairs[(en, ru)] += 1

        tokens = ENW.findall(en)
        low = [t.lower().strip("'’-") for t in tokens]
        found: set[str] = set()
        for i in range(len(low)):
            for j in range(i + 1, min(i + 5, len(low) + 1)):
                gram = " ".join(low[i:j])
                if gram in seed_l:
                    found.add(seed_l[gram])
        for seed in found:
            seed_counts[seed] += 1
            if len(seed_examples[seed]) < 120:
                seed_examples[seed].append((en[:300], ru[:350]))
    wb.close()

    print(f"TOTAL {rows} pairs {len(pairs)} time {time.time()-started:.0f}s")
    with (OUT / "top_pairs.txt").open("w", encoding="utf-8") as fh:
        for (en, ru), count in pairs.most_common(1000):
            fh.write(f"{count}\t{en}\t{ru}\n")
    data = {
        seed: {"count": seed_counts[seed], "examples": seed_examples[seed][:30]}
        for seed in SEEDS
    }
    (OUT / "seed_examples.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    print("top pairs:")
    for (en, ru), count in pairs.most_common(60):
        print(count, "|", en[:80], "=>", ru[:90])
    print("\nseed preview:")
    for seed in SEEDS[:25]:
        print("###", seed, seed_counts[seed])
        for en, ru in seed_examples[seed][:3]:
            print("   ", en[:120], "=>", ru[:150])


if __name__ == "__main__":
    main()
