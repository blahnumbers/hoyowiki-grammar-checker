"""Build the EN-RU Genshin glossary shipped with the browser extension.

The source is the official parallel text dump `1.0-7.0 Texts EN-RU.xlsx`
(845k EN/RU segment pairs).  The script combines:

* a curated list of core game terms with their official Russian names;
* high-confidence short translation pairs extracted from the corpus;
* Russian inflected forms generated with pymorphy3, so the extension can
  recognise terms in any grammatical case.

Output: ../data-src/glossary.json
Then run `python tools/split_large_data.py`, which splits it into parts below
5 MB for `extension/data/` (required by the Firefox add-on validator).
"""
from __future__ import annotations

import collections
import html
import itertools
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Iterable

import openpyxl
import pymorphy3

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_XLSX = Path(r"C:\Users\annia\Downloads\Telegram Desktop\1.0-7.0 Texts EN-RU.xlsx")
XLSX = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(os.environ.get("HWGC_XLSX", DEFAULT_XLSX))
OUT = ROOT / "data-src" / "glossary.json"

# Names that must always be recognised even when the corpus does not contain
# them often enough.  Kept here so a rebuild does not lose them.
MANUAL_NAMES = [
    {"id": "aaru", "en": ["Aaru"], "ru": ["Аару"], "type": "name", "count": 1},
    {"id": "zandik", "en": ["Zandik"], "ru": ["Зандик"], "type": "name", "count": 1},
    {"id": "goudarz", "en": ["Goudarz"], "ru": ["Гударз"], "type": "name", "count": 1},
]

if not XLSX.exists():
    raise SystemExit(
        f"Не найден файл корпуса: {XLSX}\n"
        "Укажите путь аргументом: python tools/build_glossary.py \"D:\\...\\1.0-7.0 Texts EN-RU.xlsx\""
    )

TAG = re.compile(r"<[^>]{0,200}>")
PH = re.compile(r"\{[^{}]{0,200}\}|\[[^\[\]]{0,200}\]")
WS = re.compile(r"\s+")
LATIN = re.compile(r"[A-Za-z]")
CYR = re.compile(r"[А-Яа-яЁё]")
EN_WORD = re.compile(r"[A-Za-z][A-Za-z'’\-]*")
RU_WORD = re.compile(r"[А-Яа-яЁё][А-Яа-яЁё'’\-]*")

MORPH = pymorphy3.MorphAnalyzer()

STOP_EN = {
    "the", "a", "an", "of", "and", "or", "in", "on", "at", "to", "for",
    "from", "with", "by", "as", "is", "are", "was", "were", "be", "been",
    "this", "that", "these", "those", "it", "its", "his", "her", "their",
    "our", "your", "my", "me", "you", "we", "they", "he", "she", "i",
}
STOP_RU = {
    "и", "в", "во", "на", "с", "со", "к", "ко", "по", "о", "об", "от",
    "до", "из", "за", "для", "не", "но", "а", "или", "это", "этот", "эта",
    "эти", "то", "как", "что", "кто", "где", "когда", "почему", "если",
}
COMMON_BAD_EN = {
    "goodbye", "hello", "thank you", "see you", "good morning", "good evening",
    "good afternoon", "good night", "yes", "no", "okay", "ok", "hmm", "meow",
    "rawr", "what", "how", "why", "when", "where", "who", "which", "this",
    "that", "these", "those", "there", "here", "please", "sorry", "thanks",
    "welcome", "congratulations", "happy birthday", "let's", "i", "you", "we",
    "they", "he", "she", "it", "but", "and", "or", "if", "because", "so",
    "narrator", "message", "reply", "result", "default", "none", "yes.", "no.",
    "food", "recipe", "material", "item", "reward", "rewards", "message",
    "reply", "result", "default", "none", "equipment", "consumable", "gadget",
    "investigate", "observe", "talk", "read", "pick up", "touch", "use",
}
BAD_FIRST_EN = {
    "obtain", "obtained", "achieve", "defeat", "reach", "complete", "claim",
    "purchase", "activate", "unlock", "collect", "talk", "go", "find",
    "return", "follow", "solve", "cook", "craft", "forge", "exchange",
    "select", "choose", "enter", "leave", "start", "finish", "win", "play",
    "open", "close", "read", "listen", "wait", "investigate", "observe",
    "touch", "pick", "drop", "use", "place", "set", "adjust", "view",
    "played", "activates", "activate", "increases", "decreases", "deal",
    "deals", "grants", "summons", "restores", "reduces", "prevents",
}
BAD_RU_CHARS = set(':;,.!?()[]{}«»"“”…')

# Generic UI labels and sentence fragments that survive the short-pair
# filter but are not useful as proper names.
GENERIC_NAME_WORDS = {
    "card", "cards", "skin", "skins", "blueprint", "blueprints", "tutorial",
    "catalog", "component", "origin", "item", "items", "material", "materials",
    "reward", "rewards", "event", "events", "quest", "quests", "domain",
    "domains", "boss", "bosses", "enemy", "enemies", "character", "characters",
    "weapon", "weapons", "artifact", "artifacts", "food", "foods", "recipe",
    "recipes", "message", "messages", "reply", "replies", "result", "results",
    "default", "none", "amount", "rate", "level", "levels", "point", "points",
    "name", "description", "story", "stories", "chapter", "chapters", "act",
    "acts", "phase", "phases", "stage", "stages", "mode", "modes", "menu",
    "menus", "setting", "settings", "option", "options", "button", "buttons",
    "title", "titles", "rank", "ranks", "type", "types", "slot", "slots",
    "set", "sets", "bonus", "bonuses", "effect", "effects", "duration",
    "cooldown", "cost", "costs", "dmg", "atk", "def", "hp", "cd", "center",
    "arbor", "eggie", "gameplay", "placeholder", "available", "obtained",
    "achieved", "victory", "defeat", "investigate", "observe", "read", "talk",
    "use", "select", "choose", "start", "finish", "open", "close", "view",
    "adjust", "played", "activates", "increases", "decreases", "deals",
    "grants", "summons", "restores", "reduces", "prevents", "unlocks",
    "purchase", "claim", "complete", "reach", "achieve", "collect", "follow",
    "return", "find", "go", "enter", "leave", "win", "play", "wait", "pick",
    "drop", "touch", "place", "show", "hide", "enable", "disable", "confirm",
    "cancel", "apply", "reset", "save", "load", "edit", "delete", "copy",
    "paste", "search", "filter", "sort", "next", "previous", "back",
    "forward", "yes", "no", "ok", "okay", "hmm", "hello", "goodbye",
    "thanks", "please", "sorry", "system", "user", "guest", "test",
    "house", "houses", "wooden", "stone", "forest", "fairy", "shrub",
    "shrubs", "standing", "exchange", "master", "game", "games", "prince",
    "flower", "flowers", "tree", "trees", "rock", "rocks", "box", "boxes",
    "platform", "platforms", "roof", "wall", "walls", "hut", "huts",
    "pillar", "pillars", "building", "buildings", "chest", "chests",
    "marker", "markers", "point", "points", "field", "fields", "area",
    "areas", "land", "lands", "city", "cities", "village", "villages",
    "river", "rivers", "sea", "seas", "mountain", "mountains", "hill",
    "hills", "cave", "caves", "island", "islands", "path", "paths",
    "road", "roads", "gate", "gates", "door", "doors", "bridge", "bridges",
    "tower", "towers", "ruin", "ruins", "camp", "camps", "fire", "water",
    "wind", "earth", "light", "dark", "shadow", "shadows", "crystal",
    "crystals", "grass", "leaf", "leaves", "animal", "animals", "creature",
    "creatures", "fish", "bird", "birds", "meat", "fruit", "vegetable",
    "vegetables", "drink", "drinks", "dish", "dishes", "meal", "meals",
    "breakfast", "lunch", "dinner", "snack", "soup", "tea", "coffee",
    "wine", "beer", "juice", "milk", "bread", "rice", "noodle", "noodles",
    "egg", "eggs", "cake", "cakes", "cookie", "cookies", "candy", "candies",
    "dessert", "desserts", "spice", "spices", "salt", "sugar", "oil",
    "sauce", "cheese", "butter", "honey", "jam", "pie", "pizza", "burger",
    "sandwich", "salad", "steak", "chicken", "beef", "pork", "seafood",
    "target", "entity", "new", "entry", "info", "information", "additional",
    "recommendation", "recommendations", "reason", "reasons", "note", "notes",
    "tip", "tips", "warning", "danger", "attack", "defense", "health",
    "speed", "power", "energy", "skill", "skills", "ability", "abilities",
    "talent", "talents", "weapon", "weapons", "artifact", "artifacts",
    "character", "characters", "quest", "quests", "event", "events",
    "boss", "bosses", "enemy", "enemies", "npc", "npcs", "item", "items",
    "material", "materials", "reward", "rewards", "domain", "domains",
}


# Core terms: (English, canonical Russian, type, extra Russian variants)
CORE: list[tuple[str, str, str, list[str]]] = [
    ("Primogem", "Камень Истока", "currency", ["Камни Истока", "Камней Истока"]),
    ("Genesis Crystal", "Кристалл Сотворения", "currency", ["Кристаллы Сотворения"]),
    ("Intertwined Fate", "Переплетающаяся судьба", "currency", ["Переплетающиеся судьбы"]),
    ("Acquaint Fate", "Судьбоносная встреча", "currency", ["Судьбоносные встречи"]),
    ("Original Resin", "Первородная смола", "currency", []),
    ("Condensed Resin", "Густая смола", "currency", []),
    ("Fragile Resin", "Слабая смола", "currency", []),
    ("Transient Resin", "Переходная смола", "currency", []),
    ("Mora", "Мора", "currency", ["Мору", "Моры"]),
    ("Masterless Starglitter", "Блуждающий звёздный блеск", "currency", []),
    ("Masterless Stardust", "Блуждающая звёздная пыль", "currency", []),
    ("Adventure Rank", "Ранг приключений", "progression", []),
    ("Adventure EXP", "Опыт приключений", "progression", []),
    ("World Level", "Уровень мира", "progression", []),
    ("Friendship", "Дружба", "progression", ["Уровень дружбы"]),
    ("Battle Pass", "Боевой пропуск", "system", ["Летопись"]),
    ("Welkin Moon", "Полая луна", "system", ["Благословение полой луны"]),
    ("Serenitea Pot", "Чайник безмятежности", "system", []),
    ("Realm", "Обитель", "system", []),
    ("Realm Currency", "Сокровища обители", "currency", []),
    ("Adeptal Energy", "Сила Адептов", "system", []),
    ("Trust Rank", "Уровень доверия", "system", []),
    ("Furnishing", "Предмет декора", "system", ["Декор"]),
    ("Furnishing Set", "Комплект декора", "system", []),
    ("Teleport Waypoint", "Точка телепортации", "world", []),
    ("Statue of The Seven", "Статуя семи Архонтов", "world", []),
    ("Domain", "Подземелье", "world", []),
    ("Ley Line", "Артерия земли", "world", ["Артерии земли"]),
    ("Spiral Abyss", "Витая Бездна", "world", []),
    ("Abyss", "Бездна", "world", []),
    ("Commission", "Поручение", "quest", []),
    ("Daily Commission", "Ежедневное поручение", "quest", []),
    ("Archon Quest", "Задание Архонтов", "quest", ["Задания Архонтов"]),
    ("World Quest", "Задание мира", "quest", ["Задания мира"]),
    ("Story Quest", "Задание легенд", "quest", ["Задания легенд"]),
    ("Hangout Event", "Встреча", "quest", ["Задания встреч"]),
    ("Event", "Событие", "system", []),
    ("Version", "Версия", "system", []),
    ("Character", "Персонаж", "character", []),
    ("Weapon", "Оружие", "equipment", []),
    ("Artifact", "Артефакт", "equipment", []),
    ("Artifact Set", "Набор артефактов", "equipment", []),
    ("Talent", "Талант", "character", []),
    ("Constellation", "Созвездие", "character", []),
    ("Ascension", "Возвышение", "character", []),
    ("Refinement", "Пробуждение", "equipment", ["Ранг пробуждения"]),
    ("Elemental Skill", "Элементальный навык", "combat", []),
    ("Elemental Burst", "Взрыв стихии", "combat", ["Взрывы стихий"]),
    ("Normal Attack", "Обычная атака", "combat", []),
    ("Charged Attack", "Заряженная атака", "combat", []),
    ("Plunging Attack", "Атака в падении", "combat", []),
    ("Elemental Mastery", "Мастерство стихий", "stat", []),
    ("Energy Recharge", "Восстановление энергии", "stat", []),
    ("CRIT Rate", "Шанс крит. попадания", "stat", []),
    ("CRIT DMG", "Крит. урон", "stat", []),
    ("Healing Bonus", "Бонус лечения", "stat", []),
    ("Shield Strength", "Прочность щита", "stat", []),
    ("Stamina", "Выносливость", "stat", []),
    ("ATK", "Сила атаки", "stat", []),
    ("DEF", "Защита", "stat", []),
    ("Elemental DMG Bonus", "Бонус элементального урона", "stat", []),
    ("Physical DMG Bonus", "Бонус физического урона", "stat", []),
    ("Energy Cost", "Потребление энергии", "combat", []),
    ("Cooldown", "Время отката", "combat", []),
    ("Elemental Resonance", "Резонанс стихий", "combat", []),
    ("Reaction", "Реакция", "combat", []),
    ("Vaporize", "Пар", "reaction", []),
    ("Melt", "Таяние", "reaction", []),
    ("Freeze", "Заморозка", "reaction", []),
    ("Superconduct", "Сверхпроводник", "reaction", []),
    ("Electro-Charged", "Заряжен", "reaction", []),
    ("Swirl", "Рассеивание", "reaction", []),
    ("Crystallize", "Кристалл", "reaction", []),
    ("Bloom", "Бутонизация", "reaction", []),
    ("Hyperbloom", "Вегетация", "reaction", []),
    ("Burgeon", "Цветение", "reaction", []),
    ("Quicken", "Стимуляция", "reaction", []),
    ("Aggravate", "Обострение", "reaction", []),
    ("Spread", "Разрастание", "reaction", []),
    ("Burning", "Горение", "reaction", []),
    ("Shattered", "Разрыв", "reaction", []),
    ("Overloaded", "Перегрузка", "reaction", []),
    ("Wish", "Молитва", "system", []),
    ("Genius Invokation TCG", "Священный призыв семерых", "system", []),
    ("Namecard", "Именная карта", "item", ["Визитка"]),
    ("Quest Item", "Предмет задания", "item", []),
    ("Cooking Ingredient", "Кухонный ингредиент", "item", []),
    ("Character EXP Material", "Опыт персонажа", "item", []),
    ("Talent Level-Up Material", "Материалы повышения талантов", "item", []),
    ("Weapon Ascension Material", "Возвышение оружия", "item", []),
    ("Artifact Enhancement Material", "Улучшение артефактов", "item", []),
    ("Sanctifying Essence", "Священная эссенция", "item", []),
    ("Sanctifying Unction", "Священное масло", "item", []),
    ("Mystic Offering", "Мистическое подношение", "system", []),
    ("Dream Solvent", "Растворитель снов", "item", []),
    ("Crown of Insight", "Корона прозрения", "item", []),
    ("Parametric Transformer", "Параметрический преобразователь", "item", []),
    ("Radiant Spincrystal", "Лучистый кристалл", "item", []),
    ("Stellar Reunion", "Звёздное воссоединение", "system", []),
    ("Anemo", "Анемо", "element", []),
    ("Geo", "Гео", "element", []),
    ("Electro", "Электро", "element", []),
    ("Dendro", "Дендро", "element", []),
    ("Hydro", "Гидро", "element", []),
    ("Pyro", "Пиро", "element", []),
    ("Cryo", "Крио", "element", []),
    ("Vision", "Глаз Бога", "lore", ["Глаза Бога"]),
    ("Delusion", "Глаз Порчи", "lore", ["Глаза Порчи"]),
    ("Gnosis", "Сердце Бога", "lore", ["Сердца Бога"]),
    ("Fatui", "Фатуи", "faction", []),
    ("Harbinger", "Предвестник", "faction", ["Предвестники"]),
    ("Adeptus", "Адепт", "lore", ["Адепты"]),
    ("Archon", "Архонт", "lore", ["Архонты"]),
    ("Traveler", "Путешественник", "character", ["Путешественница"]),
    ("Paimon", "Паймон", "character", []),
    ("Abyss Order", "Орден Бездны", "faction", []),
    ("Knights of Favonius", "Ордо Фавониус", "faction", []),
    ("Qixing", "Цисин", "faction", []),
    ("Teyvat", "Тейват", "location", []),
    ("Mondstadt", "Мондштадт", "location", []),
    ("Liyue", "Ли Юэ", "location", []),
    ("Inazuma", "Инадзума", "location", []),
    ("Sumeru", "Сумеру", "location", []),
    ("Fontaine", "Фонтейн", "location", []),
    ("Natlan", "Натлан", "location", []),
    ("Snezhnaya", "Снежная", "location", []),
    ("Khaenri'ah", "Каэнри'ах", "location", []),
    ("Dragonspine", "Драконий хребет", "location", []),
    ("The Chasm", "Разлом", "location", []),
    ("Enkanomiya", "Энканомия", "location", []),
    ("Night Kingdom", "Царство Ночи", "location", []),
]

# Common gaming slang / informal wording.  These are style warnings, not
# hard errors: an encyclopedic wiki article should use the official term.
SLANG: list[tuple[str, str, str]] = [
    (r"примогем\w*", "Камни Истока", "В статьях HoYoWiki используйте официальное название «Камни Истока»."),
    (r"примогемы", "Камни Истока", "Разговорное «примогемы»; официально — «Камни Истока»."),
    (r"резин\w*", "Первородная смола", "Разговорное «резина»; официально — «Первородная смола»."),
    (r"крутк\w*", "Молитва", "Разговорное «крутки»; официально — «Молитва»."),
    (r"перс(?:ы|ов|ам|ами|ах|а)?\b", "Персонаж", "Разговорное «перс»; официально — «Персонаж»."),
    (r"арт(?:ы|ов|ам|ами|ах|а)?\b", "Артефакт", "Уточните: «артефакт», а не разговорное «арт»."),
    (r"пух(?:а|и|ой|ам|ами|ах)\b", "Оружие", "Разговорное «пуха»; официально — «Оружие»."),
    (r"данж\w*", "Подземелье", "Разговорное «данж»; официально — «Подземелье»."),
    (r"моб(?:ы|ов|ам|ами|ах|а)?\b", "Противник", "Разговорное «моб»; официально — «Противник»."),
    (r"ивент\w*", "Событие", "Разговорное «ивент»; официально — «Событие»."),
    (r"квест\w*", "Задание", "Разговорное «квест»; в HoYoWiki официально — «Задание»."),
    (r"стат(?:ы|ов|ам|ами|ах|а)?\b", "Характеристики", "Разговорное «статы»; официально — «Характеристики»."),
    (r"ульта\w*", "Взрыв стихии", "Разговорное «ульта»; официально — «Взрыв стихии»."),
    (r"хил(?:ить|ю|ит|а)?\b", "Лечение", "Разговорное «хил»; официально — «Лечение»."),
    (r"саппорт\w*", "Персонаж поддержки", "Разговорное «саппорт»; используйте «персонаж поддержки»."),
    (r"билд\w*", "Сборка", "Разговорное «билд»; в статье лучше — «сборка»."),
    (r"нерф\w*", "Ослабление", "Разговорное «нерф»; в статье лучше — «ослабление»."),
    (r"баф(?:ы|ов|ам|ами|ах|а)?\b", "Усиление", "Разговорное «баф»; в статье лучше — «усиление»."),
]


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
    ew = EN_WORD.findall(en)
    rw = RU_WORD.findall(ru)
    if not (1 <= len(ew) <= 6 and 1 <= len(rw) <= 7):
        return False
    if re.search(r"[.!?;:]\s", en) or re.search(r"[.!?;:]\s", ru):
        return False
    if len(en.split()) > 6 or len(ru.split()) > 7:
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


def title_like(en: str, ru: str) -> bool:
    """Conservative filter for proper names / item names."""
    if not termlike(en, ru):
        return False
    if en.lower().strip(" .!?") in COMMON_BAD_EN:
        return False
    if any(ch in en or ch in ru for ch in "|$%{}=[]#@/\\"):
        return False
    if any(ch.isdigit() for ch in en) or any(ch.isdigit() for ch in ru):
        return False
    if en.endswith((".", "!", "?")) or ru.endswith((".", "!", "?")):
        return False
    ew = EN_WORD.findall(en)
    rw = RU_WORD.findall(ru)
    if len(ew) > 4 or len(rw) > 5:
        return False
    # English: every content word should start with a capital letter.
    content = [w for w in ew if w.lower() not in STOP_EN]
    if not content:
        return False
    if any(not w[:1].isupper() for w in content):
        return False
    if content[0].lower() in BAD_FIRST_EN:
        return False
    # Russian: at least the first word should be capitalised.
    if not rw or not rw[0][:1].isupper():
        return False
    if any(ch in BAD_RU_CHARS for ch in ru):
        return False
    return True


def norm_key(text: str) -> str:
    text = text.casefold().replace("ё", "е")
    text = re.sub(r"[^\w\s]", " ", text, flags=re.UNICODE)
    return WS.sub(" ", text).strip()


def clean_term_variant(text: str) -> str:
    text = WS.sub(" ", text).strip()
    text = text.strip(" :;,.!?—-–")
    if not text or any(ch in text for ch in "()[]{}«»\"“”…"):
        return ""
    return text


def clean_name_variant(text: str) -> str:
    text = WS.sub(" ", text).strip()
    if not text or any(ch in text for ch in BAD_RU_CHARS):
        return ""
    if not text[:1].isupper():
        return ""
    return text


def inflect_phrase(phrase: str, limit: int = 240) -> set[str]:
    """Generate likely Russian surface forms for a phrase."""
    words = phrase.split()
    if not words:
        return set()
    if len(words) == 1:
        return {p.word for p in MORPH.parse(words[0])[:8] for p in p.lexeme} | {phrase}

    per_word: list[list[str]] = []
    for word in words:
        forms: set[str] = {word}
        for parse in MORPH.parse(word)[:4]:
            for form in parse.lexeme:
                forms.add(form.word)
        per_word.append(sorted(forms))
    result: set[str] = {phrase}
    for combo in itertools.product(*per_word):
        result.add(" ".join(combo))
        if len(result) >= limit:
            break
    return result


def main() -> None:
    started = time.time()
    core_en: dict[str, tuple[str, str, list[str]]] = {}
    for en, ru, typ, extra in CORE:
        core_en[norm_key(en)] = (ru, typ, extra)

    pair_counts: collections.Counter[tuple[str, str]] = collections.Counter()
    core_examples: dict[str, list[tuple[str, str]]] = collections.defaultdict(list)
    rows = 0

    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    ws = wb.active
    for row in ws.iter_rows(min_row=2, values_only=True):
        rows += 1
        if rows % 100000 == 0:
            print(f"  rows {rows} pairs {len(pair_counts)}", flush=True)
        en = clean(row[0])
        ru = clean(row[1])
        if not en or not ru:
            continue
        if termlike(en, ru):
            pair_counts[(en, ru)] += 1

        # collect examples for core terms
        en_tokens = EN_WORD.findall(en)
        low = [t.lower().strip("'’-") for t in en_tokens]
        seen: set[str] = set()
        for i in range(len(low)):
            for j in range(i + 2, min(i + 6, len(low) + 1)):
                gram = norm_key(" ".join(low[i:j]))
                if gram in core_en and gram not in seen:
                    seen.add(gram)
                    if len(core_examples[gram]) < 40:
                        core_examples[gram].append((en[:400], ru[:450]))
            # single-word terms
            gram = norm_key(low[i])
            if gram in core_en and gram not in seen:
                seen.add(gram)
                if len(core_examples[gram]) < 40:
                    core_examples[gram].append((en[:400], ru[:450]))
    wb.close()

    print(f"corpus rows: {rows}, short pairs: {len(pair_counts)}")

    # direct pair variants, grouped by normalised English side
    variants_by_en: dict[str, collections.Counter[str]] = collections.defaultdict(collections.Counter)
    en_by_key: dict[str, collections.Counter[str]] = collections.defaultdict(collections.Counter)
    for (en, ru), count in pair_counts.items():
        if title_like(en, ru):
            key = norm_key(en)
            variants_by_en[key][ru] += count
            en_by_key[key][en] += count

    terms: list[dict] = []
    used_name_keys: set[str] = set()
    for en, ru, typ, extra in CORE:
        key = norm_key(en)
        used_name_keys.add(key)
        examples = core_examples.get(key, [])[:5]
        ru_variants: list[str] = []
        for value in [ru, *extra]:
            cleaned = clean_term_variant(value)
            if cleaned and cleaned not in ru_variants:
                ru_variants.append(cleaned)
        for candidate, count in variants_by_en.get(key, collections.Counter()).most_common(8):
            candidate = clean_term_variant(candidate)
            if count >= 1 and candidate and candidate not in ru_variants:
                ru_variants.append(candidate)
        if not ru_variants:
            continue
        # Also accept variants found in examples by matching the canonical stem.
        # Keep it simple: generated forms cover the cases; extras cover official
        # alternative wording.
        forms: set[str] = set()
        for variant in ru_variants:
            forms |= inflect_phrase(variant, limit=120)
        forms = {f.casefold().replace("ё", "е") for f in forms if f}
        en_forms = [en]
        if not en.endswith(("s", "S")):
            en_forms.append(en + "s")
        terms.append({
            "id": key.replace(" ", "-"),
            "en": en_forms,
            "ru": ru_variants,
            "ruForms": sorted(forms),
            "type": typ,
            "examples": examples,
        })

    # Proper names / item names from high-confidence short pairs.
    names: list[dict] = []
    for key, ru_counts in sorted(
        variants_by_en.items(), key=lambda kv: -sum(kv[1].values())
    ):
        if key in used_name_keys:
            continue
        en_candidates = en_by_key.get(key, {})
        if not en_candidates:
            continue
        en = max(en_candidates, key=lambda x: (len(x.split()), en_candidates[x]))
        ru_clean = [
            cleaned for ru, _c in ru_counts.most_common(5)
            if (cleaned := clean_name_variant(ru))
        ]
        if not ru_clean:
            continue
        ru_best = ru_clean[:1]
        # Skip generic UI labels and sentence fragments.
        if norm_key(en) in COMMON_BAD_EN:
            continue
        if any(word.lower().strip("'’-") in GENERIC_NAME_WORDS for word in EN_WORD.findall(en)):
            continue
        if len(en.split()) == 1 and EN_WORD.findall(en)[0].lower() in STOP_EN:
            continue
        if sum(ru_counts.values()) < 1:
            continue
        names.append({
            "id": key.replace(" ", "-"),
            "en": [en],
            "ru": ru_best,
            "ruForms": sorted({f.casefold().replace("ё", "е") for f in ru_best}),
            "type": "name",
            "count": sum(ru_counts.values()),
        })
        if len(names) >= 20000:
            break

    for entry in MANUAL_NAMES:
        if any(existing.get("id") == entry["id"] for existing in names):
            continue
        names.append(
            {
                **entry,
                "ruForms": [form.casefold() for form in entry.get("ru", [])],
            }
        )

    slang = [
        {"pattern": pattern, "suggestion": suggestion, "message": message}
        for pattern, suggestion, message in SLANG
    ]

    payload = {
        "meta": {
            "built": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "source": str(XLSX),
            "corpusRows": rows,
            "shortPairs": len(pair_counts),
            "terms": len(terms),
            "names": len(names),
        },
        "terms": terms,
        "names": names,
        "slang": slang,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"written {OUT} ({OUT.stat().st_size/1024/1024:.2f} MB)")
    print(f"terms: {len(terms)}, names: {len(names)}, elapsed: {time.time()-started:.0f}s")
    for term in terms[:12]:
        print(" ", term["en"][0], "=>", term["ru"][:3], "| forms:", len(term["ruForms"]))
    print("names sample:")
    for name in names[:15]:
        print(" ", name["en"][0], "=>", name["ru"][:2])


if __name__ == "__main__":
    main()
