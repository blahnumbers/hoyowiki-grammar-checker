# Amounts written in the code (step 3 of docs/plan-reward-js.md)

reward.js pays 81 rows with amounts typed into the code (`flatRow(…, reward,
localization)`) instead of reading the Rewards 2.2 sheet.  The scoring notes
say every number must come from the sheet or a recorded decision.  Each one,
checked against the sheet row of the same category and the notes
(2026-12-08).  "loc —" in the sheet means localization = original.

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

## B. Not in the sheet, confirmed in docs/scoring-notes.md

Kept as they are, moved into one table of decisions in the code.

| Rows | Amount | Decision |
|---|---|---|
| Voice-Over, Character Archive | 100 / 100 | Rewards 2.2 is 100; 300 is the old limit |
| Teyvat's Resources Location | 20 / 10 | "rates that exist only in code, confirmed" |
| Prime Ice Construct Archive | 20 / 10 | same |
| Ways to Obtain | 20 / 10 per row, else 10 / 10 per cell | same |
| Special Currency rows | 10 / 10 per row | Teyvat's Resources (owner, 2026-12-05) |
| Forging / Alchemy / Cooking (resources, weapons) | 50 / 40 per table | Crafting / Forging tables |
| Quest Additional Information, Post quest interactions | 20 / 20 | 20 per section (sheet 20/Section, loc —) |
| Related Quests | 20 / 10 per section | "a quest added to … Related Quests is 10, not 20" |
| Media (enemies) | 50 / 40 per entry | the Media rule |
| Error-correction mode | 10 / 10 | the base edit reward |
| Gallery, 10 per added image (any category) | 10 / 10 | the gallery fallback; the sheet's gallery rows say 10/image |

## C. Different from the sheet: owner's choice

| Rows | Code pays | Sheet says |
|---|---|---|
| Loot, Enemies & Monsters | 20 / 10 | 20/Section, loc — (= 20 / 20; domains' Loot is 20 / 20) |
| Animations, Wildlife and Enemies | 10 / 5 per GIF | 10/GIF, loc — (= 10 / 10) |
| Walkthrough, Quests | 50 / 40 once per module | 50 per step |
| Quest objectives | 50 / 50 once | 10–50 for all objectives (a range) |

## D. Not in the sheet, no recorded decision: owner confirms or corrects

| Category | Rows (code pays) |
|---|---|
| Travelers' Tales | Quest Information 50 / 30; Location 20 / 10; Dialogue 5 / 5 per story; Chronicle Log 20 / 20; Diary entry 10 / 10 |
| Card Box | Soundtrack 20 / 10; Source 20 / 10 (Action Cards' Source is 30/20, loc 10) |
| Weapons | Source 20 / 10; Related Weapons 20 / 10 |
| Nations / Affiliations | Mentions 40 / 30 (NPC's rate) |
| Offering | Additional Capabilities 50 / 50; Electrograna 20 / 10; Miscellaneous 20 / 10; World Quests 10 / 5 per quest; Chronicles 20 / 10 |
| Enemies & Monsters, Wildlife | Teyvat Interactive Map 10 / 10; Tutorials 20 / 10 (Teyvat's Resources: 10 / 10 per tutorial); Location 20 / 20; Achievements 20 / 10 (Quests: 10 / 5 each); Music 20 / 10; Additional Information 20 / 20 |
| Dressing | Event 20 / 10; Related Items 20 / 10 (Nations' rate) |
| Teyvat's Resources | Exchange (event shop) 20 / 10 |
| Character Cards | Card Shop in Properties 20 / 10 (Card Box's Shop rate; no Character Cards row) |
