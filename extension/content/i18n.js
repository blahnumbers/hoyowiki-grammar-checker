/*
 * Localisation for the in-page panel.
 *
 * The interface is English or Russian, after the language of the current
 * wiki page: Russian on Russian pages, English on all others (translations
 * into other languages could not be checked).  The article language itself
 * is detected among all 15 wiki languages.  The grammar checker supports
 * Russian and English only and is off for the other languages.
 */
(() => {
  if (window.__HWGC_I18N__) return;

  const DICTS = {
    "en-us": {
      "title.check": "HoYoWiki Check",
      "title.reward": "HoYoWiki Reward",
      "tab.check": "Check",
      "tab.reward": "Reward",
      "sub.check": "Grammar · spelling · terms",
      "sub.reward": "Rules 2.2 · points",
      "action.check": "Check Entry",
      "action.report": "Report",
      "action.close": "Collapse",
      "action.dock": "Open in side panel",
      "action.open": "Open HoYoWiki check",
      "action.settings": "Settings",
      "empty.ready": "Ready to check",
      "empty.hint": "Click “Check Entry” or press Alt+Shift+G.",
      "status.check": "LanguageTool · Hunspell · glossary",
      "status.reward": "Rewards 2.2 · check list",
      "lang.auto": "Auto",
      "lang.ru": "Russian",
      "lang.en": "English",
      "action.checkDocs": "Check document",
      "checklist.dialogue": "Dialogue (check list)",
      "checklist.lore": "Lore (check list)",
      "res.original": "Original",
      "res.localization": "Localization",
      "res.sum": "Total",
      "toggle.translation": "this module is a localization",
      "toggle.translationShort": "localization",
      "toggle.translationHint": "This module is localized: its reward is the localization reward",
      "audit.published": "published",
      "audit.reviewed": "under review",
      "delta.items": "items",
      "delta.sections": "sections",
      "res.modules": "Modules",
      "res.exclusive": "Mutually exclusive options — not a sum",
      "res.note": "Original and localization are mutually exclusive options; do not add them together. If a separate localization rate is missing, it equals the original. Reward is rounded to 10; HoYoWiki caps are not applied.",
      "res.checklist": "Check list updated",
      "mode.first": "First fill",
      "mode.add": "Content addition",
      "mode.error": "Error correction",
      "mode.unpublished": "Unpublished content",
      "mode.view": "Viewing",
      "mode.editNew": "New draft",
      "mode.editExisting": "Editing article",
      "mode.audit": "Audit",
      "mode.rejected": "Rejected import",
      "mode.notification": "Notification import",
      "mode.noArticle": "No article open",
      "import.source": "source",
      "import.notification": "notification",
      "import.rejected": "rejected article",
      "warn.unrecognized": "Section not recognized and not scored",
      "warn.duplicateRows": "Duplicate reward rows",
      "warn.localizationAboveOriginal": "Localization is above the original — check the rows manually.",
      "why.changed": "changed",
      "empty.noArticle": "No article open. Open a HoYoWiki article.",
      "history.current": "Current score",
      "history.label": "Score history",
      "history.mode": "mode change",
      "warn.above": "Are you sure you want to choose a reward above the expected one? The selected reward is more than 10% above the original.",
      "warn.siteAbove": "The site has {site} points selected, which is above the expected reward. Check whether the score is inflated.",
      "warn.tableColumns": "Table column widths were changed",
      "warn.tableColumnsTable": "table",
      "warn.tableColumnsHint": "The columns are not equal: check whether a column was moved.",
    "warn.quotes": "Typographic quotes are used in English text (’ “ ”). Use straight quotes: ' and \".",
      "grammar.disabled": "Grammar checking is available only for Russian and English.",
      "reward.title": "Reward estimate",
      "reward.menu": "Article category",
      "reward.noRule": "No 2.2 rule for this module. Add points manually if needed.",
      "reward.manual": "Manual points",
      "reward.noData": "No data to calculate.",
      "reward.noModules": "Article modules were not found. Open a HoYoWiki article (entry/…) and press “Refresh”.",
      "reward.loading": "Loading 2.2 rules, the check list and article data…",
      "view.edit": "editing",
      "view.view": "reading",
      "rules.label": "rules",
      "category.placeholder": "— choose a category —",
      "counts.sections": "sections",
      "counts.images": "images",
      "counts.videos": "videos",
      "counts.tables": "tables",
      "counts.rows": "rows",
      "counts.mentions": "mentions",
      "counts.additional": "additional records",
      "counts.media": "media",
      "counts.links": "links",
      "counts.gifs": "gif",
      "counts.subsections": "subsections",
      "module.virtual": "module exists in the HoYoWiki database · not shown in the current view",
      "toggle.ascend": "content from another language",
      "toggle.staff": "from staff notice",
      "toggle.lore": "Lore paid by words (ID 237301566)",
      "bonus.title": "Extra articles (Article 3 and localization)",
      "hint.edit": "Fixed per-module rates",
      "hint.hybrid": "Hybrid calculation: check the quantities",
      "unit.section": "section",
      "unit.module": "module",
      "unit.image": "image",
      "unit.video": "video",
      "unit.table": "table",
      "unit.row": "row",
      "unit.gif": "gif",
      "unit.weapon": "weapon",
      "unit.set": "set",
      "unit.team": "team",
      "unit.character": "character",
      "unit.relationship": "relationship",
      "unit.mention": "mention",
      "unit.quest": "quest",
      "unit.achievement": "achievement",
      "unit.step": "step",
      "unit.adoption": "adoption",
      "unit.introduction": "introduction",
      "unit.mediaInfo": "media block",
      "unit.link": "link",
      "unit.skill": "skill",
      "unit.item": "item",
      "unit.objectives": "objectives",
      "unit.each": "pcs.",
      "unit.flat": "flat",
      "btn.refresh": "Refresh",
      "btn.copy": "Copy report",
      "btn.reset": "Reset",
      "btn.baseline": "Set baseline",
      "filter.all": "All",
      "filter.grammar": "Grammar",
      "filter.term": "Terms",
      "filter.spelling": "Spelling",
      "severity.error": "Errors",
      "severity.warning": "Warnings",
      "severity.info": "Suggestions",
      "label.grammar": "Grammar",
      "label.spelling": "Spelling",
      "label.term": "Terms",
      "label.replacement": "Replace:",
      "action.addToDictionary": "＋ Add to dictionary",
      "state.added": "Added",
      "state.inDictionary": "Already in dictionary",
      "status.issueOne": "issue",
      "status.issueFew": "issues",
      "status.issues": "issues",
      "status.chars": "chars",
      "action.suggestGlossary": "+ To shared glossary",
      "state.suggested": "Suggested",
      "status.parts": "parts",
      "btn.diagnostics": "Copy diagnostics",
      "hint.choose": "— category hint —",
      "hint.note": "Hint only, does not change points",
      "hint.selected": "Hint",
      "section.unrecognized": "Sections not recognised and not scored. Choose what each one is: the choice is saved in this browser only and applies to every article with this heading.",
      "section.choose": "— not recognised —",
      "section.merge": "Part of the section above",
      "section.none": "Not a paid section",
      "section.manual": "chosen by hand",
      "cap.overflow": "Site limit: {cap}. Move {overflow} to a free module.",
      "status.seconds": "s",
      "status.checking": "Checking…",
      "empty.none": "No issues found",
      "empty.ok": "Grammar, spelling and terms look good.",
      "issue.goto": "Go to the fragment",
      "docs.searching": "Searching the document for “{snippet}”.",
      "docs.find": "Find the fragment in the document: “{snippet}” (Ctrl+F).",
      "error.docsText": "Could not read the Google Docs text: {message} Click “✎” and paste the text manually.",
      "error.check": "Could not run the check: {message}",
      "error.truncated": "Text truncated to {max} characters — check the article in parts.",
      "error.spellModule": "The Hunspell module did not load.",
      "error.dictionary": "dictionary {dict}.{ext}: HTTP {status}",
      "term.casing": "Term styling: “{current}” → “{canonical}”.",
      "term.untranslated": "English term “{english}” is not translated. Official: “{canonical}”.",
      "term.casingEn": "Term spelling: “{current}” → “{canonical}”.",
      "term.slang": "Colloquial expression “{word}”. {message}",
      "spell.typo": "Possible typo: “{word}”.",
      "spell.typoSuggest": "Possible typo: “{word}” → {suggestions}.",
      "error.glossaryLoad": "Could not load the glossary ({status}).",
      "error.glossary": "Glossary: {message}",
      "error.noText": "Article text was not found on the page. Open a HoYoWiki article and try again.",
      "error.spelling": "Spelling: {message}",
      "error.docsId": "Could not detect the document ID. Open a Google Docs document (URL like docs.google.com/document/d/…/edit).",
      "error.docsHttp": "Google Docs returned HTTP {status}. Check access to the document or click “✎” and paste the text manually.",
      "error.docsNoText": "Google Docs did not return the document text. Sign in to Google or click “✎” and paste the text manually.",
      "error.docsEmpty": "The Google Docs document is empty or unavailable.",
      "error.clipboardEmpty": "The clipboard is empty. Copy the document text (Ctrl+A, Ctrl+C) and try again.",
      "error.clipboardDenied": "Could not read the clipboard. Allow access or paste the text manually.",
      "hint.pasteText": "Paste the document text.",
      "state.copied": "Copied",
      "hint.snippetCopied": "Fragment “{snippet}” copied. Press Ctrl+F in Google Docs and paste it.",
      "grammar.remark": "LanguageTool remark",
      "error.panelNotReady": "The panel is not ready yet. Reload the page and try again.",
      "error.unknown": "Something went wrong. Reload the page and try again.",
      "qty.calculated": "Quantity is calculated automatically",
      "warn.loreHeuristic": "A large text block with images may be lore. Check its reward in the Lore sheet.",
    },
    "ru-ru": {
      "title.check": "HoYoWiki Проверка",
      "title.reward": "HoYoWiki Награда",
      "tab.check": "Проверка",
      "tab.reward": "Награда",
      "sub.check": "Грамматика · орфография · термины",
      "sub.reward": "Правила 2.2 · баллы",
      "action.check": "Проверить статью",
      "action.report": "Отчёт",
      "action.close": "Свернуть",
      "action.dock": "Открыть в боковой панели",
      "action.open": "Открыть проверку HoYoWiki",
      "action.settings": "Настройки",
      "empty.ready": "Готово к проверке",
      "empty.hint": "Нажмите «Проверить статью» или Alt+Shift+G.",
      "status.check": "LanguageTool · Hunspell · глоссарий",
      "status.reward": "Rewards 2.2 · чек-лист",
      "lang.auto": "Авто",
      "lang.ru": "Русский",
      "lang.en": "Английский",
      "action.checkDocs": "Проверить документ",
      "checklist.dialogue": "Диалоги (чек-лист)",
      "checklist.lore": "Лор (чек-лист)",
      "warn.loreHeuristic": "Большой блок текста с изображениями может быть лором. Проверьте награду в файле Lore.",
      "res.original": "Оригинал",
      "res.localization": "Локализация",
      "res.sum": "Сумма",
      "toggle.translation": "этот модуль — локализация",
      "toggle.translationShort": "локализация",
      "toggle.translationHint": "Модуль локализован: награда считается локализационной",
      "audit.published": "опубликованная",
      "audit.reviewed": "проверяемая",
      "delta.items": "элементы",
      "delta.sections": "разделы",
      "res.modules": "Модулей",
      "res.exclusive": "Взаимоисключающие варианты — не сумма",
      "res.note": "Оригинал и локализация — взаимоисключающие варианты, их нельзя суммировать. Если отдельной ставки локализации нет, она равна оригинальной. Награда округляется до 10; потолки HoYoWiki не применяются.",
      "res.checklist": "чек-лист обновлён",
      "mode.first": "Первичное заполнение",
      "mode.add": "Добавление контента",
      "mode.error": "Исправление ошибок",
      "mode.unpublished": "Неопубликованный контент",
      "mode.view": "Просмотр",
      "mode.editNew": "Новый черновик",
      "mode.editExisting": "Правка статьи",
      "mode.audit": "Аудит",
      "mode.rejected": "Загрузка отклонённой",
      "mode.notification": "Загрузка из уведомления",
      "mode.noArticle": "Статья не открыта",
      "import.source": "источник",
      "import.notification": "уведомление",
      "import.rejected": "отклонённая статья",
      "warn.unrecognized": "Раздел не распознан и не оценён",
      "warn.duplicateRows": "Дублирующиеся строки награды",
      "warn.localizationAboveOriginal": "Локализация больше оригинала — проверьте строки вручную.",
      "why.changed": "изменение",
      "empty.noArticle": "Статья не открыта. Откройте статью HoYoWiki.",
      "history.current": "Текущая оценка",
      "history.label": "История оценок",
      "history.mode": "смена режима",
      "warn.above": "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную.",
      "warn.tableColumns": "Ширина колонок изменена",
      "warn.siteAbove": "На сайте выбрана награда {site}, это выше ожидаемой награды. Проверьте, не завышена ли оценка.",
      "warn.tableColumnsTable": "таблица",
      "module.virtual": "модуль есть в базе HoYoWiki · не найден в текущем представлении",
      "warn.tableColumnsHint": "Колонки неодинаковые: проверьте, не сдвинута ли колонка.",
    "warn.quotes": "В английском тексте используются типографские кавычки (’ “ ”). Используйте прямые: ' и \".",
      "grammar.disabled": "Проверка грамматики доступна только для русского и английского языков.",
      "reward.title": "Оценка награды",
      "reward.menu": "Категория статьи",
      "reward.noRule": "Нет правила 2.2 для этого модуля. При необходимости добавьте баллы вручную.",
      "reward.manual": "Ручные баллы",
      "reward.noData": "Нет данных для расчёта.",
      "reward.noModules": "Модули статьи не найдены. Откройте статью HoYoWiki (entry/…) и нажмите «Обновить».",
      "reward.loading": "Загружаю правила 2.2, чек-лист и данные статьи…",
      "btn.refresh": "Обновить",
      "btn.copy": "Скопировать отчёт",
      "btn.reset": "Сброс",
      "btn.baseline": "Зафиксировать базу",
      "filter.all": "Все",
      "filter.grammar": "Грамматика",
      "filter.term": "Термины",
      "filter.spelling": "Орфография",
      "severity.error": "Ошибки",
      "severity.warning": "Предупреждения",
      "severity.info": "Советы",
      "label.grammar": "Грамматика",
      "label.spelling": "Орфография",
      "label.term": "Термины",
      "label.replacement": "Замена:",
      "action.addToDictionary": "＋ В словарь",
      "state.added": "Добавлено",
      "state.inDictionary": "Уже в словаре",
      "status.issueOne": "проблема",
      "status.issueFew": "проблемы",
      "status.issues": "проблем",
      "status.chars": "симв.",
      "action.suggestGlossary": "+ В общий глоссарий",
      "state.suggested": "Предложено",
      "status.parts": "частей",
      "btn.diagnostics": "Скопировать диагностику",
      "hint.choose": "— категория для подсказки —",
      "hint.note": "Только подсказка, баллы не меняются",
      "hint.selected": "Подсказка",
      "section.unrecognized": "Разделы не распознаны и не оценены. Выберите, что это за раздел: выбор сохраняется только в этом браузере и применяется ко всем статьям с таким заголовком.",
      "section.choose": "— не распознан —",
      "section.merge": "Часть раздела выше",
      "section.none": "Не оплачивается",
      "section.manual": "выбрано вручную",
      "cap.overflow": "Лимит сайта: {cap}. Остаток {overflow} перенесите в свободный модуль.",
      "status.seconds": "с",
      "status.checking": "Проверяю…",
      "empty.none": "Проблем не найдено",
      "empty.ok": "Грамматика, орфография и термины в порядке.",
      "issue.goto": "Перейти к фрагменту",
      "docs.searching": "Ищу в документе: «{snippet}».",
      "docs.find": "Найдите в документе фрагмент: «{snippet}» (Ctrl+F).",
      "error.docsText": "Не удалось получить текст Google Docs: {message} Нажмите «✎» и вставьте текст вручную.",
      "error.check": "Не удалось выполнить проверку: {message}",
      "error.truncated": "Текст обрезан до {max} символов — проверьте статью по частям.",
      "error.spellModule": "Модуль Hunspell не загрузился.",
      "error.dictionary": "словарь {dict}.{ext}: HTTP {status}",
      "term.casing": "Оформление термина: «{current}» → «{canonical}».",
      "term.untranslated": "Английский термин «{english}» не переведён. Официально: «{canonical}».",
      "term.casingEn": "Написание термина: «{current}» → «{canonical}».",
      "term.slang": "Разговорное выражение «{word}». {message}",
      "spell.typo": "Возможно, опечатка: «{word}».",
      "spell.typoSuggest": "Возможно, опечатка: «{word}» → {suggestions}.",
      "error.glossaryLoad": "Не удалось загрузить глоссарий ({status}).",
      "error.glossary": "Глоссарий: {message}",
      "error.noText": "На странице не найден текст статьи. Откройте статью HoYoWiki и повторите проверку.",
      "error.spelling": "Орфография: {message}",
      "error.docsId": "Не удалось определить ID документа. Откройте именно документ Google Docs (адрес вида docs.google.com/document/d/…/edit).",
      "error.docsHttp": "Google Docs вернул HTTP {status}. Проверьте доступ к документу или нажмите «✎» и вставьте текст вручную.",
      "error.docsNoText": "Google Docs не отдал текст документа. Войдите в аккаунт Google или нажмите «✎» и вставьте текст вручную.",
      "error.docsEmpty": "Документ Google Docs пуст или недоступен.",
      "error.clipboardEmpty": "Буфер обмена пуст. Скопируйте текст документа (Ctrl+A, Ctrl+C) и попробуйте снова.",
      "error.clipboardDenied": "Не удалось прочитать буфер обмена. Разрешите доступ или вставьте текст вручную.",
      "hint.pasteText": "Вставьте текст документа.",
      "state.copied": "Скопировано",
      "hint.snippetCopied": "Фрагмент «{snippet}» скопирован. Нажмите Ctrl+F в Google Docs и вставьте его.",
      "grammar.remark": "Замечание LanguageTool",
      "error.panelNotReady": "Панель ещё не готова. Обновите страницу и попробуйте снова.",
      "error.unknown": "Что-то пошло не так. Обновите страницу и попробуйте снова.",
      "qty.calculated": "Количество рассчитано автоматически",
    },
  };

  // Reward-panel strings added after the first localisation pass.  Ordered
  // arrays keep the fifteen languages side by side and make missing values
  // obvious; an empty slot simply falls back to English.
  const REWARD_KEYS = [
    "reward.title", "reward.noRule", "reward.manual", "reward.noData",
    "reward.noModules", "reward.loading", "res.checklist", "view.edit",
    "view.view", "rules.label", "category.placeholder", "category.none",
    "counts.sections", "counts.images", "counts.videos", "counts.tables",
    "counts.rows", "counts.mentions", "counts.additional", "counts.media",
    "counts.links", "counts.gifs", "counts.subsections",
    "module.virtualDb", "module.virtualMissing", "toggle.ascend",
    "toggle.staff", "toggle.lore", "bonus.title", "hint.edit", "hint.hybrid",
    "staff.zero", "fixed.rate", "module.included", "module.excluded",
    "checklist.full", "checklist.noOriginal", "status.editor",
    "editor.current", "editor.whole",
    "unit.section", "unit.module", "unit.image", "unit.video", "unit.table",
    "unit.row", "unit.gif", "unit.weapon", "unit.set", "unit.team",
    "unit.character", "unit.relationship", "unit.mention", "unit.quest",
    "unit.achievement", "unit.step", "unit.adoption", "unit.introduction",
    "unit.mediaInfo", "unit.link", "unit.skill", "unit.item", "unit.objectives",
    "unit.each", "unit.flat"
  ];

  const REWARD_EXTRA = {
    "en-us": [
      "Reward estimate",
      "No 2.2 rule for this module. Add points manually if needed.",
      "Manual points",
      "No data to calculate.",
      "Article modules were not found. Open a HoYoWiki article (entry/…) and press “Refresh”.",
      "Loading 2.2 rules, the check list and article data…",
      "Check list updated",
      "editing",
      "reading",
      "rules",
      "— choose a category —",
      "category not determined",
      "sections",
      "images",
      "videos",
      "tables",
      "rows",
      "mentions",
      "additional records",
      "media",
      "links",
      "gif",
      "subsections",
      "module exists in the HoYoWiki database",
      "not shown in the current view",
      "content from another language",
      "from staff notice",
      "Lore by words (ID 237301566)",
      "Extra articles (Article 3 and localization)",
      "Fixed per-module rates",
      "Hybrid calculation: check the quantities",
      "Content loaded from staff notice — 0 points.",
      "Fixed mode rate",
      "module counted",
      "module disabled",
      "Full article reward from the check list",
      "Original is not calculated for these articles",
      "Editor · whole article",
      "Current edit",
      "Whole article",
      "section",
      "module",
      "image",
      "video",
      "table",
      "row",
      "gif",
      "weapon",
      "set",
      "team",
      "character",
      "relationship",
      "mention",
      "quest",
      "achievement",
      "step",
      "adoption",
      "introduction",
      "media block",
      "link",
      "skill",
      "item",
      "objectives",
      "pcs.",
      "flat"
    ],
    "ru-ru": [
      "Оценка награды",
      "Нет правила 2.2 для этого модуля. При необходимости добавьте баллы вручную.",
      "Ручные баллы",
      "Нет данных для расчёта.",
      "Модули статьи не найдены. Откройте статью HoYoWiki (entry/…) и нажмите «Обновить».",
      "Загружаю правила 2.2, чек-лист и данные статьи…",
      "чек-лист обновлён",
      "редактирование",
      "просмотр",
      "правила",
      "— выберите категорию —",
      "категория не определена",
      "секций",
      "изображений",
      "видео",
      "таблиц",
      "строк",
      "упоминаний",
      "доп. записей",
      "медиа",
      "ссылок",
      "gif",
      "внутренних разделов",
      "модуль есть в базе HoYoWiki",
      "не найден в текущем представлении",
      "контент с другого языка",
      "из уведомления",
      "Лор по словам (ID 237301566)",
      "Бонусные статьи (Article 3 и локализация)",
      "Фиксированные ставки по модулям",
      "Гибридный расчёт: проверьте количества",
      "Контент загружен из уведомления — 0 баллов.",
      "Фиксированная ставка режима",
      "модуль учтён",
      "модуль отключён",
      "Полная награда статьи из чек-листа",
      "Оригинал для этих статей не рассчитывается",
      "Редактор · вся статья",
      "Текущая правка",
      "Вся статья",
      "раздел",
      "модуль",
      "изображение",
      "видео",
      "таблица",
      "строка",
      "gif",
      "оружие",
      "сет",
      "команда",
      "персонаж",
      "связь",
      "упоминание",
      "квест",
      "достижение",
      "шаг",
      "внедрение",
      "ознакомление",
      "медиа-блок",
      "ссылка",
      "навык",
      "предмет",
      "цели",
      "шт.",
      "разово"
    ],
  };

  for (const [code, values] of Object.entries(REWARD_EXTRA)) {
    const target = DICTS[code];
    if (!target) continue;
    REWARD_KEYS.forEach((key, index) => {
      const value = values[index];
      if (typeof value === "string" && value) target[key] = value;
    });
  }

  // Banners and warnings that are shown in every article view.
  const WARN_KEYS = [
    "warn.notArticle", "warn.fallback", "warn.edit", "warn.noRates",
    "warn.noCategory", "error.loadData"
  ];
  const WARN_EXTRA = {
    "en-us": [
      "This is not a HoYoWiki article page (entry/…). Open an article and refresh the calculation.",
      "The standard module structure was not found — a page-wide estimate is shown.",
      "Edit mode: quantities are taken from the editor; check disputed sections manually.",
      "There are no 2.2 rates for this category.",
      "The article category is not determined — choose it manually.",
      "Failed to load data"
    ],
    "ru-ru": [
      "Это не страница статьи HoYoWiki (entry/…). Откройте статью и обновите расчёт.",
      "Стандартная структура модулей не найдена — показана общая оценка по странице.",
      "Режим редактирования: количества берутся из редактора, проверьте спорные разделы вручную.",
      "Для этой категории в правилах 2.2 нет ставок.",
      "Категория статьи не определена — выберите её вручную.",
      "Не удалось загрузить данные"
    ],
  };

  for (const [code, values] of Object.entries(WARN_EXTRA)) {
    const target = DICTS[code];
    if (!target) continue;
    WARN_KEYS.forEach((key, index) => {
      const value = values[index];
      if (typeof value === "string" && value) target[key] = value;
    });
  }

  // Audit/moderation view.
  const AUDIT_KEYS = [
    "audit.compare", "audit.liveLimits", "audit.loadingVersions", "audit.old",
    "audit.new", "audit.points", "audit.changedModules", "audit.totalModules",
    "audit.noRows", "audit.note", "audit.addedSamples", "audit.pointsTitle",
    "audit.noChanges", "audit.status.added", "audit.status.first",
    "audit.status.fixed", "audit.status.unpublished", "audit.type.non",
    "audit.module", "delta.images", "delta.entries", "delta.tables",
    "delta.rows", "delta.text", "delta.none", "audit.newMissing",
    "audit.oldMissing"
  ];
  const AUDIT_EXTRA = {
    "en-us": [
      "Version comparison", "Live limits",
      "Loading the old and new versions…", "old", "new", "points",
      "Changed modules", "Total modules",
      "Could not retrieve the audit modules.",
      "The published and the reviewed versions are compared. Points are suggested only for added or changed content and are limited by the live HoYoWiki caps; the moderator approves the final total.",
      "What was added", "Points", "no changes", "added", "first edit",
      "correction", "unpublished", "without changes", "Module", "images",
      "records", "tables", "rows", "text", "no changes",
      "The new page version did not load or contains no modules.",
      "The published version is empty: all content is treated as a first fill."
    ],
    "ru-ru": [
      "Сравнение версий", "live-лимиты",
      "Загружаю старую и новую версии…", "стар.", "новая", "баллов",
      "Изменённых модулей", "Всего модулей",
      "Не удалось получить модули аудита.",
      "Сравниваются опубликованная и проверяемая версии. Баллы предлагаются только за добавленный или изменённый контент и ограничены живыми лимитами HoYoWiki; итог утверждает модератор.",
      "Что добавлено", "Баллы", "без изменений", "добавлено",
      "первичное", "исправление", "неопубликованное", "без изменений",
      "Модуль", "изобр.", "записи", "таблицы", "строки", "текст",
      "без изменений",
      "Новая версия страницы не загрузилась или не содержит модулей.",
      "Опубликованная версия не загрузилась; сравнение может быть неполным."
    ],
  };

  for (const [code, values] of Object.entries(AUDIT_EXTRA)) {
    const target = DICTS[code];
    if (!target) continue;
    AUDIT_KEYS.forEach((key, index) => {
      const value = values[index];
      if (typeof value === "string" && value) target[key] = value;
    });
  }

  // Editor mode ("current edit" vs "whole article").
  const EDITOR_KEYS = [
    "editor.status", "editor.points", "editor.modules", "editor.baseline",
    "editor.collecting", "editor.empty", "editor.emptyHint", "editor.note"
  ];
  const EDITOR_EXTRA = {
    "en-us": [
      "Editor · reward for the edit", "points for the edit",
      "Modules with additions", "Baseline", "Collecting the baseline state…",
      "Nothing added yet",
      "Reward for the current edit is 0 points. Start adding content; the full article estimate is available via “Whole article”.",
      "Only content added after the baseline is counted. “Baseline” re-captures the current state and resets the edit reward."
    ],
    "ru-ru": [
      "Редактор · награда за правку", "баллов за правку",
      "Модулей с добавлениями", "База", "Собираю базовое состояние статьи…",
      "Пока ничего не добавлено",
      "Награда за текущую правку — 0 баллов. Начните добавлять контент; полную оценку статьи можно посмотреть кнопкой «Вся статья».",
      "Считается только то, что появилось после фиксации базы. Кнопка «База» заново фиксирует текущее состояние и обнуляет награду за правку."
    ],
  };

  for (const [code, values] of Object.entries(EDITOR_EXTRA)) {
    const target = DICTS[code];
    if (!target) continue;
    EDITOR_KEYS.forEach((key, index) => {
      const value = values[index];
      if (typeof value === "string" && value) target[key] = value;
    });
  }
  // The editor pays the draft over the published article (owner,
  // 2026-12-07): the baseline is the published version until «База».
  const EDITOR_PUBLISHED = {
    "en-us": ["published version", "Only what differs from the published article is counted. “Baseline” makes the current state the comparison point; after that only later changes count."],
    "ru-ru": ["опубликованная версия", "Считается только то, что отличается от опубликованной статьи. Кнопка «База» делает текущее состояние точкой отсчёта: дальше считаются только последующие изменения."],
  };
  for (const [code, [published, note]] of Object.entries(EDITOR_PUBLISHED)) {
    const target = DICTS[code];
    if (!target) continue;
    target["editor.published"] = published;
    target["editor.note"] = note;
  }


  // Character counts used by the editor delta summary.
  const CHARS_EXTRA = {
    "en-us": ["chars"], "ru-ru": ["симв."]
  };
  for (const [code, values] of Object.entries(CHARS_EXTRA)) {
    if (DICTS[code] && values[0]) DICTS[code]["delta.chars"] = values[0];
  }

  const WORDS_EXTRA = {
    "en-us": ["words"], "ru-ru": ["слов"]
  };
  for (const [code, values] of Object.entries(WORDS_EXTRA)) {
    if (DICTS[code] && values[0]) DICTS[code]["delta.words"] = values[0];
  }

  const LORE_WORDS_LABEL = {
    "en-us": ["Lore (by words, ID 237301566)"],
    "ru-ru": ["Лор (по словам, ID 237301566)"],
  };
  for (const [code, values] of Object.entries(LORE_WORDS_LABEL)) {
    if (DICTS[code] && values[0]) DICTS[code]["checklist.loreWords"] = values[0];
  }

  // The live check list could not be downloaded (and there is no stored copy).
  const CHECKLIST_MISSING = {
    "en-us": "Check list not loaded",
    "ru-ru": "Чек-лист не загружен",
  };
  for (const [code, value] of Object.entries(CHECKLIST_MISSING)) {
    if (DICTS[code]) DICTS[code]["res.checklistMissing"] = value;
  }

  const COPIED_EXTRA = {
    "en-us": ["Copied"], "ru-ru": ["Скопировано"]
  };
  for (const [code, values] of Object.entries(COPIED_EXTRA)) {
    if (DICTS[code] && values[0]) DICTS[code]["btn.copied"] = values[0];
  }

  // Google Docs has its own title because its language is not a HoYoWiki page.
  const DOCS_EXTRA = {
    "en-us": ["Google Docs Check", "Google Docs · grammar · terms"],
    "ru-ru": ["Google Docs Проверка", "Google Docs · грамматика · термины"],
  };
  for (const [code, values] of Object.entries(DOCS_EXTRA)) {
    const target = DICTS[code];
    if (!target) continue;
    if (values[0]) target["title.docs"] = values[0];
    if (values[1]) target["sub.docs"] = values[1];
  }

  // Two audit helpers: the check-list dialogue row and the unchanged filter.
  const AUDIT2_KEYS = ["checklist.dialogue", "audit.hideUnchanged"];
  const AUDIT2_EXTRA = {
    "en-us": ["Dialogue (check list)", "Hide unchanged"],
    "ru-ru": ["Диалоги (чек-лист)", "Скрыть без изменений"],
  };
  for (const [code, values] of Object.entries(AUDIT2_EXTRA)) {
    const target = DICTS[code];
    if (!target) continue;
    AUDIT2_KEYS.forEach((key, index) => {
      if (values[index]) target[key] = values[index];
    });
  }

  // The wiki's languages: the article language is detected among these.
  // The interface itself is English or Russian (DICTS); every other wiki
  // language gets the English interface.
  const SUPPORTED = [
    "en-us", "ru-ru", "zh-cn", "zh-tw", "de-de", "es-es", "fr-fr", "id-id",
    "ja-jp", "ko-kr", "pt-pt", "th-th", "vi-vn", "tr-tr", "it-it"
  ];

  function normalize(code) {
    let value = String(code || "").toLowerCase().replace(/_/g, "-");
    if (!value) return "";
    if (value === "zh-hans" || value.startsWith("zh-hans")) return "zh-cn";
    if (value === "zh-hant" || value.startsWith("zh-hant")) return "zh-tw";
    if (value.startsWith("zh")) {
      return /tw|hk|hant/.test(value) ? "zh-tw" : "zh-cn";
    }
    const exact = SUPPORTED.find((item) => item === value);
    if (exact) return exact;
    const primary = value.split("-")[0];
    const byPrimary = SUPPORTED.find((item) => item.split("-")[0] === primary);
    return byPrimary || "";
  }

  // The wiki stores the selected interface language in the mi18nLang cookie
  // (e.g. "en-us").  <html lang> is empty, so without the cookie an English
  // article would fall back to the browser language.
  function cookieLanguage() {
    if (typeof document === "undefined") return "";
    const match = String(document.cookie || "").match(
      /(?:^|;\s*)mi18nLang=([^;]+)/i
    );
    return match ? decodeURIComponent(match[1]) : "";
  }

  function switcherLanguage() {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") {
      return "";
    }
    for (const element of document.querySelectorAll(
      "[class*='lang'], [class*='locale'], [class*='language']"
    )) {
      const text = (element.innerText || element.textContent || "").trim();
      if (!text || text.length > 12) continue;
      if (/^[A-Za-z]{2,3}(?:[-_][A-Za-z]{2,4})?$/.test(text)) return text;
    }
    return "";
  }

  function detect() {
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get("lang") || params.get("audit_lang") || "";
    const fromCookie = cookieLanguage();
    const fromHtml = document.documentElement.lang || "";
    const fromSwitcher = switcherLanguage();
    const fromBrowser = navigator.language || "";
    return (
      normalize(fromUrl) ||
      normalize(fromCookie) ||
      normalize(fromHtml) ||
      normalize(fromSwitcher) ||
      normalize(fromBrowser) ||
      "en-us"
    );
  }

  const lang = detect();
  const dict = DICTS[/^ru-/.test(lang) ? "ru-ru" : "en-us"];
  const english = DICTS["en-us"];

  function t(key, fallback) {
    return dict[key] || english[key] || fallback || "";
  }

  window.__HWGC_I18N__ = {
    lang,
    t,
    locale: lang,
    grammar: /^en-|^ru-/.test(lang),
    supported: SUPPORTED,
    isRussian: /^ru-/.test(lang)
  };
})();
