# Amounts written in the code (step 3 of docs/plan-reward-js.md)

reward.js pays 81 rows with amounts typed into the code (`flatRow(…, reward,
localization)`) instead of reading the Rewards 2.2 sheet.  The scoring notes
say every number must come from the sheet or a recorded decision.  Each one,
checked against the sheet row of the same category and the notes
(2026-12-08).  "loc —" in the sheet means localization = original.

**In the code (2026-12-09):** every amount that is not read from the sheet
is in one table, `DECIDED_RATES` in reward.js, with its decision; rows use
`decidedRow(module, key, …)`, and `rateFor(key)` reads either that table or
a sheet row id (`2.2/…`).  Domain and Firearm keep their own tables in
`scoring/domain.js` and `scoring/firearm.js`.  Two amounts stay formulas:
Cooking Ingredient articles (10 × tables / 2, / 3) and the Offering size
tiers (read from the sheet's tiers).

## A. Same as the sheet: read from the sheet

No amount changes; the number now comes from the sheet row named
(`sheetFlatRow`, 29 rows).

| Rows | Category | Amount | Sheet row |
|---|---|---|---|
| Shop (Card Box, Action Card shop) | Card Box | 20 / 10 | card-box/shop |
| Shop (5 places) | Dressing | 20 / 10 | dressing-group/shop |
| Relationship | Character Archive | 40 / 20 | character-archive/relationship |
| Quest Description | Character Archive | 80 / 60 | character-archive/quest-description |
| Text | Books | 60 / 60 | books/text |
| Properties, Quest Information | Quests | 50 / 30 | quests/properties |
| Starting Location | Quests | 20 / 10 | quests/starting-location+additional-location |
| Rewards (per quest) | Quests | 10 / 5 | quests/rewards |
| Achievements (per row) | Quests | 10 / 5 | quests/achievements |
| Guide | Enemies | 100 / 70 | enemies-monsters/guide |
| Challenge Information | Echoes | 50 / 50 | echoes/challenge-information |
| Recommended Characters | Weapons, Artifacts | 50 / 40 | weapons, artifacts/recommended-characters |
| Events (per event) | Teyvat's Resources | 100 / 70 | teyvats-resources/events |
| Overview | Nations, Definitions | 20 / 10 | nations, definitions/overview |
| Relationships (NPC visited worlds; Affiliation known members) | NPC, Affiliations | 30 / 20 | npc/relationships, nations+affiliation/relationships |
| Related Items (NPC related books) | NPC | 20 / 10 | npc/related-items-related-quests |
| Relationships (Nations, Affiliations, Definitions Properties) | Geography | 30 / 20 per row | nations+affiliation/relationships |
| Friendly Fracas + Serious Showdown | Character Cards | 150 / 100 once | character-cards/character-invitation-challenge |
| Dynamic Skin (module fallback) | Character Cards | 30 / 20 | character-cards/properties-dynamic-skin |
| World Quests, Chronicles | Offering System | 10 / 5 per quest, 20 / 10 | offering/meeting-points, offering/meeting-points-chronicles (were listed in D) |
| Offering (by size) | Offering System | 100 / 70, 150 / 100, 200 / 140 | offering/properties tiers |
| Event EXP events | Teyvat's Resources | 100 / 70 per event | teyvats-resources/events |

## B. Not in the sheet, confirmed in docs/scoring-notes.md

Kept as they are, moved into one table of decisions in the code.

| Rows | Amount | Decision |
|---|---|---|
| Voice-Over, Character Archive | 100 / 100 | Rewards 2.2 is 100; 300 is the old limit |
| Teyvat's Resources Location | 20 / 10 | "rates that exist only in code, confirmed" |
| Prime Ice Construct Archive | 20 / 10 | same |
| Ways to Obtain | 20 / 10 per row, else 10 / 10 per cell | same |
| Teyvat's Resources Properties sections (Obtaining, Usage, Related Items, Ascension, Furnishing, Conversion, Stardust / Starglitter / Genesis exchange, Available Items, Rewards) | 20 / 10 per table | Teyvat's Resources (owner, 2026-12-05) |
| Teyvat's Resources Purchases, Transmutation | 20 / 10 for one row, 10 / 5 per row for more | same |
| Teyvat's Resources Other Ways | 10 / 10 per cell | same |
| Teyvat's Resources Tutorials | 10 / 10 per row | same |
| Teyvat's Resources Exploration Potential / Ability | 50 / 40 per table / 20 / 10 | same |
| Teyvat's Resources Location without a picture | 10 / 10 | same |
| Teyvat's Resources Events (ordinary resources) | 50 / 40 per table | same |
| Forging / Alchemy / Cooking, more than three tables | 20 / 10 per table | same |
| Special Currency rows | 10 / 10 per row | Teyvat's Resources (owner, 2026-12-05) |
| Forging / Alchemy / Cooking (resources, weapons) | 50 / 40 per table | Crafting / Forging tables |
| Quest Additional Information, Post quest interactions | 20 / 20 | 20 per section (sheet 20/Section, loc —) |
| Related Quests | 20 / 10 per section | "a quest added to … Related Quests is 10, not 20" |
| Media (enemies) | 50 / 40 per entry | the Media rule |
| Error-correction mode | 10 / 10 | the base edit reward |
| Gallery, 10 per added image (any category) | 10 / 10 | the gallery fallback; the sheet's gallery rows say 10/image |

## C. Different from the sheet: decided (owner, 2026-12-08)

| Rows | Was | Now |
|---|---|---|
| Loot (Wildlife; Enemies & Monsters) | 20 / 10 | 20 / 20, the sheet row |
| Animations (Wildlife, Enemies) | 10 / 5 per GIF | 10 / 10 per GIF, the sheet row |
| Walkthrough (Quests) | 50 / 40 once | 50 / 40 per step: a row of the steps table, not of a table under another heading (8854: 50 steps) |
| Quest objectives | 50 / 50 once | 10 / 10 per objective (list item, else table row), at most 50 |

Found on the way: pictures inserted as `<custom-image>` (the API's markup)
were not counted in free-form sections, so a section of GIFs only was
"empty" and Animations paid nothing in the article view and the audit.

## D. Not in the sheet: decided (owner, 2026-12-09)

All amounts below were confirmed by the owner on 2026-12-09; the one
correction was Enemies / Wildlife Location, 20 / 20 → 20 / 10.  Examples
for each are in the golden corpus (owner's articles, 2026-12-08).

Headings as the code recognises them (Russian / English; most also other
languages).

| Category | Section (heading) | Code pays |
|---|---|---|
| Travelers' Tales | each story: «Информация о (скрытом) задании» / Quest Information | 50 / 30 per story (sheet: Quests Properties); one row × stories |
| Travelers' Tales | «Начальная точка» / Starting Location, Location | 20 / 10 per story (sheet: Quests Starting Location) |
| Travelers' Tales | dialogue | decided: the check list's Anecdotes sheet (sum of the entry's stories), only when a dialogue is found and changed; the 5 / 5 is gone |
| Travelers' Tales | «Запись в путевом дневнике» / Chronicle Log | decided: 20 / 20 per story (owner, 2026-12-09) |
| Travelers' Tales | «Связанные персонажи» / Related Characters | 20 / 10 per story (sheet: Quests Related NPCs); the 10 / 10 Diary entry path is gone |
| Card Box | Details: «Саундтрек» / Soundtrack | 20 / 10 |
| Card Box | Details: «Источник» / Source | decided: nothing of its own; the Card Shop pays |
| Character Cards | Properties: «Карточный магазин» / Card Shop | 20 / 10 (Card Box's Shop) |
| Weapons | «Источник», «Получение» / Source | 20 / 10 |
| Weapons | «Связанное оружие» / Related Weapons | 20 / 10 |
| Affiliations | module «Упоминания» / Mentions | 40 / 30 per mention (NPC's rate) |
| Offering System | «Дополнительные возможности» / Additional Capabilities | 50 / 50 |
| Offering System | «Электрогранум» / Electrograna | 20 / 10 |
| Offering System | «Разное», «Прочее» / Miscellaneous | 20 / 10 |
| Wildlife | «Интерактивная карта Тейвата», «Рыбалка» / Teyvat Interactive Map | 10 / 10 |
| Enemies, Wildlife | «Обучение» / Tutorial | 20 / 10 per row (Teyvat's Resources: 10 / 10) |
| Enemies, Wildlife | «Местоположение» / Location | 20 / 10 (was 20 / 20) |
| Enemies, Wildlife | «Достижения», «Хроники доблести» / Achievements | 20 / 10 (Quests: 10 / 5 each) |
| Enemies, Wildlife | «Музыка» / Music | 20 / 10 |
| Enemies, Wildlife | «Дополнительно» / Additional Information | 20 / 20 |
| Dressing (outfits, gliders) | an event section («Событие», Popularity gift…) | 20 / 10; no article has one (event gliders keep it in Media): kept as is |
| Dressing | «Связанные предметы» / Related Items | 20 / 10 (Nations' rate) |
| Teyvat's Resources (event items) | «Праздничные покупки» / exchange shop | 20 / 10 |

## E. In the code, no decision found: owner confirms or corrects

| Rows | Code pays | Note |
|---|---|---|
| Dressing Description | 60 / 60 for Wind Gliders and Outfits, 100 / 100 for other Dressing | in the code since 1.11.36; no sheet row, no recorded decision |
