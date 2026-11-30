# Материалы для магазинов — HoYoWiki Reward Check 1.11.24

Всё, что нужно для публикации в Chrome Web Store и Microsoft Edge Add-ons.

## Файл для загрузки

```text
dist/hoyowiki-grammar-checker-1.11.24-store.zip
```

- `manifest.json` лежит **в корне** архива — именно так требуют оба магазина.
- Размер: 3,21 МБ.
- SHA-256: `953267096e21081234c546bbab2a6fc56b0624916d38c7da6e77efd0087a0f04`.
- Проверен в headless Chromium: расширение загружается, боковая панель отрисовывается, словарь внутри.

Обычный релизный ZIP (`hoyowiki-grammar-checker-1.11.24.zip`) для магазина **не подходит**: в нём файлы лежат внутри папки.

## Скриншоты для карточки

Требование обоих магазинов: **1280×800**, до 5 штук в Chrome (в Edge — до 10).

Порядок загрузки:

| # | Файл | Что показывает |
|---|---|---|
| 1 | `screenshots/reward-ru-1280x800.png` | Расчёт награды в русском интерфейсе |
| 2 | `screenshots/reward-article-en-1280x800.png` | Статья Moon-Prayer Night: 5 920 / 5 410 |
| 3 | `screenshots/editor-delta-ru-1280x800.png` | Режим писателя: 60 баллов за подтверждённую правку |
| 4 | `screenshots/audit-versions-en-1280x800.png` | Сравнение версий: 90 баллов за изменения |
| 5 | `screenshots/check-ru-1280x800.png` | Проверка статьи: 20 проблем с заменами |

Дополнительно (не входят в пятёрку, можно заменить любой слот):

- `screenshots/reward-en-1280x800.png` — английский интерфейс на статье Аждаха.
- `screenshots/audit-ru-1280x800.png` — аудит на русском (синтетический макет).
- `screenshots/check-page-ru-1280x800.png` — проверка на реальной странице без ошибок.
- `screenshots/editor-delta-ru-1280x800.png` — писательский режим.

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
`C:\Users\annia\OneDrive\Documents\ShareX\Screenshots\2026-11`; при переносе
проекта путь нужно поправить в `_compose_store_shots.ps1`.
