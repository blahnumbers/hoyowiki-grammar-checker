# Reward scoring notes

**Source of truth:** the Rewards 2.2 tab of the team's rewards spreadsheet
(including its cell comments), imported by `tools/parse_rewards.py`, plus the
decisions below.  The decisions record what the spreadsheet does not say, or
where the team pays differently from its wording.  Every number in the code
must come from one of the two; a number with no source here or in the sheet
is a bug.

HoYoWiki's own per-module caps (`default_module_score`, `data/rewards/max_scores.json`)
are **not** a source of rewards: the backend is rarely updated and still holds
old 2.1 values (e.g. Character Archive Voice-Over 300).

Decisions are dated; add new ones at the end of the relevant section.

## General

- A `-` in the sheet's localization column means **localization = original**
  (used where localizing means writing the section from scratch). (2026-12-04)
- Moderator audit and writer editor must pay exactly the same; there are no
  audit-only rates. (2026-12-04)
- Every reward is rounded **up** to a full ten (131 -> 140), including word-based
  lore and TCG Skills (9 x 15 = 135 -> 140). (2026-12-05)
- The moderator audit pays each module with the editor's code
  (`scoreModuleEdit`): the published revision is the base, the pending
  revision the result. HoYoWiki's limits no longer change audit amounts.
  (2026-12-05)
- "Per section" rates pay every new titled section (four new headed tables
  in an archon quest's Additional Information at 20/Section = 80).
  (2026-12-05, from the audit's existing behaviour)
- Teyvat's Resources Tutorials "10/Tutorial": 10 / 10 per table row, in a
  Tutorials module and in a Tutorial section of Properties. (owner,
  2026-12-05)

### Teyvat's Resources (owner, 2026-12-05)

- Properties sections pay per table (20/10 each), not once per section.
- Forging / Alchemy / Cooking: 50/40 per table; 20/10 per table when the
  article has more than three tables of that kind.
- Cooking Ingredient articles (tag 4217): all cooking tables together pay
  10 x tables / 2, localization 10 x tables / 3, rounded up to a ten (sheet
  comment on Cooking/Alchemy/Forging; 1915 Butter: 20 tables = 100 / 70).
- Events: 50/40 per event table in ordinary resources (Awakening Material,
  11775); 100/70 per event in Event EXP articles (tags 4229/4230, 11774).
- Special Currency (tag 4226): everything in Properties pays 10/10 per data
  row, except Other Ways / Other Sources, which keeps 10/10 per cell as in
  every resource article (the wiki's rule; 3485 Primogem: 26 cells = 260).
  Each heading counts as its own section (7309: 7 + 22 rows; 336 Genesis
  Crystal: 21 + 13 + 1). The Properties module is recognised by its id (41)
  even when renamed ("Сокровищница" in 3678). A title-only table such as
  "Source" pays nothing.
- Editor and moderator audit use the same rows as the article view: the
  module is scored before and after the change, and each row group (Forging,
  Usage, a currency section…) pays what it gained. A change that adds no
  table or row is the base edit reward.
- Rates that exist only in code, confirmed as they are: Location 20/10 per
  table with a picture, 10/10 without; Purchases and Transmutation 20/10 for
  one row, 10/5 per row for more; Ways to Obtain 20/10 per row of a
  two-column table, else 10/10 per cell; Other Ways 10/10 per cell;
  Exploration Potential 50/40 per table; Exploration Ability 20/10; Prime
  Ice Construct Archive 20/10; Event EXP articles 100/70 per event.
- An edit to filled Attributes is 10 / 10, like any Abstract change, also in
  TCG where filling them is 20. (owner, 2026-12-05)
- **Base edit reward: 10 / 10.** Any change that no specific rate pays earns
  the base edit reward, in every mode and for new content too. There are no
  "this pays nothing here" cases; the sheet rates and the decisions in this
  file are the cases that pay more. (owner, 2026-12-05)
  - Once per changed module. Inside a container module (Properties /
    Details) scored section by section, once per changed section that no
    rate pays. A container with no paid section is one module: its
    module-level rates apply first (an Overview pays per row), then the base.
  - Examples: Trials of a Quest or Special domain (no Trials rate in those
    types), "Related Domains" in a domain's Properties, "Related Entries" in
    Definitions Properties, an Affiliation's members module.
  - Not paid by the base: a gallery (10 per added image; new picture URLs
    alone are no edit), lore paid by words or the check list (waits for the
    writer's choice), an article without modules (only its name).
  - Abstract (Icons & Description) and Attributes keep their own amounts
    (`ABSTRACT_RATE`, `ATTRIBUTES_RATE`, both 10 / 10 today), separate from
    `BASE_EDIT_RATE` so each can change on its own.

### One scorer for every mode (2026-12-06)

The rules exist once, as "the rows of a module in a given state"
(`articleModuleRows` and the markup scorers in `MARKUP_SCORERS`). One
function, `scoreModuleEdit`, pays a module in every mode: the rows of the new
state minus the rows of the old state, per row group (rule and section).

- Article view: the published page's API modules (read exactly as the audit
  reads a revision) over an empty old state. Only page-level choices stay in
  the article view: include, manual amounts, staff notices, Ascend reuse, the
  error/unpublished modes, check lists.
- Editor: the editor's modules over the state at the start of the edit.
- Moderator audit: the pending revision over the published one. The card's
  breakdown lists the scorer's own rows.
- A free-form module is read from its markup (`moduleAtState`); a component
  module from its content (`moduleAtContent`), built the same way from the
  editor and from the API. Every count a rule reads comes from that state,
  never from the published page.
- Without a gain, a change pays a fallback: Gallery 10 per added image,
  Abstract and Attributes their own amounts, anything else the base edit
  reward. Lore is paid by words or the check list instead.
- A section or module that already existed and was only changed pays the
  base edit reward, never its rate again: a rewritten book Text is 10, not
  60; a quest added to an existing Related Quests section is 10, not 20. The
  old editor and audit paid the rate again; that was wrong. (owner,
  2026-12-06)
- The base edit reward is paid once per module, or once per changed section
  in a Properties / Details container.
- A new rule goes into the rows function only; the three modes follow. Do
  not add mode-specific amounts in `scoreModuleEdit` or in the article view.
  `tests/golden-node.mjs` scores every corpus article with the core on Node
  (`tests/helpers/core-node.mjs`: the extension's scoring files in a jsdom
  window) and compares it with the snapshots; it also audits each one as a
  first fill and checks the audit pays what the article view pays, in every
  category.
- The audit total is rounded up to a full ten like the other modes; where the
  sheet gives a range, the audit suggests the lower end.
- Game Mechanics (Tutorial) articles: the check list is the whole article's
  reward in the audit too (first fill).
- A quest's Additional Information: every heading opens a section (20 per
  section), in every mode (11530: four H3 sections = 80). (owner, 2026-12-06)
- The check list (Wiki Translation Check List, the live Google Sheet) names
  an amount for an article, not whether its section was written. A quest's
  check-list dialogue amount is paid only when the article has a Dialogue
  section with content (6402 has none: no dialogue reward, was 60; 8845 the
  same, was 290); in the audit and the editor only a changed dialogue module
  is paid. (owner, 2026-12-07)
- The check list is read only from the live sheet (downloaded by the
  background script, refreshed every 6 hours). The extension ships no copy;
  when it cannot be downloaded the panel says so. Tests use their own copy
  (`tests/golden/fixtures/checklist.json`) and never download the sheet.

## Overview

- **The old 100/200 "depending on size" Overview rate is cancelled.**
- Overview is paid **20 per functional table row** (localization: **10**).
- A words-only header row is not a functional row.
- This applies to Overview/Properties/Details modules in NPC, Geography
  (Nations), Groups (Affiliations) and Definitions articles.
- Confirmed as correct current behaviour on 2026-12-04, although the sheet now
  says "20/table".

## Nations, Affiliations, Definitions: Properties

(owner, 2026-12-06) The Properties module ("Подробности") is scored from its
markup, the same way in the article view, the editor and the audit
(`geographyPropertiesRows`):

- **20 / 10 per table row**, section by section, whatever the heading says.
  Ли Юэ (3797): Персонажи 2 rows = 40 / 20, Оружие 3 rows = 60 / 30, every
  other one-row table 20 / 10, the map 20 / 10; 25 tables, 28 rows =
  560 / 280. A row counts when it is functional, as the Overview rule always
  had it: an entry, a link or the map button; a words-only title row or an
  empty editor placeholder does not.
- Relationships tables (two columns: names, then text; "Известные члены" /
  "Notable Members" too, a one-row table as well) pay **30 / 20 per row**
  (`GEOGRAPHY_RELATIONSHIP_RATE`). Masters of the Night-Wind (6998), Russian:
  9 members + 1 "Связи" row = 300 / 200, "Область" and "Связанные предметы"
  20 / 10 each.
- Related Items (Related Books and Items, Related Quests): 20 / 10 per
  section.
- A Media section keeps the Media rule: 50 / 40 per entry with an image,
  20 / 10 for a link only.
- A section with text and no table: the base edit reward 10 / 10.
- Cards are never lore words here: a lore heading inside Properties
  ("Области", "Area", "Задания Архонтов") does not make the module lore.
- An edit pays what each row group gained (a new row 20 / 10).

## Lore words

(owner, 2026-12-06) Lore paid by words counts the module's markup in every
mode; each entry (card or inline link) is one word. Words are separated at
block tags (a heading followed by a paragraph is two words, not one).

## Relationships

For NPC, Nations, Affiliations and Definitions articles a table is a
**Relationships** table by its shape (owner, 2026-12-06):

- two columns in every row;
- left column: a card or a short name;
- right column: text, which may link articles inline (a text-style entry) but
  holds no cards. A row with cards on the right ("4★ || cards") is a list,
  not a relationship.

The section title does not have to be literally "Relationships".

- NPC: **30 per relationship** (localization **20**).
- Nations/Affiliations, Definitions: also 30 / 20 per row, see above.
- Character Archive: **40 per relationship** (localization **20**). (2026-12-04)

## Character Archive

- Voice-Over: **100** as in Rewards 2.2; 300 is an old 2.1 / site-cap value and
  is never paid. NPC Voice-Over stays 30 each. (2026-12-04)
- Artifact Recommendations, 2+2 sets: `min(ceil(n / 2) * 50, 200)` for n
  suggestions (1-2 = 50, 3-4 = 100, 5-6 = 150, 7+ = 200); localization in
  the same steps: 30 / 70 / 100 / 140. (2026-12-04)
- Counting artifact recommendations (2026-12-05): in the artifact block, a
  recommendation is a table row whose first cell starts with artifact
  entries. One entry = a full set; two or more = one 2+2 suggestion. Rows
  that start with text (bonuses, notes, "where to find") are not counted.
  Works for one table per suggestion (English: a 2-piece/2-piece table with
  four sets is one suggestion) and several per table (Russian). Examples:
  11827 (1 suggestion), 2850 ru (4), 2850 en (1).
- Weapon recommendations are paid per unique weapon: a weapon listed under
  two roles (support and main DPS) is paid once. Example: 2850 ru lists 16,
  11 unique. (2026-12-05)
- Editor and audit pay only recommendations added since the baseline (new
  weapons, sets, 2+2 suggestions, teams, a new Talent Overview). The 2+2 rate
  is tiered by the total, so an edit pays the step between the old and new
  tier: a third suggestion pays 100 - 50 = 50 / 70 - 30 = 40, a second pays 0.
  A change that adds no recommendation (notes, stats) is a content edit.
  (2026-12-05, confirmed by owner)
- Lore module ("Лор"; RU uses it for "Взаимоотношения с персонажами"):
  40 / 20 per relationship and 80 / 60 per quest description, counted in
  the module's markup.  A relationship is one text block: a voice-over, a
  Serenitea Pot dialogue, a story, an announcement... all paid alike under
  the relationships heading (owner, 2026-12-05).  A block opens with a bold
  gold line ("Сандроне об Алене Гильотене:", "About Cyno: Jokes"); blocks are
  counted by that line, not its wording and not by character cards (10920
  ru: 30 blocks, 28 cards).  NPC relationships are another rule (30 per
  relationship); Character Archive is 40 / 20.
- Other languages (10920): every gold line of the lore module counts except
  under quest sections, which pay per quest.  Italian splits relationships
  under two headings (the Harbingers have their own: 3 + 16 = 19) and its
  Archon Quests have gold labels ("Personaggi correlati:", not paid);
  Vietnamese ("Câu Chuyện", 19) and French ("Relations", 16) have no
  headings.  Gold varies slightly (vi rgba(255,230,153)).
- Module names: a module is named by its own title; the English page names
  only unknown titles, by module id, never by position (language teams fill
  different modules: 10920 vi had its recommendations named Voice-Over).
  "Story" titles ("Câu Chuyện", "Histoire", "Kisah"...) are Description on a
  story component and Lore on a free-form module.
- Recommendations block headings are matched in ru, en, it, vi, es and pt
  (owner: add languages' strings; list in docs/localized-strings.md).
- Teams (owner, 2026-12-05): **20 / 10 per team** (the sheet's 30 / 20 is
  changed in tools/normalize_rewards.py), plus a fixed **100 / 70 Teammate
  Recommendations** once when the module has a block of suggested teammates
  (ru "Рекомендации по отрядам" / "Рекомендации по персонажам", es
  "Compañeros de equipo": characters with why they fit).  Teams are paid
  from the block that shows whole teams: ru "Примеры отрядов", it "Team
  consigliati", vi "Đề Xuất Đội Hình", pt "Recomendação de Times".  One team
  per table row with cards (a row without cards is a label), or per
  paragraph of cards only (pt: four in one row).
- Modules laid out as one big table (es, pt) work; a label column ("3★",
  "4 piezas", "2 + 2 piezas") is skipped and each cell after it is one
  suggestion.  10920 ru: the "Рекомендации по персонажам" rows were paid as
  artifact sets (5 + 5 2+2); now teammates, artifacts 2 + 2.
- Portuguese keeps the Talent Overview as a module of its own ("Visão Geral
  do Personagem", 9122): it is the Talent Overview (owner).
- Lore module sections (owner, 2026-12-05): top-level headings are
  relationships, quests, or other text.  A section whose heading is not
  recognised and that has gold lines is flagged with the picker
  (Relationships / Quest descriptions / not paid / part of the section
  above) and pays nothing until picked: "when the format cannot be read
  reliably, ask".  Text-only sections (intro, quotes) are not flagged.  10920
  it: "Gli Undici Messaggeri dei Fatui" (the Harbingers' relationships).
- Quest descriptions, 80 / 60 per logical quest block (owner): with
  sub-headings (ru, en, it 2850) one per sub-heading with a card under it
  (2850 en: 7, was 12 with "World Quests", "None", "Other References" and
  bulletin boards); without (it 10920, 4022) one per bold title followed by
  a summary paragraph: the summary opens a batch of acts (10920: 4, 4022:
  Acts III/IV and V = 2).  Not "quest cards / 2": 4022 has one card in its
  second block.  The editor and the audit count the old and the new
  markup and pay what was added (a new relationship = 40 / 20).
- Gallery: 10 per image, the main picture included (11163: 1 + 7 = 8).  The
  audit counts it too.
- Lore by the check list or by words (all categories): one calculation for
  all three modes.  Each "Lore" sheet row is paid once, to the first
  matching lore section; the sheet value is fixed and paid for the original
  and the localization alike (owner, 2026-12-10: 7428 Lore was 700/410, the
  410 being 0.8 x 0.7 per English word); the special
  lore author is paid by words (RU x0.8, EN x0.65, localization 70%).  An
  edit that extends a lore section pays the share of words it added.
- All three modes agree on the Character Archive test articles (11163,
  11827, 2850 ru/en). (2026-12-05)

## Timeline

- **100 / 100** in every mode: article view, editor and audit (not in the
  sheet; team practice). (2026-12-04, all modes 2026-12-05)

## Offering

- Properties by size: 100 / 150 / 200 for 5-10 / 10-15 / 15+ levels
  (Rewards 2.2), localization **70 / 100 / 140** (the sheet only says
  "70-140"). (2026-12-05)

## Firearm

- Rules live in `extension/content/scoring/firearm.js` (all modes); modules
  are recognised by template id (10162 Attributes, 10163 Gallery, 10164
  Firearm Customization).  Firearm Customization 50 / 40 (Rewards 2.2).

## Crafting / Forging tables

- Every Crafting/Forging table is paid **50 / 40** (sheet: Cooking/Alchemy/Forging),
  in materials and weapons alike. Several tables are paid separately (article
  7193 is an example of this unusual layout). (2026-12-04)
- Teyvat's Resources with more than three tables of one kind (Forging,
  Alchemy or Cooking) pay 20 / 10 per table instead; Cooking Ingredient
  articles have their own cooking rule (see Teyvat's Resources).
  (owner, 2026-12-05)

## Guide vs Tutorial

- The extension cannot tell a writer-made Guide from an in-game Tutorial;
  Guides are practically no longer written. No automatic Guide detection: a
  Tutorial is always paid as a Tutorial. A manual "this is a Guide" choice may
  be added to the panel later. (2026-12-04)
- Enemies & Monsters: the sheet keeps a separate Guide rate (100 / 70). On
  2026-12-05 none of the 427 enemy articles had a Guide section (en-us and
  ru-ru checked); only a section literally titled "Guide" gets that rate.

## Domains

- Additional Information: each entry is 10 / 10, whatever its free-form title
  (trial features, trial description, ley line disorder…). Example: 11970.
  (2026-12-05)

Rules live in `extension/content/scoring/domain.js` and are used by all three
modes. The domain type comes from the page's Type filter id
(`filter_values.filter_key_67`), which is the same in every language:

| id | type | Trials |
|---|---|---|
| 4391 | Domain of Forgery | 150 / 80 |
| 4389 | Domain of Mastery | 150 / 80 |
| 4390 | Domain of Blessing | 80 / 40 |
| 4392 | Trounce Domain | 80 / 40 |
| 4393 | Quest Domain | — (no Trials) |
| 4394 | Special Domain | — (no Trials) |

Other sections, the same in every domain type (2026-12-04):

| section | reward / localization |
|---|---|
| Recommended Elements | 20 / 10 per row |
| Trial Characters | 20 / 10 per row |
| Monster List | 20 / 10 per row |
| Rewards (any domain, incl. a bare rewards table in Properties) | 20 / 10 per row |
| Location | 20 / 10 |
| Trial Features, Ley Line Disorder, Trial Description | 10 / 10 each |
| Loot | 20 / 20 |
| Icons & Description, Attributes | 10 / 10 each |
| Additional Information | 10 / 10 per record |
| Gallery | 10 per image |

The Russian name of Domain of Forgery is «Подземелье воли»; there is no
"Domain of Will".

## Modes and languages

Section recognition must work the same in:

1. the article view;
2. the writer editor (delta and whole article);
3. the moderator audit.

Every language version is scored on its own content, in every mode.  The
language teams write their own pages (different sections, different data), so
nothing is counted from the English article (owner, 2026-12-05).  The English
article is used only to name a module whose localized title is unknown.

The canonical English section name is used for matching, so the rule must not
depend on the UI or article language.  Common localized headings belong in
SECTION_EN (7193 Italian: "Banco della creazione dell'Alchimista" is a
crafting table).

Unrecognised headings (owner, 2026-12-05).  A heading under no recognised
section that holds content is flagged in the panel banner, in every mode,
with a picker of the sections the article's category pays, plus "part of the
section above" and "not a paid section".  The choice:

- scores the section at the chosen rate, and the row is marked "chosen by
  hand";
- is saved only in this browser (chrome.storage.local, `hwgcSectionChoices`),
  per article language, category and heading, so it applies to every article
  with that heading; Settings lists the choices (delete, copy the list);
- is a fallback for recognition failures, not a way to score: a moderator who
  sees a hand-picked section where a recognised heading exists sends the
  article back.  Writer and moderator choices are separate (per person).

The editor keeps a module's markup in its baseline and scores the old state
again with the current choices, so a choice never pays existing content as
new.  Headings inside a recognised section (item names under Forging) are
not flagged: they stay part of that section.  The golden corpus records the
flagged headings of each article.  Done for Teyvat's Resources.  Prefer language-independent ids from
the page JSON (menu_id, filter value ids) over names.
- Editor: a module's score is calculated only when the writer confirms it.
  While a module is open (pencil clicked, not yet confirmed or cancelled)
  the panel keeps the score of its last confirmation. Writers often paste
  large chunks from other articles and edit them in place, so a live score
  would be misleading. (owner, 2026-12-05)
- Editor base: the editor pays the draft's delta over the published article,
  exactly like the moderator audit, not over a per-browser-session base taken
  when Edit was clicked.  Rewards are always assigned on published -> new, so
  a continued draft shows its full amount.  The draft is read from the
  editor's own store, which changes only on Confirm, so an open module keeps
  its last confirmed state by itself.  «База» still resets the comparison
  point to "now". (owner, 2026-12-07)
- Editor details that follow from the published base: content pushed by
  staff (the editor's content notification) is measured from the state it
  was pushed in, so only the writer's own changes to it pay; the
  whole-article estimate pays it nothing.  A loaded rejected version is the
  writer's own unpaid work and is paid over the published article like any
  draft.  Abstract filters and icon count as an Abstract change in the
  editor and in the audit alike.
- Column-width warning (owner, 2026-12-07): only free-form (`customize`)
  sections, whose tables the writer builds; the wiki lays out the tables of
  its own sections.  Only stored widths count (a dragged column), never the
  widths the browser draws.
- Icons and pictures in structured lists are never content (owner,
  2026-12-07): they are wiki-managed article cards, a writer cannot edit
  only an icon.  Only the items' other fields count as a change.
- "Site limit" note (owner, 2026-12-08): never on free-form sections.  The
  bundled HoYoWiki limits (data/rewards/max_scores.json, 2026-11-27) hold
  50 for a free-form section's first fill, so long Properties / Lore
  sections were always flagged (9355 ru).  Structured sections keep it.
- Team recommendations (owner, 2026-12-08, confirms 2026-12-05): the fixed
  Teammate Recommendations (100 / 70) is paid once per article even when
  the article has a teammates block per role (11609); every team example
  adds 20 / 10 on top (11661: 100 + 5 x 20).
- Travelers' Tales (owner, 2026-12-09): Quest Information, Location,
  Related Characters and Chronicle Log per story, one row each with the
  number of stories; hidden quests («Информация о скрытом задании») are
  stories.  Dialogue: the check list's Anecdotes sheet, the sum of the
  entry's stories, to the Dialogue module or else the stories' module.  vi
  articles without headings are not parsed (their format is to be fixed).
  Chronicle Log 20 / 20 per story confirmed (owner, 2026-12-09).
- Dressing Description (owner, 2026-12-09): 60 / 60 in every Dressing
  category (was 100 / 100 outside Wind Gliders and Outfits).
- Sections (2026-12-09): every reader cuts a module the same way
  (`splitAtHeadings`).  A title in a one-cell layout table (EN Card Box
  "Source", Character Cards "Dynamic Skin") is a section everywhere, also
  in the editor and the audit, where it used to run into the section
  above.  A title with nothing under it before the next heading only
  groups the sections after it ("Genius Invokation TCG Stage") and is not a
  section.  A section runs to the next heading in document order.
  Character Cards: English "Friendly Fracas" / "Serious Showdown" titles
  ("Tavern Challenge: Friendly Fracas - …", 3197) are the Character
  Invitation Challenge, 150 / 100; 3197 was paid a Guest Challenge it does
  not have (80 / 50) by the module fallback.
- Code-only amounts (owner, 2026-12-09): every row of section D in
  code-only-rates.md confirmed as the code pays it, except Enemies /
  Wildlife Location: 20 / 10 (was 20 / 20).
- Ascend from another language (owner, 2026-12-09): no guessing.  The
  card's toggle, ticked by the writer, is the only thing that pays Ascend
  at its localization amount.  The guess from material names (1.11.36:
  names equal to the English page's) is gone: the names stored in the
  Ascend data can be wrong (11214 keeps Japanese names in en and pt), and
  it paid 70 on 11214 pt, 10920 fr/it, 2850 it and 9122 pt.
- Travelers' Tales in the editor (owner, 2026-12-09): a change to one part
  pays that part only.  Repeated headings (every story has «Начальная
  точка») now have their own section keys («…~2»), so one story is no
  longer compared with another.  With no Dialogue module the dialogue
  amount is paid only when the stories' module has a «Dialogue» label and
  the text under it changed; no dialogue found (11804 ru, 7742 ru) or no
  stories found (7742 it, no headings): no dialogue amount.
- Card Box Source pays nothing of its own (owner, 2026-12-09).  Wildlife
  «Рыбалка» is the ru Teyvat Interactive Map.  Enemy tutorial tables under
  stage sub-headings («Этап I») belong to «Обучение».
- Quests, Wildlife, Enemies (owner, 2026-12-08), read from the sheet:
  Walkthrough 50 / 40 per step (a row of the steps table, header row and
  tables under other headings such as Achievements not counted; 8854 has
  50); Quest objectives 10 / 10 per objective (list item, else table row),
  at most 50; Loot 20 / 20 (Wildlife too); Animations 10 / 10 per GIF.
  Pictures inserted as `<custom-image>` count as pictures and GIFs.
- Lore by words (author 237301566), who it applies to (owner, 2026-12-08):
  only the writer.  Editor: the signed-in account; audit: the
  submission's author field; article view: off.  No switch, and the panel
  never shows the id (owner, 2026-12-10).
  The uploader id in an icon path is never the author: 237301566 uploaded
  the icons of 23 of 85 corpus articles, which all got lore by words.
