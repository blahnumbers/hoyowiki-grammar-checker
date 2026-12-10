# HoYoWiki Reward Check

A Chrome and Edge extension for Genshin Impact articles on HoYoWiki: it checks
grammar, spelling, punctuation and official game terminology, and calculates the
reward for an article or an edit using the community Rewards 2.2 rules.

![Check panel](docs/images/e2e-panel.png)

Clicking an issue scrolls the article to the exact fragment and highlights it:

![Jump to an issue](docs/images/e2e-focus.png)

## What it does

- **Grammar and punctuation** — Russian and English through LanguageTool.
- **English typography** — warns when an English article uses curly quotes or
  apostrophes (`’ “ ”`) instead of straight `'` and `"`.
- **Spelling** — local Hunspell dictionaries (`ru_RU`, `en_US`).
- **Genshin Impact terminology** — a glossary built from the official
  `1.0-7.0 Texts EN-RU.xlsx` dump (845,420 EN/RU pairs):
  - 131 core terms and **20,000 names, titles, items and phrases**;
  - finds English terms left in Russian text and suggests the official Russian
    name (`Primogem` receives its official translation);
  - checks the casing of official names (`Adventure Rank` keeps the exact
    capitalisation used by the game);
  - suggests official names instead of community slang (`primogems`, `resin`,
    `ult`);
  - recognises case forms through `pymorphy3`.
- **Reward calculation** — the **Reward** tab of the panel. It scores an article
  with Rewards 2.2: per-module breakdown, first fill / content addition / error
  correction / unpublished modes, localization, and checks against observed
  HoYoWiki caps.
- **Personal dictionary** — if an article contains an unknown name, press
  **＋ Add to dictionary** in the check panel or add the word under “My
  dictionary” in the settings. It is remembered in the browser and is no longer
  reported as an error.
- **Google Docs** — the document text is read through the Google Docs export and
  checked with the same rules. Headings, links and ruby text are skipped.
- **Highlights inside the article** through the CSS Custom Highlight API — the
  article DOM is not modified. Google Docs renders text into a canvas, so
  clicking an issue opens the Docs find bar with the fragment pre-filled; if the
  find bar cannot be opened, the fragment is copied to the clipboard for
  `Ctrl+F`.
- **Results panel** — filters (All / Grammar / Terms / Spelling), context,
  replacement suggestions, jump to fragment, copy report.
- **Keyboard shortcut** `Alt+Shift+G`.
- **Chrome side panel** — the toolbar icon opens `chrome.sidePanel`. The panel is
  docked to the side and does not cover the editor/audit action bar. It contains
  the same **Check** and **Reward** tabs as the floating panel.
- **Settings** — language, tables, author text only, ignored words, custom
  LanguageTool server, check level.

> Russian dash and hyphen issues are intentionally ignored (`TIRE`,
> `Tire_and_spaces` and similar rules), as requested by the editors. Suggestions
> of the form “... instead of …” are hidden as well.

## Chrome side panel

Click the extension icon to open the **Chrome Side Panel** (Chrome 114+). The
panel:

- is docked to the side and does not cover the editor/audit action bar;
- opens on the **Reward** tab, with **Check** as the second tab;
- shows the same tabs, modules and totals as the floating panel;
- synchronises input, toggles, modes and audit state with the page;
- picks up the active HoYoWiki or Google Docs tab automatically;
- collapses automatically when you switch to any other site and comes back,
  with the article state preserved, when a wiki or Google Docs tab is active
  again.

The page button (extension icon) and `Alt+Shift+G` open the **Chrome side
panel**, not the small window. The **⤢** button in the side panel header turns
the panel into a floating window over the page and closes the side panel. While
the side panel is open, the floating panel and the page button are hidden so
that two panels never open at once.

The floating window has a **⇥** button that docks it back into the Chrome side
panel. It can be dragged by its header and resized from the bottom-right corner;
both the position and the size are saved and restored on the next page load.

## Reward calculation

![Reward tab](docs/images/reward-panel.png)

Open a HoYoWiki article and switch to the **Reward** tab in the side panel or in
the floating panel on the page (`Alt+Shift+G` / the page button). The calculator
only scores article pages (`entry/…`, `audit/<id>`, `editor/…`); on list pages
such as the Review Center, aggregates or the home page the total stays **0**.

What the calculator does:

1. Detects the article category from `entry_page_id` and breadcrumbs
   (`Character Archive`, `Weapons`, `Quests`, `Domain`, etc.).
2. Finds modules: `.genshin-entry-child-page-module` (view) or `.ed-module`
   (editor). Their IDs (`67_customize`, `10055_video_collection`) match
   `module_id` in the HoYoWiki database.
3. Looks for **key headings inside a module**: Relationships, Related Quests,
   Related Items, Mentions, Shop, Dialogue, etc. Each such section is a separate
   row, not part of a generic “Properties” block.
4. Counts content: sections, images, videos, tables, rows, GIFs, links. Counts
   are automatic — the editor does not choose them.
5. Applies the Rewards 2.2 rate and shows a range (`min–max`) when the rate
   depends on volume.
6. Always shows the **original** and the **full localization** totals. They are
   mutually exclusive variants, not a sum. Each module also has a small
   **“localization”** checkbox; when it is ticked, that module's reward switches
   to its localization value automatically (shown in green). In that case a
   third **“Сумма”/“Total”** is shown in addition — built from localization for
   the ticked modules and the original for the rest. The word “hybrid” is never
   used, and there is no manual reward input.
7. Uses the same rules in all three modes: published article, moderator audit
   and writer mode.
8. Warns when the reward selected on the site is above the calculated one.

Colours are fixed: the original reward is always **lilac**, the localization
reward is always **green**.

Table columns are checked in all three modes: the published article, the
moderator audit and the writer's editor. If a table in a free-form section
has unequal stored column widths (a column was dragged), a warning with a red
background says that the column widths were changed. Only the widths the
editor stores count, not how wide the browser draws a column. Sections the
wiki lays out itself (ascension, talents, …) and tables with merged cells in
their first row are not checked.

### Current rates

- **Abstract** — 10 / 10 always: the article icon, title and filter are part of
  it. Any change in Abstract (even an added tag) counts as one addition worth
  10; the audit also uses the author's self-score for Abstract when the API does
  not expose the difference.
- **Attributes** — 10 / 10.
- **Base rules for every article** — even when the category is missing from the
  rewards sheet: Abstract 10, Attributes 10, Gallery 10 per image.
- **Relationships** — 30 per relationship (localization 20). For affiliations,
  members from “Known…” also count as relationships.
- **Related Quests / Related Items** — 20 per section (localization 10).
- **Mentions** — table rows **minus the character link row**; 40 per mention
  (localization 30).
- **Additional Information** — records in `textual_research`; 30 per record
  (localization 20).
- **Lore** — a fixed reward from the `Lore` sheet of the check list; it applies
  to both original and localization.
  - Exception: author ID **237301566** writes lore before it appears in the
    sheet. For that author lore is paid by words: `words × 0.8` (original) and
    `words × 0.8 × 0.7` (localization). It is switched on by itself only when
    the writer is known: in the editor when the signed-in account is
    237301566, in the moderator audit when the submission's author is.  The
    article view has no author; the toggle in the Lore module card switches
    it on by hand everywhere.
- **Game Mechanics** — the sum of check-list rows for the whole article; the
  value is copied to both totals.
- **Quests** — only the **Dialogue** section comes from the check list and is
  copied to both totals. The other sections are scored separately:
  - Quest Information = 50 / 30 (one table);
  - Starting Point = 20 / 10;
  - Quest Objectives = 50 / 50;
  - Rewards = 10 / 5 per quest, Achievements = 10 / 5 per achievement — only
    when they are **separate** tables, otherwise they are part of Quest
    Information;
  - Related … = 20 / 10 per table;
  - the first table row is a header and is not counted.
- **Travelers' Tales** — Travel Diary Entry = 10 / 10.
- **Offering** — offering table: 5–10 rows (≤3 columns) = 100, 10–15 rows = 150,
  >15 rows or >3 columns with >10 rows = 200; localization 70 / 100 / 140.
  World Quests = 10 / 5 per quest, Meeting Point Chronicles = 20 / 10.
- **Books** — the whole book text = 60 / 60.
- **Domains** — Abstract 10 / 10, Attributes 10 / 10. The subtype comes from the
  Type field in Attributes (`Domain of Forgery` = mastery/will,
  `Trounce Domain` = punishment). Inner sections of Properties are scored one by
  one: Trials 150 / 80, Recommended Elements 20 / 10, Monster List 20 / 10 per
  data row, Location 20 / 10, Rewards 20 / 10 per data row. A 4-row monster list
  therefore gives 80 / 40, not one module-wide value:
  - Additional Information — 10 per record in `textual_research` (localization
    10), so three added records give 30; Trial Features, Ley Line Anomaly
    and Trial Description give 10 each when they are separate modules;
  - Gallery — 10 per image;
  - Loot — 20 / 20;
  - Challenges — 150 / 80 for **Domain of Will** and **Domain of Mastery**,
    80 / 40 for **Domain of Blessing** and **Domain of Punishment**; special and
    story domains have no such module and receive no points;
  - Recommended Elements — 20 / 10; for a special domain, 20 per row with
    localization 10 in total;
  - Rewards in Detail — 20 per row with localization 10 per row; applies to
    every domain with a rewards table (will, mastery, blessing, punishment,
    special), quest domains use the quest rules instead;
  - Trial Characters — 20 / 10 (story domain);
  - Monster List — 20 per table row (localization 10). Only a real column-name
    row is treated as a header: `<th>`, known column labels, or a plain label
    row followed by rows with links/images/entries. A normal first data row is
    paid;
    not scored for a story domain;
  - Location — 20 / 10; not scored for a story domain.
- **Teyvat's Resources** — Acquisition, Ascension, Shop/Exchange, Related Items,
  etc. = 20 / 10 per section; Events = 100 / 70; Cooking/Alchemy/Forging =
  50 / 40; Tutorial = 10 per table row (4 rows = 40), localization 10 per
  section.
- **Costumes** — each table in Properties (event, shop) = Shop 20 / 10;
  Description = 100 / 100.
- **Echoes** — Properties = Challenge Information 50 / 50.
- **Timeline** — 100 / 60.
- **Media** — 50 per entry with an image and a link/description (localization
  40), 20 for a link only (localization 10).
- **Media inside another section** is detected by format: image or video, date,
  text and a HoYoLab/YouTube link (the link may be plain text). A “Media”
  heading is also recognised. Headings inside media entries do not split the
  section. The audit uses the same format.
- **Gallery** — the character/weapon card also counts as an image: the API count
  = image list + card. In the editor, pictures are counted by **slots**, not by
  image URL: the gallery editor is a tab strip with one tab per picture (only
  the active tab renders its image), so several pictures added in one edit
  session are paid individually even while they share a lazy placeholder
  source. Videos use the same structural count.
- **Character lore** — Relationship + Quest Description:
  - Relationship: 40 per interaction block (localization 30);
  - Quest Description: 80 per introduction (localization 60).
- **Firearm Customization** — 50 original / 40 localization per module.
- **Recommendations** — the number of weapons, full sets, 2/2 combinations,
  teams, characters and Talent Overview is taken from the module content.
- **Character Cards** — Friendly Fracas and Serious Showdown together cost 150
  (localization 100), not separately.
- **Overview** — 100–200 (localization 70–140) depending on size; large modules
  (10+ sections) receive the maximum. For a **place-name definition**
  (`Definitions` with the «Название места» filter) the module is paid
  **20 per functional table row (10 localization)** instead of the size-based
  rate, in the article view, the audit and the editor. A functional row is a
  `<tr>` that links somewhere: a wiki entry (`custom-entry`, `.custom-entry-wrapper`,
  `.et-mce`), a real link or an `http(s)` URL. A row with only words is a section
  title or a column header and is not paid, and an empty editor placeholder is
  not an entry. The Location Map button is a link and counts as a row. A table
  may therefore cost more than one unit: the English Overview of «Крылатый пик»
  has 20 rows, of which 14 link (13 entry rows + the map), so it is
  **280 / 140**; the Russian version has 16 functional rows (**320 / 160**). The
  section is detected by its structure — a set of functional rows — so a renamed
  or non-English module title works too, and the writer's draft does not need
  the filter to be readable. When the filter is known (the audit payload, the
  article tags, or the editor's same-origin Preview iframe), any functional row
  in the module is treated as a unit.
- When a separate localization rate is missing, **localization equals the
  original** (Abstract, Attributes, Gallery, Video, etc.).
- **Table rows are compared by count.** If a table gained rows, the addition is
  paid by its rule (a new Relationships row is 30 / 20). If the row count did
  not grow, text typed inside an existing row — a sentence or a wiki link — is a
  content edit worth **10 / 10**, capped by the first fill of that section. The
  rule applies in the editor and in the audit.
- **Small edit** — up to 2 added links/rows in an existing table without new
  tables, images, videos or sections costs **10** regardless of table size. A
  rate matched for the module (for example 30 per new Additional Information
  record) is never overwritten by this fallback.
- Rewards are **rounded to 10**; observed HoYoWiki caps are **not applied**.
- Row, image and other unit counts are **calculated automatically**; the editor
  does not choose them.
- If the reward selected on the site is above the expected one, the panel warns
  that the estimate may be too high. The warning updates live while the writer
  or moderator drags the slider in the site's “Самооценка редактора” dialog — no
  refresh needed.
- Two toggles remain in the panel:
  - **“content from another language”** on the Ascend section — the original
    becomes localization;
  - **“lore ID 237301566 (by words)”** on the Lore module — switches to the
    per-word calculation.

### Audit mode

On `/pc/genshin/audit/...` the article is opened inside an iframe. Grammar
checking reads the text from that iframe: issues are highlighted inside it, and
clicking one scrolls the article to the right fragment. The check language comes
from `audit_lang`.

The same rules are used in all three modes — the published article view, the
moderator audit and the writer's editor. Domain rules (Loot, Trials, Rewards in
Properties, etc.) are part of the shared rule table, so a domain is scored the
same way everywhere.

In the audit reward:

- unchanged modules are hidden automatically;
- quest dialogues come from the check list instead of a per-row rate;
- Additional Information is scored per record — NPC 30 / 20, a domain 10 / 10
  (three records = 30) — even when section headings differ from the rule wording;
- table rows are compared by count: a new row is paid by its rule, while text
  added inside an existing row is a content edit (10); localization never
  exceeds the original reward for the same row;
- a rate matched for a module is never overwritten by the “small edit = 10”
  fallback;
- every module and every inner section shows both the original and the
  localization reward; the live HoYoWiki limit is used only as a ceiling, so a
  section sum of 270 is never raised to the limit minimum (380);
- an unchanged article gives **0**: the check-list dialogue value is applied
  only when the article actually changed;
- column widths are read from `<colgroup><col>` and from the `colwidth`
  attributes used by HoYoWiki (on the live page too), only in free-form
  (`customize`) sections, so an unequal table is reported in the audit even
  when it is already present in the published version;
- the default change type is **content addition** when the published article
  already had modules — including an existing but empty “Blank” module;
  “first fill” is used only when the published article had no modules at all;
- modules whose content changed are never labelled “no changes”, even when they
  only gained table rows or loot entries;
- version labels use the real versions; when the API does not expose them, the
  panel writes “published → under review” instead of “old 0 → new 0”;
- internal Wiki module IDs are not shown to editors;
- long change rows and the “What was added” block wrap instead of being clipped;
- the panel moves above the editor/audit action bar automatically.

### Languages

The panel follows the language of the current HoYoWiki page and supports all
**15 wiki languages**: English, Russian, Simplified and Traditional Chinese,
German, Spanish, French, Indonesian, Japanese, Korean, Portuguese, Thai,
Vietnamese, Turkish and Italian.

All tabs and modes are localized: check, reward, version audit and editor.
Module labels, units, counters, hints, warnings and totals are translated. The
language comes from `?lang=` / `audit_lang=`, the site cookie `mi18nLang`, the
page language switcher, `<html lang>`, and only then from the browser language.
Every dictionary contains the full set of keys, so no interface is left in
English on a non-English page; `tests/i18n.mjs` enforces this.

The **Check** tab is fully localized: issue and warning counters, filters, empty
state, add-to-dictionary button, status line and error messages. On an English
article there is not a single Russian word in it — verified by
`tests/ui-language.mjs`.

Grammar, spelling and terms support **Russian and English** only. On other
languages the Check tab is hidden automatically and the panel opens on the
Reward tab.

Module and category detection does not depend on the page language: module names
and the menu come from the **English version of the API by article ID**. Rewards
2.2 rules therefore work the same on all 15 languages. Abstract filters are
detected structurally (checkboxes, tags and their state), and dialogue modules
are detected by the matched Dialogue rule.

Modes:

| Mode | What it scores |
|---|---|
| First fill | rule rates |
| Content addition | rule rates |
| Error correction | flat 10 points per module |

Modules present in the HoYoWiki database but not rendered in the current view
(tabs, child pages) are shown as dashed cards: they can be excluded or scored
manually. This matters in correction mode, where every module earns points.

Term checking uses the official **1.0–7.0 EN-RU** text dump (845k lines): a word
found there is considered correct. Common words are therefore no longer
“corrected” into similar terms (a common phrase is not replaced with a
similar-looking place name).
Case forms are generated for terms automatically and are not reported as
errors.

### Editor

`/pc/genshin/editor/<id>` is detected separately: modules come from
`.ed-module`, and the Description, Additional Information and Voice-Over blocks
inside Abstract are shown as separate sections with their own caps.

By default the **Current edit** mode is active:

- **points are given only for confirmed edits**: a module counts as changed when
  the writer pressed **Edit**, changed the content and pressed **Confirm**;
  modules without confirmation give **0**;
- the baseline is the module state at the moment **Edit** was pressed, so only
  changes inside the editing session count; for confirmed modules the published
  version is compared as well;
- an already filled section (for example Achievements inside an enemy or a
  “Blank” module) is not paid as a whole section: only changed units are paid.
  One new achievement gives 10 / 5, not the full 20 / section;
- repeated **Edit → Confirm** of the same module does not reset its reward:
  changes accumulate, and an already confirmed reward is never reduced;
- **language loading is not a change**: when Chinese text is replaced by Russian
  (or another language) on load, it gives no points until **Edit** is pressed;
- **quest dialogues** are paid from the Wiki Translation Check List, not by a
  per-row rate; both Current edit and Whole article show the check-list value;
- **lore sections** are paid from the Lore sheet of the same file: Events
  (Definitions), Archon Quests (Definitions or Country), Areas/Locations
  (Definitions), Buildings (Groups) and the Lore module itself. For Archon
  Quests the rewards of several quests are summed; Hiisi Island uses Subareas
  3000 and Lore 3100 separately. The reward applies to original and
  localization;

  if an article has a large text block with images and no matching rule, the
  panel warns that it may be lore and asks to check the Lore sheet;
- **content from a notification**: pressing **Load** in the “Content
  notification (from staff)” panel marks the loaded modules as notification
  content — their reward becomes **0**; if the writer then edits a module with
  Edit → Confirm, only that edit is scored;
- the article baseline is stored by `entry_id` and survives page switches and
  reloads, so returning to the article does not score everything again;
- the initial reward is **0**;
- **draft or rejected article** is the exception: modules count without pressing
  Edit;
- **rejected article**: when the “Submitted article did not pass review” dialog
  appears, pressing **Use** remembers the editor before the import and
  recalculates the reward as the difference between the before and after
  versions; “Do not use” gives nothing. This works for every article type and
  for modules that did not exist before the import — the published API is not
  used as the baseline, because it may already contain the rejected text.
  Corrections of existing content are **not** paid after such an import: fixing
  the moderator's findings gives 0. Only genuinely new rows, tables, sections,
  Additional Information records, images or videos are rewarded;
- if the rejected version was already loaded before the panel opened, the
  comparison falls back to the published version;
- any change in **Abstract** gives 10, including a new filter or tag, even when
  the description did not change;
- pressing **Confirm** on a module or section recalculates the reward
  immediately;
- switching pages inside the editor does not reset the reward or the baseline;
- the gallery is compared with the published image count, so lazy image loading
  gives no false points;
- Echo Properties count as Challenge Information — 50;
- the **Baseline** button captures the current state again and resets the edit
  reward;
- the **Whole article** button opens the regular full-article calculation
  (first fill / content addition / error correction modes).

### Audit: comparing versions

![Version comparison](docs/images/reward-audit.png)

On `/pc/genshin/audit/<id>` the extension requests the same three API responses
the site uses:

- `get_audit_content` — the version under review;
- `entry_page_v2?lang=…` — the published version;
- `score/default_module_score` — live per-module score limits.

It then compares the old and new versions by module **and by headings inside
modules**: added images, reward records, table rows, text and sections. For each
module it shows:

- what it was and what it became (`2→3`, `+1`);
- the change type: first edit, addition, correction, unpublished or
  “no changes”;
- suggested points within the live HoYoWiki limits;
- a breakdown by internal sections (Relationships, Related Quests, etc.).

If only technical fields changed (for example, gallery images received new IDs),
the module is marked “no changes” and gets 0: that is not new content. The
reward is calculated automatically; the panel has no manual reward input.

The calculator does not replace a moderator's decision: it does not judge text
quality, data accuracy or the difficulty of the work.

## Installation

### From the repository

```powershell
git clone <repository URL> hoyowiki-grammar-checker
```

Then load this folder in Chrome:

```text
hoyowiki-grammar-checker/extension
```

Use the `extension` folder itself, not the repository root — it contains
`manifest.json`.

Update:

```powershell
cd hoyowiki-grammar-checker
git pull
```

After `git pull`, open `chrome://extensions`, press **⟳ Reload** on the extension
card and refresh the HoYoWiki tab (`F5`).

Without Git, press **Code → Download ZIP**, unpack it and load the `extension`
folder as an unpacked extension.

A short guide for editors is available in [`docs/EDITORS.md`](docs/EDITORS.md).

### Chrome

1. Download or clone the project.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Press **Load unpacked** and choose `hoyowiki-grammar-checker/extension`.
5. Open any HoYoWiki article, for example
   `https://wiki.hoyolab.com/pc/genshin/entry/7?lang=en-us`.
6. Click the extension icon → **Check Entry** (or press `Alt+Shift+G`).

### Edge

1. Open `edge://extensions`.
2. Enable **Developer mode**.
3. **Load unpacked** → the `extension` folder.
4. The rest is the same as in Chrome.

### Google Docs

1. Open a document in Google Docs.
2. Click the extension icon → **Check document**.
3. The text is loaded through the Google Docs export. If the export is blocked
   (corporate policy, no access), press **📋** in the panel to check the
   clipboard text.
4. Clicking an issue opens the Docs find bar with the fragment pre-filled. If the
   find bar cannot be opened, the fragment is copied to the clipboard for
   `Ctrl+F`.

> Chrome 137+ disabled the `--load-extension` flag in regular builds, but manual
> loading through `chrome://extensions` still works. Automated tests use Chrome
> for Testing / Chromium.

## How it works

```
HoYoWiki page
      │
      ├─ content script: collects visible article text and a DOM offset map
      │
      ├─ LanguageTool (grammar)  ── background service worker ── API
      ├─ Hunspell ru_RU / en_US  ── locally in the content script
      └─ glossary-1/2.json       ── locally in the content script
      │
      └─ panel + CSS Custom Highlight API
```

- Article text is normalised (whitespace and line breaks), but a reverse offset
  is kept for every character, so highlighting and jump-to-issue stay exact.
- LanguageTool is called from the service worker: this avoids page CORS and
  limits, and keeps the API key out of the article context.
- Long articles are split into chunks of up to 18,000 characters; requests are
  throttled, responses cached, and HTTP 429 is retried.
- If LanguageTool is unavailable, spelling and terms are still checked.

## Privacy

By default the article text is sent to the public
`https://api.languagetool.org` server for grammar checking. Spelling and
terminology are checked locally.

If this matters, run LanguageTool locally:

```powershell
java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081
```

Then set this address in the extension settings:

```
http://localhost:8081/v2/check
```

The extension will request permission for that address.

Full policy:
**https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html**

## Personal dictionary

The personal dictionary is stored in `chrome.storage.local` and duplicated in
`chrome.storage.sync`, so replacing extension files with a new downloaded
version does not lose it. Both copies are merged on load.

Add a word in two ways:

1. In the check panel, press **＋ Add to dictionary** next to a spelling or
   terminology issue.
2. In the extension settings, open **My dictionary**, enter a word or name,
   choose the language and press **Add**.

Words from the personal dictionary:

- are not highlighted as spelling errors;
- are not reported as untranslated terms;
- are not checked for casing;
- survive browser restarts.

## Project structure

```
extension/
  manifest.json              Manifest V3
  background.js              LanguageTool proxy, cache, badge, hotkey
  content/
    content.js               text extraction, checks, panel
    i18n.js                  panel localisation for 15 wiki languages
    scoring/                 reward rules: core.js (the scorer), sections, domain, firearm
    reward.js                reward calculator panel (Reward tab)
    content.css              ::highlight styles
  sidepanel/                 Chrome Side Panel
  popup/                     fallback popup
  options/                   settings page
  data/
    glossary-1/2.json        EN→RU glossary (parts below 5 MB)
    ru_words-1/2.json        official EN-RU dump words (parts)
    rewards_rules_normalized.json  Rewards 2.2 rules
    reward_caps.json         module IDs and observed caps
    dictionaries/            Hunspell ru_RU / en_US
  vendor/
    nspell.bundle.js         nspell build (Hunspell for JS)
tools/                       data builders and helpers
tests/                       automated tests
variants/                    Firefox, Opera and Yandex build notes
```

## Build and test

```powershell
npm test
npm run test:reward
npm run test:golden:node   # every golden article scored on Node (seconds, no browser)

# rebuild rewards data (the xlsx path is a required argument)
python tools/parse_rewards.py "C:\path\to\Rewards.xlsx"
python tools/normalize_rewards.py
python tools/build_reward_caps.py

# rebuild the nspell bundle
cd extension
npm install
npm run build:vendor
```

Store and browser packages (Windows PowerShell):

```powershell
.\_build_store.ps1        # Chrome Web Store / Edge Add-ons ZIP
.\_build_variants.ps1     # Firefox, Opera, Yandex ZIPs
node tools\verify-store.mjs      # the store ZIP loads and renders
node tools\verify-variants.mjs   # each variant loads and opens its panel
```

Store screenshots: `tools/store-shots.mjs`, `tools/store-shots-reward.mjs`
(see `store/README.md`).

The Firefox package is checked with `npx web-ext lint` (0 errors).

How the tests are laid out (`tests/`):

- Scoring and rule tests run on Node: the scoring files load into a jsdom
  window (`helpers/core-node.mjs`), and `helpers/node-article.mjs` /
  `helpers/node-editor.mjs` score an article, an audit or an editor draft
  from the test's own routes, as the panel would.
- Browser tests (Playwright with the unpacked extension) cover the panel
  itself: clicks, toggles, pickers, layout, the site's pop-ups, grammar.
- Nothing reaches the network: wiki pages and API answers are fixtures in
  each test (or captured articles, `helpers/golden.mjs`), and LanguageTool
  is a stand-in (`helpers/languagetool.mjs`).  The test browser resolves no
  host, so a request a test forgot to serve fails instead of going out;
  only `golden-corpus.mjs --capture` goes online.

## Troubleshooting

### The side panel button is not visible

1. Open `chrome://extensions` → **HoYoWiki Reward Check** → **⟳ Reload**.
2. Close and reopen the side panel: the panel page is cached.
3. Make sure you are looking at the side panel, not the floating window.

### Google Docs does not start

1. Update the extension and confirm the new permissions (`docs.google.com`,
   clipboard).
2. Reload the document tab (`F5`).
3. Make sure a document is open (`docs.google.com/document/d/.../edit`), not the
   Docs file list.
4. Click the extension icon → **Check document**.
5. If the export is unavailable, press **✎** in the panel, paste the text and
   press **Check**.
6. If the panel did not open at all, reload the page once: the extension can
   inject its content script into an already open tab.

### An unknown name is flagged

Add it with **＋ Add to dictionary** or in the settings. Built-in terminology
already covers the official 1.0–7.0 dump and the glossary.

### Errors listed on chrome://extensions

Every callback, observer, timer and promise chain in the content scripts, the
service worker, the side panel and the options page is guarded: a failure is
logged at the debug level (debug messages are not listed on
`chrome://extensions`) and the rest of the extension keeps working. If the list
still shows old entries, press **Clear all** on `chrome://extensions`: Chrome
keeps errors from previous builds until they are cleared or the extension is
reloaded.

## Limitations

- The public LanguageTool has a request limit (about 20/min). Large articles may
  take a few seconds.
- Google Docs text is obtained through the server-side export. If the domain
  blocks export or the account has no access, use the **📋** clipboard button.
- Google Docs renders text into a canvas, so the extension cannot highlight it
  directly; it opens the Docs find bar instead. If that fails, the fragment is
  copied for `Ctrl+F`.
- Reward calculation is an estimate, not a moderator decision.

## Disclaimer

This is an unofficial community tool. It is not affiliated with HoYoverse,
HoYoLAB or Google. Genshin Impact and related names are trademarks of their
respective owners.

## Links

- Privacy policy:
  https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html
- Issues and suggestions:
  https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues
- Releases:
  https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/releases
