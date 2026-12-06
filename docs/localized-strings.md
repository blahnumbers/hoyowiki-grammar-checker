# Localized strings that decide rewards

Every place where the extension recognises a heading or title by its wording to
decide which reward applies. Use this list for a round of fetching the same
pages in other languages and adding the strings each language uses. Keep it up
to date whenever a string match is added (all in `extension/content/reward.js`
unless noted).

The unrecognised-heading picker (see `scoring-notes.md`) is the fallback for
anything missing here. So far it covers Teyvat's Resources and the Character
Archive lore module.

Language codes: ru, en, it, vi, es, pt, fr, de, ja, ko, zh, th, id, tr.

## 1. Translation tables

The other checks mostly read the English name these tables produce, so a
language missing here is missing everywhere.

| Table | Translates | Keys (2026-12-05) | Notes |
|---|---|---|---|
| `MENU_RU` | category names (menu) → English | 98: ru 58, Latin 23, **17 damaged** | |
| `MODULE_RU` | module titles → English | 243: ru 84, Latin 83, vi 10, ko 9, zh/ja 18, th 2, **37 damaged** | Free-form modules (`customize`) are named only from this table. A missing title falls back to the English page's module with the same id, which can be a different module. |
| `SECTION_EN`, `SECTION_ALIASES` | section headings → English | 138: Latin 83, vi 11, zh/ja 29, ko 7, th 8 | Used by `sectionEnglish()` and `englishSectionName()`. |
| `MODULE_RU` "Visão Geral do Personagem" | Portuguese Talent Overview module | pt |
| `STORY_TITLES` | "Story" words (câu chuyện, histoire, história, historia, kisah) | 5 | A story component is Description; a free-form module is Lore. |

**Damaged keys** are entries whose original text was replaced by `??`
(an encoding accident). They match nothing; the strings must be fetched
again.

## 2. Headings matched by their own wording

None of these are translated first. Each language has to be listed in the
pattern itself.

| Where | What it decides | Languages |
|---|---|---|
| `RECOMMENDATION_BLOCKS` | Character Archive recommendations: which block a heading starts (Talent Overview, weapons, artifacts, teams) | ru, en, it, vi, es, pt |
| `TEAM_EXAMPLES_HEADING` | Which team block pays Team Recommendations (20/10 per team) | ru, en, it, vi, pt |
| `RECOMMENDATION_BLOCKS` "team" pattern, non-example headings | A teammates block: Teammate Recommendations 100/70 once | ru, es |
| `RELATIONSHIPS_HEADING` | Character Archive lore: relationships sections (40/20 per block). Picker fallback. | ru, en, it, es |
| `QUEST_SECTION_HEADING` | Character Archive lore: quest sections (80/60 per quest block); gold lines there are labels. Picker fallback. Also ends relationships. | ru, en, it (Archon, Story, Events) |
| `geographyPropertiesRows` "Related Items" (via `englishSectionName`: Related Books and Items, Related Quests and their translations in `SECTION_ALIASES`) | Nations/Affiliations/Definitions Properties: 20 / 10 per section instead of per row (same amount for a one-row table) | the translation tables |
| `questModuleRows` "Additional Information" module title (`additional information`, `дополнительная информация`, `дополнительно`) | Quests: 20 / 20 per section, every heading opens one | ru, en (other languages through `MODULE_RU`) |
| `CONTAINER_TITLE` | Properties/Details container modules (per-section scoring inside) | ru, en |
| `HEADER_LABELS` | Table column labels treated as a header row, which changes row counts | ru |
| `MEDIA_MODULE_NAME` | Media module title | ru, en, ja, ko, zh, fr, de, es, pt |
| `MEDIA_DATE` | A media entry needs a date. Month names are ru and en; numeric dates work in any language. | ru, en (+ numeric) |
| `SHOP_RECIPE_TITLE` | Recipe columns in shop tables | most |
| `enemySectionKind` | Enemies: Tutorial / Guide / Location sections | most (on top of the table translation) |
| `resourceSectionKind` | Teyvat's Resources section kinds | ru, en (on top of the table translation; picker fallback) |
| `isRecommendedCharactersModule`, dynamic skin and source patterns | TCG / character card modules | most |
| `scoring/domain.js`, `scoring/firearm.js` (`match`) | Domain and Firearm sections | English name + ru |

## 3. Module checks on the English name, with a Russian fallback

These read the English name from section 1, so they work in any language
`MODULE_RU` knows. Their own pattern adds only Russian (and English) for when
no English name exists.

`isAscendModule`, `isAttributesModule`, `isDescriptionModule`,
`isTimelineModule`, `isDialogueModule`, `isBookContentsModule` (also module id
42), `isPropertiesModule` (many languages, plus module ids), `isCharacterLoreModule`,
`isRecommendationsModule`, `isGalleryModule` (also the component),
`loreSectionKind`, `isOverviewModule`, `isOverviewLikeModule`, `editorKind`.

## 4. Matched without wording

- Character Archive relationship blocks: the bold gold line that opens each
  block (`countCharacterLoreBlocks`).
- Recommendation label columns ("3★", "4 piezas"): a number and at most one
  word (`isLabelCell`).
- Component types (`gallery_character`, `story`, `voice`, `customize`…) and
  fixed module ids.

## Fetched so far

| Language | Articles |
|---|---|
| ru, en | the whole corpus (4022 too) |
| it | 10920, 10842, 4022, 2850 |
| vi, fr | 10920 |
| es, pt | 9122 |
