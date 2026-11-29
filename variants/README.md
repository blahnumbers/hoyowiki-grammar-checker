# Варианты сборки: Firefox, Opera, Yandex

Версия: **1.11.13**.

Собираются скриптом:

```powershell
.\_build_variants.ps1
```

Результат в `dist/`:

| Файл | Браузер | Особенности |
|---|---|---|
| `hoyowiki-grammar-checker-1.11.13-firefox.zip` | Firefox 140+ | `sidebar_action`, event page, шим для боковой панели |
| `hoyowiki-grammar-checker-1.11.13-opera.zip` | Opera | без Side Panel API: панель открывается плавающим окном |
| `hoyowiki-grammar-checker-1.11.13-yandex.zip` | Яндекс.Браузер | то же, что Opera: совместимый вариант без side panel |

Chrome и Edge используют основной пакет
`dist/hoyowiki-grammar-checker-<версия>-store.zip`.

## Firefox

Что отличается от Chromium-сборки:

- `side_panel` заменён на `sidebar_action` с тем же
  `sidepanel/sidepanel.html`;
- `background.service_worker` заменён на `background.scripts` +
  `firefox-shim.js` (в Firefox MV3 фон — event page);
- добавлен `browser_specific_settings.gecko`:
  - id `hoyowiki-reward-check@soulmatesneverdie`,
  - `strict_min_version: "140.0"`,
  - `data_collection_permissions.required: ["websiteContent"]` — текст статьи
    передаётся в LanguageTool при запуске проверки;
- удалено разрешение `sidePanel`;
- `firefox-shim.js` отображает `chrome.sidePanel.open/setOptions` на
  `browser.sidebarAction`.

Поведение:

- кнопка на панели инструментов открывает боковую панель Firefox;
- кнопка на странице пытается открыть её же; если Firefox требует
  пользовательский жест, открывается плавающее окно (как раньше);
- кнопка **⤢** в панели закрывает боковую панель и открывает плавающее окно.

Проверка:

```text
npx web-ext lint --source-dir dist/_variants/firefox
→ 0 errors, 52 warnings (sidePanel в исходниках + innerHTML)
```

Предупреждения `UNSUPPORTED_API` относятся к вызовам `chrome.sidePanel` в
`background.js`; в Firefox их перехватывает шим. `UNSAFE_VAR_ASSIGNMENT` —
обычные предупреждения валидатора про `innerHTML`, не блокируют подпись.

> Полный прогон в самом Firefox не автоматизирован (Playwright не загружает
> расширения в Gecko). Перед отправкой в AMO нужно вручную проверить: панель,
> расчёт награды, проверку текста и Google Docs.

## Opera

- удалены `side_panel` и разрешение `sidePanel`;
- боковая панель не используется: кнопка на странице сразу открывает
  плавающее окно;
- остальной код без изменений.

Проверено в Chromium: пакет загружается, кнопка на странице открывает
плавающую панель.

Публикация: https://addons.opera.com/developer/ — загружается этот ZIP
(manifest в корне).

## Яндекс.Браузер

- тот же совместимый вариант, что и Opera: без `side_panel`;
- причины: поддержка Side Panel API в разных версиях Яндекса отличается,
  плавающее окно работает везде;
- если Яндекс.Браузер в конкретной сборке поддерживает `chrome.sidePanel`,
  панель всё равно откроется как окно — функциональность не страдает.

Проверено в Chromium: пакет загружается, панель открывается.

## Общее для всех вариантов

- Данные разбиты на части меньше 5 МБ (`glossary-1/2`, `ru_words-1/2`) —
  требование AMO. Логика загрузки общая для всех браузеров.
- Версия берётся из `extension/manifest.json`.
- ZIP плоский: `manifest.json` в корне, без вложенной папки.
