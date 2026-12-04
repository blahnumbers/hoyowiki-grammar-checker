# Материалы для магазинов — HoYoWiki Reward Check 1.11.38

Всё, что нужно для публикации в Chrome Web Store и Microsoft Edge Add-ons.

## Файл для загрузки

```text
dist/hoyowiki-grammar-checker-1.11.38-store.zip
```

- `manifest.json` лежит **в корне** архива — именно так требуют оба магазина.
- Размер: 3,46 МБ.
- SHA-256: `da3a5c028678cf9a5089324c74744339807405870b849a55e46159cba5645980`.
- Проверен в headless Chromium: расширение загружается, боковая панель отрисовывается, словарь внутри.

Обычный релизный ZIP (`hoyowiki-grammar-checker-1.11.38.zip`) для магазина **не подходит**: в нём файлы лежат внутри папки.

## Скриншоты для карточки

Требование обоих магазинов: **1280×800**, до 5 штук в Chrome (в Edge — до 10).

Порядок загрузки:

| # | Файл | Что показывает |
|---|---|---|
| 1 | `screenshots/reward-article-en-1280x800.png` | Статья Everfrozen Earth: 1 010 / 620 |
| 2 | `screenshots/check-article-en-1280x800.png` | Проверка статьи: 12 проблем с заменами |
| 3 | `screenshots/check-docs-en-1280x800.png` | Проверка Google Docs: 12 проблем |
| 4 | `screenshots/audit-versions-en-1280x800.png` | Аудит: 510 / 310 по модулям |
| 5 | `screenshots/editor-delta-en-1280x800.png` | Режим писателя: правка до отправки |

Дополнительно (не входят в пятёрку, можно заменить любой слот):

- `screenshots/reward-event-en-1280x800.png` — вторая награда: Mikawa Flower Festival, 2 170 / 1 970.

## Иконки и промо

- `icon-300x300.png` — логотип магазина для Edge (Chrome берёт иконку из манифеста).
- `promo-440x280.png` — маленькая промо-плитка Chrome (необязательно).
- Иконка расширения 128×128 уже в архиве: `icons/icon128.png`.

## Ссылки для магазинов

- Политика конфиденциальности (EN, опубликована):
  https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html
- Исходный код: https://github.com/soulmatesneverdie/hoyowiki-grammar-checker
- Поддержка: https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues

## Документы

- `listing-en.md` — **основная карточка** для Chrome Web Store и Edge Add-ons: название, краткое и подробное описание, категория, порядок скриншотов (EN).
- `listing-ru.md` — необязательная русская локализация карточки; для основной публикации не нужна.
- `privacy-policy.md` — политика конфиденциальности (RU + EN).
- `privacy-policy.html` — готовая страница для публикации (GitHub Pages, свой сайт).
- `permissions.md` — обоснование каждого разрешения: готовые тексты для полей магазина.
- `publishing-checklist.md` — пошаговая публикация в Chrome и Edge.
- `browsers.md` — какие ещё браузеры возможны и что для них нужно.

## Как пересобрать

```powershell
.\_build_store.ps1                  # плоский ZIP для магазина
node tests\_verify_store.mjs        # проверка ZIP в headless Chromium
```

Скриншоты:

```powershell
node tests\_store_shots.mjs         # награда RU/EN и проверка на макете
node tests\_store_shots_reward.mjs  # писательский режим и аудит
.\_compose_store_shots.ps1          # 1280×800 из реальных снимков + промо
```

Реальные снимки для композиции берутся из
`C:\Users\annia\OneDrive\Documents\ShareX\Screenshots\2026-12`; при переносе
проекта путь нужно поправить в `_compose_store_shots.ps1`.
