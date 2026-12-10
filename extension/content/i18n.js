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
      "action.check": "Check Entry",
      "action.close": "Collapse",
      "action.dock": "Open in side panel",
      "action.open": "Open HoYoWiki check",
      "action.settings": "Settings",
      "empty.ready": "Ready to check",
      "empty.hint": "Click “Check Entry” or press Alt+Shift+G.",
      "status.check": "LanguageTool · Hunspell · glossary",
      "lang.auto": "Auto",
      "lang.ru": "Russian",
      "lang.en": "English",
      "action.checkDocs": "Check document",
      "checklist.dialogue": "Dialogue (check list)",
      "checklist.lore": "Lore (check list)",
      "res.original": "Original",
      "res.localization": "Localization",
      "res.sum": "Total",
      "toggle.translationShort": "localization",
      "toggle.translationHint": "This module is localized: its reward is the localization reward",
      "mode.first": "First fill",
      "mode.add": "Content addition",
      "mode.error": "Error correction",
      "mode.view": "Viewing",
      "mode.editNew": "New draft",
      "mode.editExisting": "Editing article",
      "mode.audit": "Audit",
      "mode.noArticle": "No article open",
      "warn.unrecognized": "Section not recognized and not scored",
      "warn.duplicateRows": "Duplicate reward rows",
      "warn.localizationAboveOriginal": "Localization is above the original — check the rows manually.",
      "why.changed": "changed",
      "empty.noArticle": "No article open. Open a HoYoWiki article.",
      "warn.above": "Are you sure you want to choose a reward above the expected one? The selected reward is more than 10% above the original.",
      "warn.siteAbove": "The site has {site} points selected, which is above the expected reward. Check whether the score is inflated.",
      "warn.tableColumns": "Table column widths were changed",
      "warn.tableColumnsTable": "table",
      "warn.tableColumnsHint": "The columns are not equal: check whether a column was moved.",
      "warn.quotes": "Typographic quotes are used in English text (’ “ ”). Use straight quotes: ' and \".",
      "grammar.disabled": "Grammar checking is available only for Russian and English.",
      "reward.menu": "Article category",
      "reward.noRule": "No 2.2 rule for this module. Add points manually if needed.",
      "reward.noData": "No data to calculate.",
      "reward.noModules": "Article modules were not found. Open a HoYoWiki article (entry/…) and press “Refresh”.",
      "reward.loading": "Loading 2.2 rules, the check list and article data…",
      "category.placeholder": "— choose a category —",
      "toggle.ascend": "content from another language",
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
      "section.unrecognized": "Unrecognised sections: choose what they are",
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
      "warn.loreHeuristic": "A large text block with images may be lore. Check its reward in the Lore sheet.",
      "staff.zero": "Content loaded from staff notice — 0 points.",
      "fixed.rate": "Fixed mode rate",
      "module.included": "module counted",
      "module.excluded": "module disabled",
      "editor.current": "Current edit",
      "editor.whole": "Whole article",
      "warn.notArticle": "This is not a HoYoWiki article page (entry/…). Open an article and refresh the calculation.",
      "warn.edit": "Edit mode: quantities are taken from the editor; check disputed sections manually.",
      "warn.noRates": "There are no 2.2 rates for this category.",
      "warn.noCategory": "The article category is not determined — choose it manually.",
      "error.loadData": "Failed to load data",
      "audit.loadingVersions": "Loading the old and new versions…",
      "audit.points": "points",
      "audit.noRows": "Could not retrieve the audit modules.",
      "audit.noChanges": "no changes",
      "audit.status.added": "added",
      "audit.status.first": "first edit",
      "audit.status.fixed": "correction",
      "audit.status.unpublished": "unpublished",
      "audit.module": "Module",
      "delta.none": "no changes",
      "audit.newMissing": "The new page version did not load or contains no modules.",
      "audit.oldMissing": "The published version is empty: all content is treated as a first fill.",
      "editor.collecting": "Collecting the baseline state…",
      "editor.empty": "Nothing added yet",
      "res.checklistMissing": "Check list not loaded",
      "editor.published": "published version",
      "checklist.loreWords": "Lore (by words)",
      "title.docs": "Google Docs Check"
    },
    "ru-ru": {
      "title.check": "HoYoWiki Проверка",
      "title.reward": "HoYoWiki Награда",
      "tab.check": "Проверка",
      "tab.reward": "Награда",
      "sub.check": "Грамматика · орфография · термины",
      "action.check": "Проверить статью",
      "action.close": "Свернуть",
      "action.dock": "Открыть в боковой панели",
      "action.open": "Открыть проверку HoYoWiki",
      "action.settings": "Настройки",
      "empty.ready": "Готово к проверке",
      "empty.hint": "Нажмите «Проверить статью» или Alt+Shift+G.",
      "status.check": "LanguageTool · Hunspell · глоссарий",
      "lang.auto": "Авто",
      "lang.ru": "Русский",
      "lang.en": "Английский",
      "action.checkDocs": "Проверить документ",
      "checklist.dialogue": "Диалоги (чек-лист)",
      "checklist.lore": "Лор (чек-лист)",
      "res.original": "Оригинал",
      "res.localization": "Локализация",
      "res.sum": "Сумма",
      "toggle.translationShort": "локализация",
      "toggle.translationHint": "Модуль локализован: награда считается локализационной",
      "mode.first": "Первичное заполнение",
      "mode.add": "Добавление контента",
      "mode.error": "Исправление ошибок",
      "mode.view": "Просмотр",
      "mode.editNew": "Новый черновик",
      "mode.editExisting": "Правка статьи",
      "mode.audit": "Аудит",
      "mode.noArticle": "Статья не открыта",
      "warn.unrecognized": "Раздел не распознан и не оценён",
      "warn.duplicateRows": "Дублирующиеся строки награды",
      "warn.localizationAboveOriginal": "Локализация больше оригинала — проверьте строки вручную.",
      "why.changed": "изменение",
      "empty.noArticle": "Статья не открыта. Откройте статью HoYoWiki.",
      "warn.above": "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную.",
      "warn.siteAbove": "На сайте выбрана награда {site}, это выше ожидаемой награды. Проверьте, не завышена ли оценка.",
      "warn.tableColumns": "Ширина колонок изменена",
      "warn.tableColumnsTable": "таблица",
      "warn.tableColumnsHint": "Колонки неодинаковые: проверьте, не сдвинута ли колонка.",
      "warn.quotes": "В английском тексте используются типографские кавычки (’ “ ”). Используйте прямые: ' и \".",
      "grammar.disabled": "Проверка грамматики доступна только для русского и английского языков.",
      "reward.menu": "Категория статьи",
      "reward.noRule": "Нет правила 2.2 для этого модуля. При необходимости добавьте баллы вручную.",
      "reward.noData": "Нет данных для расчёта.",
      "reward.noModules": "Модули статьи не найдены. Откройте статью HoYoWiki (entry/…) и нажмите «Обновить».",
      "reward.loading": "Загружаю правила 2.2, чек-лист и данные статьи…",
      "category.placeholder": "— выберите категорию —",
      "toggle.ascend": "контент с другого языка",
      "unit.section": "раздел",
      "unit.module": "модуль",
      "unit.image": "изображение",
      "unit.video": "видео",
      "unit.table": "таблица",
      "unit.row": "строка",
      "unit.gif": "gif",
      "unit.weapon": "оружие",
      "unit.set": "сет",
      "unit.team": "команда",
      "unit.character": "персонаж",
      "unit.relationship": "связь",
      "unit.mention": "упоминание",
      "unit.quest": "квест",
      "unit.achievement": "достижение",
      "unit.step": "шаг",
      "unit.adoption": "внедрение",
      "unit.introduction": "ознакомление",
      "unit.mediaInfo": "медиа-блок",
      "unit.link": "ссылка",
      "unit.skill": "навык",
      "unit.item": "предмет",
      "unit.objectives": "цели",
      "unit.each": "шт.",
      "unit.flat": "разово",
      "btn.refresh": "Обновить",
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
      "section.unrecognized": "Нераспознанные разделы: выберите, что это",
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
      "warn.loreHeuristic": "Большой блок текста с изображениями может быть лором. Проверьте награду в файле Lore.",
      "staff.zero": "Контент загружен из уведомления — 0 баллов.",
      "fixed.rate": "Фиксированная ставка режима",
      "module.included": "модуль учтён",
      "module.excluded": "модуль отключён",
      "editor.current": "Текущая правка",
      "editor.whole": "Вся статья",
      "warn.notArticle": "Это не страница статьи HoYoWiki (entry/…). Откройте статью и обновите расчёт.",
      "warn.edit": "Режим редактирования: количества берутся из редактора, проверьте спорные разделы вручную.",
      "warn.noRates": "Для этой категории в правилах 2.2 нет ставок.",
      "warn.noCategory": "Категория статьи не определена — выберите её вручную.",
      "error.loadData": "Не удалось загрузить данные",
      "audit.loadingVersions": "Загружаю старую и новую версии…",
      "audit.points": "баллов",
      "audit.noRows": "Не удалось получить модули аудита.",
      "audit.noChanges": "без изменений",
      "audit.status.added": "добавлено",
      "audit.status.first": "первичное",
      "audit.status.fixed": "исправление",
      "audit.status.unpublished": "неопубликованное",
      "audit.module": "Модуль",
      "delta.none": "без изменений",
      "audit.newMissing": "Новая версия страницы не загрузилась или не содержит модулей.",
      "audit.oldMissing": "Опубликованная версия не загрузилась; сравнение может быть неполным.",
      "editor.collecting": "Собираю базовое состояние статьи…",
      "editor.empty": "Пока ничего не добавлено",
      "res.checklistMissing": "Чек-лист не загружен",
      "editor.published": "опубликованная версия",
      "checklist.loreWords": "Лор (по словам)",
      "title.docs": "Google Docs Проверка"
    }
  };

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
