# Reward scoring notes

These notes record rule decisions that override the older 2.2 spreadsheet
wording. The extension code is the source of truth.

## Overview

- **The old 100/200 "depending on size" Overview rate is cancelled.**
- Overview is paid **20 per functional table row** (localization: **10**).
- A words-only header row is not a functional row.
- This applies to Overview/Properties/Details modules in NPC, Geography
  (Nations), Groups (Affiliations) and Definitions articles.

## Relationships

For NPC, Geography (Nations), Groups (Affiliations) and Definitions articles a
section is treated as **Relationships** when it looks like a two-column table:

- left column: names or wiki links / entries;
- right column: text.

The section title does not have to be literally "Relationships". The normal
Relationships reward is **30 per relationship** (localization: **20**).

## Modes and languages

Section recognition must work the same in:

1. the article view;
2. the writer editor (delta and whole article);
3. the moderator audit.

The canonical English section name is used for matching, so the rule must not
depend on the UI or article language.
