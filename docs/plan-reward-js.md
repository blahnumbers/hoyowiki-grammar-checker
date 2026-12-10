# Plan: thin reward.js, one orchestrator, scoring core without the page

Working plan for the refactor the user asked for on 2026-12-07. Keep it
current: tick steps, record decisions and open questions. Read this first
after a context compaction.

Worktree `/Volumes/T500/Work/hwgc-domain`. Steps 0–2 merged to `main`
(2026-12-09); step 3 on branch `heading-sections`.

## Why

The single-scorer work unified only the per-module function
(`scoreModuleEdit`). Around it, the article view, the editor and the audit
each kept their own orchestration (≈1,140 lines in total): their own module
loop, their own copies of the check-list steps (Game Mechanics, quest
dialogue, lore), their own totals and three different result shapes. Most
reading of the content is also written twice, once for the live page (DOM)
and once for the API's HTML. reward.js went 13,328 → 14,529 → 13,073 lines:
no net gain. The user expected this to be done already; don't repeat the
mistake of unifying one layer and calling it finished.

## Map of reward.js at cbd25ef (13,073 lines)

| Lines | Area |
|---|---|
| 4,052 | per-type rules (rows), incl. `articleModuleRows` 585 |
| 2,406 | panel UI, events, lifecycle |
| 2,070 | reading the live page (DOM) |
| 1,123 | rule lookup, API fetch, API content + diff |
| 862 | section names, check list, lore, helpers |
| 631 | data tables |
| 487 | editor baseline + sessions |
| 472 + 328 + 344 | article / editor / audit orchestration |
| 236 | audit rendering |
| 63 | `scoreModuleEdit` |

## Steps

0. [x] Dead code (ESLint no-unused-vars, repeated): −248 lines, cbd25ef.
1. [x] **One orchestrator.** Done: 815f02c (article), 04293d0 (editor,
   audit), cf05aea (dead panel inputs), then shared totals/row rendering. `scoreArticle(input)` does: module loop over
   `{module, base}` entries → `scoreModuleEdit` → check-list steps (one
   implementation each: Game Mechanics, quest dialogue, lore) → totals
   (original, localization, mixed by translation toggles). One result shape.
   The three modes become adapters that only build entries (article: empty
   base; editor: session/baseline base, frozen/cached rewards; audit: old
   revision) and map the result to their UI. One helper builds a check-list
   row (was hand-built six times). Target ≈450 lines instead of ≈1,140.
   Rules that are about scoring move into the scorer, not into an adapter
   (e.g. editor's "top section already filled pays 10").
2. [x] **One content reader.** Article view done (d207234): modules from
   the API page (apiPageModules); loadEntryData's digest and the DOM merge
   are gone; the rendered page is read only in the editor (or if the API
   page fails). Editor next: the editor's structured modules are forms, so
   converting their DOM to API JSON per component is not practical. Asked
   the user (2026-12-07) to run a console snippet in the real editor to
   find the draft as API-shaped JSON in Nuxt/Vue state (and whether it
   updates live, on Confirm or only on submit). If it exists, read it with
   a MAIN-world content script (manifest "world": "MAIN") and score the
   editor with apiPageModules too; then delete the DOM readers. Note: the
   inline-script network import observer is blocked by the wiki's CSP on
   the live site (it never ran there).
   Found (user's console runs, 2026-12-07): the draft is in the Vuex store
   state.editor.module, updated on Confirm only (open modules: only in the
   ProseMirror widget), nothing sent before submit. Shape documented at the
   top of extension/content/editor-store.js. Plumbing committed: that
   MAIN-world script posts an API-shaped draft page + open modules + staff
   (PGC) modules + draft-loaded; reward.js keeps it in state.editorStore
   Owner chose (a) (2026-12-07): the editor pays the store draft over the
   published page (or the «База» snapshot), as the audit does.  DONE in
   the commit after 317df2f: computeEditorDeltaScored builds entries like
   the audit (apiPageModules of both pages, scoringBaseFromApi), staff
   modules measured from their first pushed state (baseline.staff), Edit/
   Confirm click tracking, notification/rejected-import handlers, draft
   detection, confirmedRewards/floor and the network observer deleted.
   Editor tests run on tests/helpers/editor-page.mjs (fake store); tests of
   deleted behaviour removed.  Found on the way: raw length compared
   serialisations (payloadLength), Abstract filters/icon as a page
   signature (editor and audit), author ids and filters from the draft.
   Live table-width warning still read from the editor DOM (before Confirm).
   Still to verify on the real editor: Abstract description and voice-over
   edits reach the draft; filter_values shape in headerModuleData equals
   the API's; moduleIdsUsedPGCContent shape.
   Then (2026-12-07): the article view's rendered-page fallback deleted
   (analyseModule and its helpers, the settle wait); without the API page
   the panel retries the request and then says the data could not be
   loaded.  The HTML readers (measureElement, extractDomContent,
   buildSubsections, moduleAtState) stay: they read the API's HTML.  The
   live page is still read for column widths, author ids and the site's
   score dialog.  STEP 2 DONE.
   Original idea: Feed the editor's module HTML through the API
   reader (`extractContent` / markup path) and delete the DOM twins
   (`mediaEntriesInElement`/`InDoc`, `countMentionRowsInElement`/`InDoc`,
   `tableColumnWarnings`/`htmlTableColumnWarnings`, word counters, …).
   Verify first that the editor DOM serialises to what the API returns.
3. [x] **Per-type rules (4,052 lines):** look for duplicates once 1–2 are done.
   - [x] One heading splitter (`splitAtHeadings`, `sectionKeyFor`,
     `sectionFragment`): `headingSections`, `markupSections`,
     `buildSubsections` and `htmlSections` all cut through it (74fbdcd and
     the next commit).  `resourceSections` stays a layer on
     `headingSections`; `genericSubsectionRows` scores, it does not split.
   - [x] Decided amounts in one named table (`DECIDED_RATES`, `rateFor`,
     `decidedRow`); sheet amounts read from the sheet, Offering tiers too.
   - [x] Place-name filter DOM checks: the page layer reads the article's
     facts (place-name filter, tag ids) once per run (`pageFacts`) and
     passes them to `scoreArticle`; the rules read `scoringFacts()`.  The
     place filter no longer picks between two identical Overview rows.
     Step 4 note: other page reads inside the rules remain (isEditorPage,
     auditIdFromUrl, pageLang, state.entryEnglish …); move them into the
     facts the same way.
4. [x] **Split the files:** scoring core (no `document`, `chrome`, `window`)
   in its own file loaded before reward.js; reward.js keeps UI, page
   reading, editor sessions, fetching.
   - [x] 4a. The rules read everything besides the modules through
     `scoringEnv()` (sheet, English page, language, tags, panel choices);
     the page layer builds it once per run (`pageScoringEnv`).  Left
     outside the env: element creation and parsing (`document.createElement`,
     `DOMParser`, `createTreeWalker`, `importNode`), which a Node test needs
     a DOM for (step 5).
   - [x] 4b. `extension/content/scoring/core.js` (≈6,700 lines, 279
     declarations reached from scoreArticle / scoreModuleEdit /
     articleModuleRows) is loaded before reward.js and exports
     `globalThis.HWGC_CORE` (CommonJS too); reward.js (≈4,550 lines)
     imports the 43 names the panel uses and calls
     `HWGC_CORE.configure({ t, liveEnv })`.  The diff cache and the
     section-flag collector live in the core.
5. [ ] **Tests on Node:** golden corpus + golden audit + rule tests load the
   core directly (an HTML parser such as linkedom as a dev dependency if the
   core parses markup). Keep ~15–25 browser tests for UI and wiring.
   - [x] 5a. The article view's glue (rule tables, analysis from the API
     page, tags, domain type, first-fill run, row figures) and the API
     reader moved to the core; reward.js passes the page reads in.
   - [x] 5b. `tests/golden-node.mjs`: the 119 golden articles on Node in
     ≈15 s (browser: ≈2.5 min), same snapshots.  DOM: jsdom, not linkedom
     (linkedom's DOMParser drops fragments, its Range has no setStart /
     setEnd, and its parser adds no `<tbody>`, so table counts would differ
     from Chrome).  The core's `innerText` reads fall back to
     `textContent`, which is what Chrome returns for the detached elements
     the core builds.
   - [x] 5c. Golden audit on Node: the audit's scoring (auditView, with
     the moderator's types and scores passed in) moved to the core; the
     panel keeps the revision warnings.  golden-node.mjs audits every
     article as a first fill and checks it pays what the article view
     pays: 119 articles + audits in ≈25 s.  (jsdom holds Ranges by WeakRef,
     kept until the job ends: the test yields between articles.)
   - [x] Browser golden runs (golden-corpus; golden-audit until the test
     review, now covered by golden-node) replay a sample
     by default (one article per category and language, 29); `--all` for
     every article.  `golden-node.mjs --update` rewrites snapshots without
     a browser.
   - [x] 5d. Rule tests (reward-*, editor-*, audit-* that only check
     numbers) on Node; keep the browser tests for UI and wiring; replace
     the live-wiki e2e.mjs with fixtures.  57 tests run on Node
     (helpers/node-article.mjs: article view and audits;
     helpers/node-editor.mjs: editor drafts).  Tests that read panel
     text (counts line, banner, word counts), click, toggle or pick
     stay in the browser.  e2e.mjs serves its articles from fixtures;
     LanguageTool is a stand-in (helpers/languagetool.mjs) returning
     real-shaped matches, including the dash, ellipsis and line-break
     matches the extension must drop; the grammar tests that called the
     public server use it too.  reward.mjs (was live Qiqi) replays a
     captured article.  The test browser now resolves no host
     (launchExtension offline, off only for golden capture), so no test
     can reach the live wiki or LanguageTool unnoticed.

   - [x] Test review (2026-12-10): golden-audit.mjs and reward.mjs dropped
     (covered by golden-node / golden-corpus; the mode buttons are now
     checked exactly in reward-rules.mjs); manual tools moved to tools/;
     the six domain tests and four one-block tests became two tables;
     reward-domain-audit, monster-header and resource-tutorial run on
     Node; "> 0" / ">= N" checks made exact.  The review found one bug:
     the error-correction mode's cards read "module module counted".

Goal: reward.js + core well under 10,000 lines; scoring tests in seconds.

Each step: small commits, full suite (`node tests/run.mjs`) after each,
report to the user at each commit.

## Step 1 notes: where the three modes disagree today

Unifying forces one answer. Keep today's totals where the tests pin them;
anything that changes a number goes to the owner.

- Quest dialogue: the article view never pays a quest's Dialogue module by
  rate (skips it, pays only the check-list amount); the editor and the audit
  pay it by rate when the check list has no dialogue amount.
- Quest dialogue amount: the article view shows it as a virtual
  "Dialogue (check list)" module; the editor/audit put it on the changed
  dialogue module(s). Weights: article/editor by module max, audit by
  suggested.
- Game Mechanics whole-article amount: article view always, audit only on a
  first fill, editor never.
- Lore: the article view adds a virtual "Lore (check list)" row when no lore
  module was found, and a "large text block may be lore" warning; the editor
  and audit don't.
- Top section (Abstract/Attributes) already filled → 10: editor only. The
  audit has its own Abstract rule (author's declared score, at least 10).
- Ascend "reuse another language" pays localization as original: article
  view only, and only when the writer ticks the card's toggle (no guess
  from material names since 2026-12-09).
- Unrecognised-section warning, duplicate-row and localization-above-
  original warnings: article view only.

## Decisions

Step 1 (2026-12-07), each by an existing owner rule:

- Quest Dialogue is scored like any module; a check-list dialogue amount
  replaces the rows of a changed Dialogue module (all modes). No module, no
  amount. Without an amount it is paid its rate ("no pays-nothing cases").
- The dialogue amount sits on the real Dialogue module, not a virtual one.
- No virtual "Lore (check list)" module (a check-list amount needs its
  section, owner 2026-12-07).
- Game Mechanics whole-article amount: on a first fill, in every mode
  (editor: nothing published yet).
- "Filled Abstract/Attributes changed = 10" lives in scoreModuleEdit.
- The shared warnings (no rates, unrecognised, duplicates, loc > orig, lore
  heuristic) show in every mode.
- Lore modules in lore mode are paid only by loreResults (rate rows dropped).

Mode-specific, kept in adapters on purpose: editor base choice, held
(open) and floor (confirmed) scores; audit's HoYoWiki suggestion for an
unchanged module whose type the moderator picks, the author's Abstract
self-score, manual audit scores/types; article view's include toggle,
error-correction mode (flat 10), Ascend reuse toggle.

## After the plan

- AGENTS.md; fetch other languages (module-id mismatch); extend the
  heading picker.
- UI debloat (user, 2026-12-10), branch `ui-debloat`: interface in English
  and Russian only; lore by words automatic, the writer's id never shown;
  reward panel, check tab, popup and settings cut to what the reward and
  the issues need; one type scale (14px text, 12px secondary, nothing
  smaller); i18n.js is two flat dictionaries.  A section paid by one row
  shows the article's heading; tests read the rule name from
  data-rw-name.  Left: the README and store screenshots
  (docs/images, store/) show the old panel.

## Open questions for the owner

- (none yet)

## Notes

- tests/e2e.mjs ran against the live wiki: slow and flaky (failed once in
  step 1, passed alone).  Fixtures since 5d.
