# HoYoWiki Reward Check

A Chrome and Edge extension for Genshin Impact articles on HoYoWiki: it
calculates the reward for an article, an edit or an audit, and checks grammar,
spelling and official game terms. It also checks Google Docs text.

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
