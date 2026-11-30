# Публикация: пошаговый чек-лист

Версия для загрузки: **1.11.27**.

Файл: `dist/hoyowiki-grammar-checker-1.11.27-store.zip`
SHA-256: `665ebc1bd650fb6e1d2f4e97f7a56beb39270b783ea0bc37dc1e655315c35ca1`

---

## 0. Перед загрузкой (5 минут)

- [ ] ZIP собран именно из `_build_store.ps1` (manifest в корне).
- [ ] Версия в `extension/manifest.json` = 1.11.27 и совпадает с `package.json`.
- [ ] `node tests\_verify_store.mjs` → `store zip verify OK`.
- [ ] Скриншоты 1280×800, пять штук из `store/README.md`.
- [ ] Иконка 128×128 — `extension/icons/icon128.png`.
- [ ] Логотип 300×300 для Edge — `store/icon-300x300.png`.
- [ ] Политика конфиденциальности опубликована: https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html
- [ ] Проверено, что расширение работает без «Режима разработчика» (после установки из магазина).

---

## 1. Chrome Web Store

### 1.1. Аккаунт

- [ ] Открыть https://chrome.google.com/webstore/devconsole
- [ ] Войти в Google-аккаунт, которым будете владеть расширением.
- [ ] Оплатить регистрацию разработчика: **$5 разово**.
- [ ] Подтвердить email; для нового аккаунта может понадобиться верификация личности (1–2 дня).

### 1.2. Новый элемент

- [ ] **Add new item** → загрузить `hoyowiki-grammar-checker-1.11.27-store.zip`.
- [ ] Дождаться проверки архива (обычно меньше минуты).
- [ ] Заполнить вкладку **Store listing**:
  - Name: `HoYoWiki Reward Check`
  - Summary: краткое описание из `listing-ru.md` (до 132 символов)
  - Description: подробное описание из `listing-ru.md` (до 16 000 символов)
  - Category: **Productivity**
  - Language: **English** (русскую локализацию карточки добавлять не обязательно)
  - Store icon: 128×128
  - Screenshots: 5 файлов 1280×800 в порядке из `store/README.md`
  - Small promo tile: `promo-440x280.png` (необязательно, но желательно)
  - Homepage URL: `https://github.com/soulmatesneverdie/hoyowiki-grammar-checker`
  - Support URL: `https://github.com/soulmatesneverdie/hoyowiki-grammar-checker/issues`

### 1.3. Privacy practices

- [ ] **Single purpose** — текст из `permissions.md`.
- [ ] **Permission justification** — по одному тексту на каждое разрешение из `permissions.md`.
- [ ] **Remote code** — `No`.
- [ ] **Data usage** — отметить **Website content** (текст статьи передаётся в LanguageTool при проверке). Остальное не отмечать.
- [ ] Подтвердить три обязательных пункта (не продаём данные, не используем не по назначению, не оцениваем кредитоспособность).
- [ ] **Privacy policy URL** — https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html

### 1.4. Distribution

- [ ] Visibility: **Public** (всем) или **Unlisted** (только по ссылке — удобно для команды вики).
- [ ] Regions: все или нужные.
- [ ] Pricing: **Free**.
- [ ] Включить автоматическую публикацию после проверки (если не хотите нажимать «Publish» вручную).

### 1.5. Отправка

- [ ] **Submit for review**.
- [ ] Проверка обычно 1–3 рабочих дня; у нового аккаунта может занять до нескольких недель.
- [ ] При отказе: прочитать причину в письме, исправить, загрузить новую версию (номер версии должен быть больше).

### 1.6. После публикации

- [ ] Открыть страницу расширения в магазине и установить его как обычный пользователь.
- [ ] Проверить: боковая панель, расчёт награды, проверка текста, кнопка ⤢.
- [ ] Удалить распакованную dev-версию, чтобы не было двух копий.

> **Важно:** у версии из магазина будет **другой ID**, поэтому настройки и личный словарь из dev-версии не перенесутся. Их нужно добавить заново. Снимки статей для наград создаются автоматически при открытии статьи.

### 1.7. Следующие обновления

1. Поднять версию в `extension/manifest.json` и `package.json`.
2. Прогнать `npm test` и `npm run test:reward`.
3. Пересобрать `_build_store.ps1`.
4. В консоли: **Package → Upload new package** → **Submit for review**.
5. После одобрения Chrome обновит расширение у пользователей автоматически (обычно в течение нескольких часов, иногда до суток).

---

## 2. Microsoft Edge Add-ons

Тот же ZIP, отдельная карточка.

### 2.1. Аккаунт

- [ ] Открыть https://partner.microsoft.com/dashboard/microsoftedge
- [ ] Войти в аккаунт Microsoft (регистрация бесплатная).
- [ ] Заполнить профиль разработчика; для частного лица достаточно личных данных.

### 2.2. Новое расширение

- [ ] **Create new extension** → загрузить `hoyowiki-grammar-checker-1.11.27-store.zip`.
- [ ] Заполнить **Properties**:
  - Display name: `HoYoWiki Reward Check`
  - Short description: из `listing-ru.md` / `listing-en.md`
  - Long description: подробное описание
  - Category: **Productivity**
  - Languages: English
  - Store logo: `store/icon-300x300.png` (300×300)
  - Screenshots: те же 1280×800 (можно до 10)
  - Small promotional tile: `store/promo-440x280.png` (необязательно)
  - Privacy policy URL: https://soulmatesneverdie.github.io/hoyowiki-grammar-checker/privacy.html
  - Support contact: GitHub Issues
  - Website: репозиторий

### 2.3. Notes for certification

- [ ] Вставить текст из раздела «Microsoft Edge Add-ons → Notes for certification» в `permissions.md`.
- [ ] Указать, что тестовый аккаунт не нужен.
- [ ] Кратко описать шаги проверки: открыть статью → иконка → боковая панель → вкладка «Проверка».

### 2.4. Отправка

- [ ] **Submit**.
- [ ] Сертификация обычно до 7 рабочих дней.
- [ ] При отказе — исправить и отправить новую версию с большим номером.

### 2.5. Обновления

Тот же порядок, что в Chrome: новая версия → ZIP → **Update** → сертификация → автоматическое обновление у пользователей Edge.

---

## 3. Частые причины отказа

| Причина | Как избежать |
|---|---|
| Не объяснены разрешения | Тексты из `permissions.md` для каждого пункта |
| Нет политики конфиденциальности | Опубликовать `privacy-policy.html` по HTTPS |
| «Удалённый код» | У нас нет: все скрипты в пакете, поле Remote code = No |
| Двусмысленное назначение | Одно назначение: награда за правки + проверка текста |
| Скриншоты не того размера | Только 1280×800, без рамок браузера |
| Ключевые слова в описании | Не перечислять чужие бренды через запятую, писать обычным текстом |
| Название вводит в заблуждение | «HoYoWiki Reward Check» — нейтрально, без «official» |

---

## 4. Дисклеймер в карточке

Обязательно оставить строку:

```text
Это неофициальный инструмент сообщества; он не связан с HoYoverse и HoYoLAB.
```

```text
This is an unofficial community tool, not affiliated with HoYoverse or HoYoLAB.
```

---

## 5. Что делать после публикации

- [ ] Добавить ссылки на магазины в `README.md` и релизы GitHub.
- [ ] В релизных заметках указывать: «Обновление придёт автоматически, если расширение установлено из магазина».
- [ ] Для dev-установок оставить инструкцию с `⟳ Обновить`.
- [ ] Следить за отзывами: отвечать на вопросы о правах и LanguageTool.
