# HoYoWiki Reward Check

A Chrome and Edge extension for Genshin Impact articles on HoYoWiki: it
calculates the reward for an article, an edit or an audit, and checks grammar,
spelling and official game terms. It also checks Google Docs text.

![Reward tab](docs/images/reward.png)

## Features

Reward tab:

- The reward for a published article, for the writer's changes in the
  editor, and for a submission in the moderator's audit.
- A breakdown by article section, for the original and the localization.
- First fill, content addition and error correction.
- Rates from the community rules sheet and the translation team's check
  list; the check list updates by itself.
- Warnings where HoYoWiki's own section limits are lower than the reward.

Check tab:

- Grammar and punctuation (LanguageTool), spelling (Hunspell, on the
  computer) and official game terms (EN-RU glossary).
- Clicking an issue scrolls the article to it.
- A personal dictionary for names and words the checker does not know.
- Google Docs documents, or their text pasted into the panel.

Everywhere:

- A floating panel on the page or Chrome's side panel.
- Articles in all 15 wiki languages; the interface is in English or Russian,
  and the grammar check covers Russian and English.

![Check tab](docs/images/check.png)

## Installation

1. Clone the repository or download it as a ZIP.
2. Open `chrome://extensions` (or `edge://extensions`) and enable
   **Developer mode**.
3. **Load unpacked** → the `extension` folder.

After an update, press **⟳ Reload** on the extension card and refresh the
HoYoWiki tab.

## Privacy

Grammar is checked by `https://api.languagetool.org`; spelling and terms are
checked locally. A local LanguageTool server can be set in the settings:

```powershell
java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081
```

Policy: https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html

## Development

```powershell
npm test                    # all tests, offline
npm run test:golden:node    # golden articles on Node
npm run build:rewards       # rules from data/rewards/rewards_rules.json
npm run build:glossary
npm run build:vendor        # nspell bundle
npm run build:store         # Chrome Web Store / Edge ZIP
npm run build:variants      # Firefox, Opera, Yandex ZIPs
```

## Disclaimer

An unofficial community tool, not affiliated with HoYoverse, HoYoLAB or
Google. Genshin Impact and related names are trademarks of their owners.
