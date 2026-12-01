# Политика конфиденциальности — HoYoWiki Reward Check

Обновлено: 29 ноября 2026 г.
Версия расширения: 1.11.32.

HoYoWiki Reward Check — неофициальный инструмент сообщества. Он не связан с HoYoverse, HoYoLAB или Google.

## Коротко

- У расширения нет аккаунта, рекламы, аналитики и телеметрии.
- Разработчик не собирает и не продаёт персональные данные.
- Настройки, личный словарь и снимки статей хранятся в вашем браузере.
- Текст статьи отправляется на LanguageTool только тогда, когда вы сами запускаете проверку грамматики.

## Какие данные обрабатываются

### 1. Настройки расширения

Что: включённые проверки (грамматика, орфография, термины), язык, лимит символов, адрес сервера LanguageTool, API-ключ (если вы его указали), игнорируемые слова.

Где: `chrome.storage.sync` (синхронизируется между вашими браузерами, если синхронизация включена) и `chrome.storage.local`.

Зачем: чтобы расширение работало с вашими параметрами.

### 2. Личный словарь

Что: слова и термины, которые вы добавили вручную.

Где: `chrome.storage.sync` и `chrome.storage.local`. Сохраняется при обновлении расширения.

### 3. Снимки статей для расчёта награды

Что: идентификатор статьи, названия модулей, текст и разметка модулей на момент начала редактирования, количество изображений, таблиц, строк и медиа, время снимка.

Где: `chrome.storage.local`, только на вашем устройстве.

Зачем: чтобы награда считалась по разнице между версией до и после правки.

### 4. Кэш файла наград и чек-листа

Что: копия публичной таблицы Wiki Translation Check List (награды, лимиты, строки чек-листа) и правила Rewards 2.2.

Где: `chrome.storage.local`.

Зачем: чтобы расчёт работал без повторной загрузки таблицы при каждом открытии.

### 5. Текст статьи

Что: текст и фрагменты разметки открытой статьи HoYoWiki или документа Google Docs.

Где: обрабатывается локально в браузере. На сервер LanguageTool отправляется только при нажатии «Проверить» (или при включённой автопроверке) — вместе с выбранным языком.

Зачем: грамматика, орфография и поиск ошибок в терминах.

### 6. Буфер обмена

Что: текст из буфера обмена.

Когда: только когда вы сами нажимаете кнопку вставки в Google Docs. Запись в буфер — только по явной кнопке копирования.

## Кому передаются данные

| Получатель | Что передаётся | Когда | Политика |
|---|---|---|---|
| LanguageTool, `api.languagetool.org` | Текст статьи и код языка | Только при запуске проверки грамматики | https://languagetool.org/legal/privacy |
| Google Sheets, `docs.google.com` | Ничего о вас; расширение только скачивает публичную таблицу чек-листа | Периодически и при обновлении | https://policies.google.com/privacy |
| Публичный API HoYoLAB, `sg-act-public-api.hoyolab.com`, `bbs-api-os.hoyolab.com` | ID статьи и язык для получения публичных данных статьи | При открытии статьи | https://www.hoyolab.com/ |
| Ваш собственный сервер LanguageTool | Текст и язык | Только если вы сами указали другой адрес в настройках | Определяется вами |

Расширение не передаёт данные рекламным сетям, брокерам данных и аналитическим сервисам. Разработчик не получает копию ваших настроек, словаря, снимков статей или проверяемого текста.

## Разрешения и зачем они нужны

- `storage`, `unlimitedStorage` — настройки, словарь, кэш правил и словаря русского языка.
- `activeTab`, `scripting` — подключить панель к текущей вкладке HoYoWiki или Google Docs.
- `sidePanel` — показать интерфейс в боковой панели.
- `alarms` — периодически обновлять публичный чек-лист.
- `clipboardRead`, `clipboardWrite` — вставка и копирование текста по вашей команде в Google Docs.
- Доступ к `wiki.hoyolab.com`, `docs.google.com`, `*.googleusercontent.com` — работа на страницах вики и в документах.
- Доступ к `api.languagetool.org` — проверка текста.
- Доступ к API HoYoLAB — публичные данные статьи по её ID.
- Необязательный доступ к другим сайтам — только если вы сами укажете собственный сервер LanguageTool.

## Срок хранения

Локальные данные хранятся, пока вы не удалите расширение или не очистите его данные. Данные в `chrome.storage.sync` хранятся, пока вы не удалите их в настройках расширения или в аккаунте браузера.

## Безопасность

Все сетевые запросы идут по HTTPS. Расширение не загружает и не исполняет удалённый код: все скрипты входят в пакет.

## Дети

Расширение не предназначено для детей младше 13 лет и не собирает данные о них.

## Ваши права

Вы можете в любой момент посмотреть, изменить или удалить сохранённые данные: удалить словарь и настройки в параметрах расширения либо удалить расширение целиком. Запросы по данным можно отправить через https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues.

## Ограниченное использование (Chrome Web Store)

Использование данных ограничено назначением расширения: расчёт награды за правки статей HoYoWiki и проверка текста. Данные не продаются, не используются для рекламы, не передаются третьим лицам, кроме перечисленных выше сервисов, и не используются для оценки кредитоспособности или целей, не связанных с работой расширения.

## Изменения

Актуальная версия политики публикуется по этому же адресу. При существенных изменениях обновляется дата в начале документа.

## Контакты

GitHub: https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues

---

# Privacy Policy — HoYoWiki Reward Check (EN)

Last updated: 29 November 2026.
Extension version: 1.11.32.

HoYoWiki Reward Check is an unofficial community tool. It is not affiliated with HoYoverse, HoYoLAB or Google.

## Summary

- No account, ads, analytics or telemetry.
- The developer does not collect or sell personal data.
- Settings, the personal dictionary and article snapshots stay in your browser.
- Article text is sent to LanguageTool only when you run a grammar check yourself.

## Data the extension handles

1. **Settings** — enabled checks, language, character limit, LanguageTool server and optional API key, ignored words. Stored in `chrome.storage.sync` and `chrome.storage.local` to make the extension work with your preferences.
2. **Personal dictionary** — words you add manually. Stored in `chrome.storage.sync` and `chrome.storage.local`; survives updates.
3. **Article snapshots for reward calculation** — entry ID, module names, text and markup at the start of editing, counts of images, tables, rows and media, timestamp. Stored in `chrome.storage.local` only, so the reward is calculated from the difference before and after an edit.
4. **Rewards and check-list cache** — a copy of the public Wiki Translation Check List spreadsheet and the Rewards 2.2 rules, stored in `chrome.storage.local` so the calculation works without downloading the sheet every time.
5. **Article text** — processed locally. Sent to the LanguageTool server only when you press “Check” (or with auto-check enabled), together with the selected language, for grammar, spelling and terminology checks.
6. **Clipboard** — read only when you press the paste button in Google Docs; written only on an explicit copy button.

## Recipients

| Recipient | Data | When | Policy |
|---|---|---|---|
| LanguageTool, `api.languagetool.org` | Article text and language code | Only when a grammar check runs | https://languagetool.org/legal/privacy |
| Google Sheets, `docs.google.com` | Nothing about you; the extension only downloads a public spreadsheet | Periodically and on refresh | https://policies.google.com/privacy |
| Public HoYoLAB API | Entry ID and language for public article data | When an article is opened | https://www.hoyolab.com/ |
| Your own LanguageTool server | Text and language | Only if you configure a custom server | Set by you |

No data is shared with ad networks, data brokers or analytics providers. The developer does not receive your settings, dictionary, snapshots or checked text.

## Permissions

- `storage`, `unlimitedStorage` — settings, dictionary, rules cache, Russian word list.
- `activeTab`, `scripting` — attach the panel to the current HoYoWiki or Google Docs tab.
- `sidePanel` — render the interface in the side panel.
- `alarms` — refresh the public check list periodically.
- `clipboardRead`, `clipboardWrite` — paste and copy text on your command in Google Docs.
- Host access to `wiki.hoyolab.com`, `docs.google.com`, `*.googleusercontent.com` — work on wiki pages and documents.
- Host access to `api.languagetool.org` — text checking.
- Host access to the HoYoLAB API — public article data by ID.
- Optional host access — only if you configure a custom LanguageTool server.

## Retention

Local data stays until you remove the extension or clear its data. Sync data stays until you delete it in the extension or in your browser account.

## Security

All network requests use HTTPS. The extension does not load or execute remote code; every script is bundled.

## Children

The extension is not directed to children under 13 and does not collect their data.

## Your rights

You can view, change or delete stored data at any time in the extension settings, or by removing the extension. Data requests: https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues.

## Chrome Web Store Limited Use

Data use is limited to the extension's purpose: reward calculation for HoYoWiki edits and text checking. Data is not sold, not used for advertising, not transferred to third parties except the services listed above, and not used for creditworthiness or purposes unrelated to the extension.

## Changes

The current version is always published at this address. Material changes update the date at the top.

## Contact

GitHub: https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues
