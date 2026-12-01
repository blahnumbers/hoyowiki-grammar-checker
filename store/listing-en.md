# HoYoWiki Reward Check — Chrome Web Store / Edge Add-ons listing (EN)

This is the primary listing for both stores. Use the same text, screenshots and
icon in Chrome Web Store and Microsoft Edge Add-ons.

## Name

```text
HoYoWiki Reward Check
```

## Short description (up to 132 characters)

```text
Reward calculator for Genshin Impact HoYoWiki edits with Rewards 2.2 rules, lore and media, plus text checks.
```

## Detailed description

```text
Calculates the reward for editing Genshin Impact articles on HoYoWiki and checks the text before you submit it. Works in the Chrome or Edge side panel and in a floating window over the page.

REWARD CALCULATION

• Rewards 2.2 rates per section, image, table, row, media entry and dialogue.
• Three modes: first-time editing, adding content, error correction.
• “Whole article” and “Current edit” views show the value of every module and every change.
• Writer mode: points are given only for confirmed edits — “Edit” → change → “Confirm”. Accidental changes and language loading are ignored.
• Lore sections are paid from the Lore sheet of the Wiki Translation Check List: Events, Archon Quests, Areas/Locations, Buildings and the Lore module. Multiple Archon Quest rewards are summed.
• Media is detected by its format even inside another section: image or video, date, text and a HoYoLab/YouTube link.
• Rejected-version import and content from a notification: the extension remembers the version before the import and scores only the difference.
• Version audit: compares the old and the new article version and suggests a reward per module.
• Warns when the reward selected on the site is noticeably higher than the calculated one.
• The official rewards file and check list update automatically.

TEXT CHECKS

• Grammar and spelling via LanguageTool and Hunspell.
• Genshin Impact terminology: glossary, case forms, and the official 1.0–7.0 EN-RU text dump with 845,000 lines.
• Built-in allow-list for community names and terms such as Rächer of Solnari, moongate, Mikawa, Kamai and hagoita.
• Ordinary words are not “corrected” into similar terms.
• Personal dictionary that survives extension updates.
• Works on HoYoWiki articles and Google Docs documents.
• The Check tab is fully localized: on an English article every label, counter and message is in English.

INTERFACE

• Side panel docked next to the article, with a floating-window mode (⤢).
• The page button, the toolbar icon and Alt+Shift+G all open the panel.
• Reward, Check, audit and editor views share the same interface.

LANGUAGES

• Interface in 15 HoYoWiki languages: English, Russian, German, Spanish, French, Indonesian, Japanese, Korean, Portuguese, Thai, Vietnamese, Turkish, Simplified and Traditional Chinese, Italian.
• The interface language follows the page automatically: an English article shows no Russian words.
• Grammar and spelling checks support Russian and English.

PRIVACY

• No account, ads, analytics or telemetry.
• Settings and the personal dictionary are stored in the browser (with sync enabled — in your browser account).
• Text is sent to api.languagetool.org only when you run a grammar check yourself.
• Full policy: https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html

GETTING STARTED

1. Install the extension.
2. Open an article or the editor on wiki.hoyolab.com, or a Google Docs document.
3. Click the extension icon to open the side panel.
4. The “Reward” tab shows the calculation, the “Check” tab shows text issues.
5. Press “Check Entry” to run the check; a spinner shows that it is working.
6. The ⤢ button in the header turns the side panel into a floating window.

Keyboard shortcut: Alt+Shift+G.

Free, no ads, no subscriptions. This is an unofficial community tool, not affiliated with HoYoverse or HoYoLAB.
```

## Category

`Productivity`

## Listing languages

- **English — primary** for Chrome Web Store and Edge Add-ons.
- Russian is optional and not needed for the main listing.

## Screenshots (1280×800, card order)

For an English listing, lead with the English screenshots:

1. `screenshots/reward-article-en-1280x800.png` — Everfrozen Earth: 1,010 original / 620 localization.
2. `screenshots/check-article-en-1280x800.png` — article check: 12 issues with ready replacements.
3. `screenshots/check-docs-en-1280x800.png` — Google Docs check: 12 issues without leaving the editor.
4. `screenshots/audit-versions-en-1280x800.png` — version review: 510 / 310 across modules.
5. `screenshots/editor-delta-en-1280x800.png` — writer mode: preview the reward for an edit.

Backup: `screenshots/reward-event-en-1280x800.png` — Mikawa Flower Festival: 2,170 / 1,970.

All images are exactly 1280×800.

## Icon and promo

- Extension icon in the package: `icons/icon128.png` (128×128).
- Edge store logo: `store/icon-300x300.png` (300×300).
- Optional Chrome promo tile: `store/promo-440x280.png`.

## Links

- Homepage / source: https://github.com/soulmatesneverdie/hoyowiki-grammar-checker
- Support: https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues
- Privacy policy:
  https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html

## Chrome Web Store fields

- Name: `HoYoWiki Reward Check`
- Summary: short description above
- Description: detailed description above
- Category: `Productivity`
- Language: `English`
- Privacy policy URL: the published policy link
- Visibility: Public or Unlisted

## Microsoft Edge Add-ons fields

- Display name: `HoYoWiki Reward Check`
- Short description: the same short description
- Long description: the same detailed description
- Category: `Productivity`
- Languages: `English`
- Store logo: `store/icon-300x300.png`
- Privacy policy URL: the published policy link
- Notes for certification: see `permissions.md`

## Review notes

- Single purpose: reward calculation for HoYoWiki edits and text checking.
- No remote code: every script is bundled.
- Permissions are explained in `permissions.md`.
- Text is sent to LanguageTool only on an explicit user action.
- No account or test credentials are required.
