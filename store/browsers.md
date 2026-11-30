# Другие браузеры: что возможно

Коротко: **Chrome Web Store покрывает почти все Chromium-браузеры**. Отдельная
сборка нужна только для Firefox и Safari, потому что у них другие API боковой
панели.

## Готовые сборки

Собраны и лежат в `dist/` (версия 1.11.31):

| Файл | Для кого | Что внутри |
|---|---|---|
| `…-1.11.31-store.zip` | Chrome Web Store, Edge Add-ons | полный Chromium-пакет с боковой панелью |
| `…-1.11.31-opera.zip` | Opera Add-ons | без `side_panel`: панель открывается окном |
| `…-1.11.31-yandex.zip` | Яндекс.Браузер | то же совместимое поведение |
| `…-1.11.31-firefox.zip` | addons.mozilla.org | `sidebar_action`, event page, шим панели |

Подробности: `variants/README.md`. Firefox-пакет проходит
`web-ext lint` без ошибок; Opera и Яндекс проверены загрузкой в Chromium.

## Матрица

| Браузер | Движок | Установка | Нужна отдельная сборка? | Боковая панель |
|---|---|---|---|---|
| Chrome | Chromium | Chrome Web Store | нет | да (`chrome.sidePanel`, 114+) |
| Microsoft Edge | Chromium | Edge Add-ons (или CWS) | нет, тот же ZIP | да (Edge 114+) |
| Brave | Chromium | Chrome Web Store | нет | да в свежих версиях; иначе плавающее окно |
| Vivaldi | Chromium | Chrome Web Store | нет | да в свежих версиях; иначе плавающее окно |
| Opera | Chromium | Opera Add-ons или «Install Chrome Extensions» + CWS | нет | зависит от версии; иначе плавающее окно |
| Yandex Browser | Chromium | Chrome Web Store | нет | зависит от версии; иначе плавающее окно |
| Firefox | Gecko | addons.mozilla.org (AMO) | **да, порт** | через `sidebar_action` |
| Safari (macOS/iOS) | WebKit | App Store | **да, конвертация + Xcode** | нет прямого аналога |
| Chrome для Android | Chromium | — | — | расширения не поддерживаются |

## Chromium-браузеры (без изменений кода)

Один и тот же `store`-ZIP работает в Chrome, Edge, Brave, Vivaldi, Opera и
Яндекс.Браузере. Отдельно публиковать нужно только там, где есть свой магазин:

- **Edge Add-ons** — обязательная отдельная карточка (см. `publishing-checklist.md`).
- **Opera Add-ons** — https://addons.opera.com/developer/, бесплатная проверка,
  загружается тот же ZIP. Пользователи Opera также могут поставить расширение
  из Chrome Web Store через дополнение «Install Chrome Extensions».
- **Brave / Vivaldi / Яндекс** — своих обязательных магазинов нет, расширение
  ставится прямо из Chrome Web Store.

Если в браузере нет `chrome.sidePanel`, расширение автоматически откроет
плавающее окно поверх страницы. Это уже встроенный запасной вариант, поэтому
дополнительный код не нужен.

## Firefox: порт подготовлен

Firefox не поддерживает `chrome.sidePanel` — это единственное серьёзное
отличие. Порт уже собран: `dist/hoyowiki-grammar-checker-1.11.31-firefox.zip`,
подробности в `variants/README.md`.

Что сделано:

1. **Манифест**
   - добавить `browser_specific_settings.gecko.id` (например,
     `hoyowiki-reward-check@soulmatesneverdie`);
   - заменить `side_panel` на `sidebar_action` с `default_panel`;
   - `background.service_worker` заменить на `background.scripts` +
     `persistent: false` (в Firefox MV3 фон — event page, а не service worker);
   - добавить `browser_specific_settings.gecko.data_collection_permissions`
     (требование AMO для новых отправок).
2. **Код**
   - `chrome.sidePanel.open/setOptions` → `browser.sidebarAction.open()`;
     `sidebarAction` можно открыть только из обработчика действия
     пользователя, поэтому кнопку на странице нужно вести через
     `browser.runtime.sendMessage` и `action.onClicked`;
   - закрытие панели (`setOptions({enabled:false})`) в Firefox не работает —
     «открыть как окно» делать через `browser.windows.create` с
     `sidepanel/sidepanel.html`;
   - проверить промисы: в Firefox надёжнее `browser.*`, а не `chrome.*`;
   - `clipboardRead` работает, но только по жесту пользователя.
3. **Проверка**
   - `web-ext lint`, `web-ext run`;
   - прогон `npm test` и `npm run test:reward` в Firefox;
   - проверка боковой панели на статье и в Google Docs.

Проверка: `npx web-ext lint` — 0 ошибок (52 предупреждения). Публикация в AMO
бесплатная, проверка обычно от нескольких часов до нескольких дней. Перед
отправкой нужен ручной прогон в Firefox: Playwright не загружает расширения
в Gecko.

Ориентир на ручную проверку и возможные правки: **полдня**. Сам порт уже
готов.

## Safari: конвертация и App Store

Safari-расширения — это Xcode-проект, а не ZIP.

Что нужно:

1. macOS + Xcode.
2. `safari-web-extension-converter extension/` — создаёт проект.
3. Заменить отсутствующие API: у Safari нет `chrome.sidePanel` и аналога
   боковой панели. Панель открывается как popup или как внедрённое окно
   поверх страницы (у нас уже есть плавающее окно — его и использовать).
4. Проверить `chrome.storage`, `scripting`, `declarativeNetRequest` (не
   используется), сетевые запросы к LanguageTool.
5. Apple Developer Program — **$99 в год**.
6. Публикация в App Store (обязательная проверка Apple) или распространение
   подписанного приложения вне магазина.
7. Для iPhone/iPad — отдельная сборка через App Store.

Ориентир: **1–2 недели** работы плюс ежегодная оплата. Имеет смысл только если
среди редакторов есть пользователи Safari.

## Что публиковать в первую очередь

1. **Chrome Web Store** — покрывает Chrome, Brave, Vivaldi, Яндекс и (частично)
   Opera.
2. **Edge Add-ons** — тот же ZIP, отдельная карточка.
3. **Opera Add-ons** — по желанию, тот же ZIP.
4. **Firefox** — только если нужна аудитория Gecko; требует порта.
5. **Safari** — только при наличии Mac и необходимости.

## Важно про обновления

Автоматические обновления работают **только через магазин**. Если раздавать
ZIP или CRX с сайта, Chrome на Windows и macOS блокирует установку не из
магазина, а обновления не приходят. Исключение — централизованная установка
через политики организации (Google Admin / `ExtensionSettings`), но тогда
нужен домен Workspace и админ.

Поэтому для «чтобы у людей изменения приходили сами» достаточно Chrome Web
Store (и Edge Add-ons для пользователей Edge).
