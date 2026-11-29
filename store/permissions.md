# Разрешения расширения — обоснование для магазинов

Готовые формулировки для полей «Justification» в Chrome Web Store и «Notes for certification» в Partner Center.

## Chrome Web Store → Privacy practices

### Single purpose

```text
The extension calculates the reward for editing Genshin Impact articles on HoYoWiki using the community Rewards 2.2 rules and checks article text for grammar, spelling and terminology issues.
```

### storage

```text
Stores the user's own settings, personal dictionary, downloaded reward rules and check-list, and article snapshots used to calculate the reward for an edit. Data stays in the browser.
```

### unlimitedStorage

```text
The bundled Russian word list, dictionaries and the reward/check-list cache exceed the default 5 MB quota. No user data is added beyond the extension's own reference data and settings.
```

### activeTab

```text
Gives temporary access to the current HoYoWiki or Google Docs tab when the user clicks the extension icon, so the side panel can read the open article and show its reward.
```

### scripting

```text
Injects the already bundled content script into the active wiki or Google Docs tab when the side panel is opened, if the declared content script is not yet present (for example after an extension update).
```

### clipboardRead

```text
Reads the clipboard only when the user presses the paste button in Google Docs, to check text that Google Docs exposes through the clipboard fallback.
```

### clipboardWrite

```text
Writes to the clipboard only when the user presses a copy button (for example to copy a corrected fragment or a report).
```

### alarms

```text
Periodically refreshes the public Wiki Translation Check List spreadsheet so reward values stay current without keeping a page open.
```

### sidePanel

```text
The extension's main interface is a Chrome side panel that stays open next to the article while the user edits it.
```

### Host permissions

```text
https://wiki.hoyolab.com/* — read the open HoYoWiki article/editor and show the reward panel on it.
https://docs.google.com/* — check text in Google Docs documents.
https://*.googleusercontent.com/* — load images used by Google Docs content when checking a document.
https://api.languagetool.org/* — send article text for grammar and spelling checking when the user runs a check.
https://sg-act-public-api.hoyolab.com/* — public HoYoWiki API: article structure, module list and reward caps by entry ID.
https://sg-act-public-api-static.hoyolab.com/* — public static assets (images) referenced by article modules.
https://bbs-api-os.hoyolab.com/* — public HoYoLAB API used to detect the signed-in author for author-specific reward rules.
```

### Optional host permissions

```text
https://*/* and http://*/* are optional and requested only if the user enters a custom LanguageTool server address in the settings. They are never requested on install.
```

### Remote code

```text
No. All JavaScript is bundled in the package; the extension does not load or execute remote code.
```

### Data usage disclosure

Рекомендуется отметить:

- **Website content** — текст статьи обрабатывается и при запуске проверки передаётся в LanguageTool для проверки. Разработчик его не хранит и не получает.
- **User activity / settings** — настройки и личный словарь хранятся локально/в sync браузера.

Не отмечать: health, financial, authentication, personal communications, location, web history.

Обязательно подтвердить три пункта Chrome:

```text
I do not sell or transfer user data to third parties, outside of the approved use cases.
I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
I do not use or transfer user data to determine creditworthiness or for lending purposes.
```

## Microsoft Edge Add-ons → Notes for certification

```text
Single purpose: reward calculation for Genshin Impact HoYoWiki edits and text checking.

How to test:
1. Install the extension and open https://wiki.hoyolab.com/pc/genshin/entry/2212?lang=ru-ru
2. Click the extension icon — the side panel opens with the Reward tab and a calculated total.
3. Switch to the Check tab and press “Check article” to run a grammar check (text is sent to api.languagetool.org).
4. On an editor page (wiki.hoyolab.com/pc/genshin/editor/...) the Reward tab scores only confirmed edits (“Edit” → change → “Confirm”).
5. The ⤢ button in the side panel header opens the same panel as a floating window.

No account or test credentials are required. The extension has no remote code, no ads and no analytics. Article text is sent to LanguageTool only when the user starts a check; settings and the personal dictionary stay in browser storage.
```

## Соответствие политикам

- **Одно назначение** — расчёт награды и проверка текста; нет скрытых функций.
- **Минимальные права** — запрашиваются только домены, на которых расширение работает.
- **Прозрачность** — политика конфиденциальности перечисляет LanguageTool, Google Sheets и HoYoLAB API.
- **Нет удалённого кода** — все скрипты в пакете; обновления только через магазин.
- **Нет рекламы и аналитики** — нет сторонних SDK.
