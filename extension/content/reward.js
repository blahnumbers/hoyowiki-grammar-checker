/*
 * HoYoWiki reward calculator — content script.
 *
 * Adds a "Награда" view to the existing grammar-checker shadow panel.
 * It reads the normalised Rewards 2.2 rules and the observed per-module caps
 * collected from HoYoWiki, scans the current article, suggests quantities and
 * lets a writer or moderator adjust them before copying a report.
 *
 * The page DOM is only read; the calculator never changes the article.
 */

(() => {
  if (window.__hwgcRewardLoaded) return;
  window.__hwgcRewardLoaded = true;

  // The lore author who writes lore before it is added to the check list.
  // For this author the lore is paid by words, not by the check-list row.
  const SPECIAL_LORE_AUTHOR = "237301566";

  const MODES = {
    first: { label: t("mode.first", "Первичное заполнение"), short: t("mode.first", "Первичное"), useRules: true },
    add: { label: t("mode.add", "Добавление контента"), short: t("mode.add", "Добавление"), useRules: true },
    error: { label: t("mode.error", "Исправление ошибок"), short: t("mode.error", "Исправление"), useRules: false }
  };

  const AUDIT_TYPES = {
    FirstTimeEditing: t("audit.status.first", "Первичное"),
    AddNewContent: t("audit.status.added", "Добавление"),
    ErrorCorrection: t("audit.status.fixed", "Исправление"),
    UnpublishedContent: t("audit.status.unpublished", "Неопубликованное"),
    Non: t("audit.noChanges", "Без изменений")
  };

  // The audit page can be opened with audit_lang=ru-ru; module/menu names in
  // the API then come in Russian.  These aliases let the English rules match.
  const MENU_RU = {
    "Подношение": "Offering System",
    "Персонажи": "Character Archive",
    "Галерея персонажей": "Character Archive",
    "Архив NPC": "NPC Archive",
    "NPC": "NPC Archive",
    "Оружие": "Weapons",
    "Артефакты": "Artifacts",
    "Ресурсы Тейвата": "Teyvat's Resources",
    "Книги": "Books",
    "Нации": "Nations",
    "Организации": "Affiliations",
    "Определения": "Definitions",
    "Квесты": "Quests",
    "Архонтские квесты": "Archon Quests",
    "Задания Архонтов": "Archon Quests",
    "Мировые квесты": "World Quests",
    "Мировые задания": "World Quests",
    "Событийные квесты": "Event Quests",
    "Истории путешественников": "Travelers' Tales",
    "Истории путешествий": "Travelers' Tales",
    "Страна": "Nations",
    "Группа": "Affiliations",
    "Объяснение терминов": "Definitions",
    "Воздушный планер": "Wind Gliders",
    "Костюм": "Costumes",
    "Враги и монстры": "Enemies and Monsters",
    "Дикая природа": "Wildlife",
    "Карточки действий": "Action Cards",
    "Карты действия": "Action Cards",
    "Карточки персонажей": "Character Cards",
    "Карты персонажей": "Character Cards",
    "Набор карт": "Card Box",
    "Обучение": "Tutorial",
    "Обучающие материалы": "Tutorial",
    "Эхо": "Echo",
    "Экипировка": "Equipment",
    "Домен": "Domain",
    "Домены": "Domain",
    "Подземелье": "Domain",
    "Подземелья": "Domain",
    "Подземелье воли": "Domain",
    "Подземелья воли": "Domain",
    "Огнестрельное оружие": "Firearm",
    "Костюмы персонажей": "Character Outfits"
  };

  const MODULE_RU = {
    "Характеристики": "Attributes",
    "Атрибуты": "Attributes",
    "Галерея": "Gallery",
    "Возвышение": "Ascend",
    "Возвысить": "Ascend",
    "Таланты": "Talents",
    "Навык": "Skills",
    "Навыки": "Skills",
    "Созвездие": "Constellation",
    "Комплект": "Set",
    "Трофеи": "Loot",
    "Озвучка": "Voice-Over",
    "Озвучивание": "Voice-Over",
    "Коллекция видео": "Video Collection",
    "Видео": "Video Collection",
    "Медиа": "Media",
    "Описание": "Description",
    "Дополнительная информация": "Additional Information",
    "Дополнительно": "Additional Information",
    "Подробности": "Properties",
    "Детали": "Properties",
    "Свойства": "Properties",
    "Временная шкала": "Timeline",
    "Магазин": "Shop",
    "Упоминания": "Mentions",
    "Связи": "Relationships",
    "Отношения": "Relationships",
    "Награды": "Rewards",
    "Подарки": "Rewards",
    "Скины": "Skin",
    "Источник": "Source",
    "Связанные карты": "Related Cards",
    "Карта таланта": "Related Cards",
    "Получение": "Source",
    "Дружеская дуэль": "Character Invitation Challenge",
    "Серьёзная схватка": "Properties-Guest Challenge",
    "Области": "Areas",
    "Событие": "Event",
    "События": "Event",
    "Лор": "Lore",
    "Бонусы": "Bonus",
    "Связанные задания": "Related Quests",
    "Связанные квесты": "Related Quests",
    "Связанные предметы": "Related Items",
    "Связанные NPC": "Related NPCs",
    "Связанные регионы": "Related Regions",
    "Связанные организации": "Related Affiliations",
    "Достижения": "Achievements",
    "Рекомендации по оружию": "Weapon Recommendations",
    "Рекомендации по артефактам": "Artifact Recommendations",
    "Рекомендации по отрядам": "Team Recommendations",
    "Рекомендации по персонажам": "Team Recommendations",
    "Обзор талантов": "Talent Overview",
    "Рекомендации по оружию, артефактам и отрядам": "Weapon and Artifact Recommendations",
    "Цели задания": "Quest objectives",
    "Прохождение": "Walkthrough",
    "Награды за задания": "Rewards (for quest chapters)",
    "Диалог": "Dialogue",
    "Диалоги": "Dialogue",
    "Текст": "Text",
    "Приготовление": "Cooking/Alchemy/Forging",
    "Обзор": "Overview",
    "Сборка оружия": "Firearm Customization",
    "Хроники места встречи": "Chronicles",
    "Задания мира": "World Quests",
    "Подношение": "Offering",
    "Запись в путевом дневнике": "Diary",
    "История": "Lore",
    "Испытание": "Trials",
    "Испытания": "Trials",
    "Рекомендуемые элементы": "Recommended Elements",
    "Рекомендуемый элемент": "Recommended Elements",
    "Список монстров": "Monster List",
    "Местоположение": "Location",
    "Локация": "Location",
    "Особенности испытания": "Trial Features",
    "Аномалия артерий земли": "Ley Line Disorder",
    "Описание испытания": "Trial Description",
    "Пробные персонажи": "Trial Characters",
    "Пробный персонаж": "Trial Characters",
    "Обучение": "Tutorial",
    "Обучения": "Tutorial",
    "Обучающие материалы": "Tutorial"
  };

  const UNIT_LABELS = {
    section: "раздел",
    module: "модуль",
    image: "изображение",
    video: "видео",
    table: "таблица",
    tableRow: "строка таблицы",
    row: "строка",
    gif: "gif",
    weapon: "оружие",
    set: "сет",
    team: "команда",
    character: "персонаж",
    relationship: "связь",
    mention: "упоминание",
    quest: "квест",
    achievement: "достижение",
    step: "шаг",
    adoption: "внедрение",
    introduction: "ознакомление",
    mediaInfo: "медиа-блок",
    link: "ссылка",
    skill: "навык",
    item: "предмет",
    objectives: "цели",
    each: "шт.",
    flat: "разово"
  };

  // A rule section is often worded differently from the module title on the
  // page.  Only genuine synonyms are listed here; other matches use tokens.
  const SECTION_ALIASES = [
    ["dynamic skin", ["properties-dynamic skin", "dynamic skin"]],
    ["guest challenge", ["properties-guest challenge", "guest challenge"]],
    ["attributes", [
      "icon & description",
      "icons & description",
      "icon and description",
      "icons and description",
      "top & attributes",
      "top and attributes"
    ]],
    ["properties", ["properties", "propereties"]],
    ["ascend", ["ascension"]],
    ["description", ["story", "character stories", "story (pushed)", "character stories (pushed)"]],
    ["text", ["body"]],
    ["dialogue", ["dialogues", "dialogues (including additional)"]],
    ["relationship", ["relationships"]],
    ["related items", ["related quests", "related items/related quests"]],
    ["video collection", ["videos"]],
    ["voice-over", ["voice over"]],
    ["tutorials", ["tutorial"]],
    ["additional information", ["additional info"]],
    ["challenge information", ["properties", "подробности"]]
  ];

  const state = {
    mounted: false,
    shadow: null,
    host: null,
    active: false,
    data: null,
    analysis: null,
    entryData: null,
    entryDataKey: "",
    entryEnglish: null,
    entryEnglishKey: "",
    checklist: null,
    checklistEntry: null,
    audit: null,
    auditData: null,
    auditRows: [],
    auditTypes: Object.create(null),
    auditScores: Object.create(null),
    auditOpen: Object.create(null),
    rewardRevision: 0,
    editorBaseline: null,
    editorSettled: false,
    editorSettlePromise: null,
    editorEdits: Object.create(null),
    editorConfirmed: Object.create(null),
    confirmedRewards: Object.create(null),
    notificationModules: Object.create(null),
    notificationBaseline: null,
    draftMode: false,
    draftPreImport: false,
    editorView: "delta",
    mode: "first",
    loc: false,
    menuOverride: "",
    qty: Object.create(null),
    variant: Object.create(null),
    tier: Object.create(null),
    include: Object.create(null),
    manual: Object.create(null),
    ascendReuse: Object.create(null),
    staffZero: Object.create(null),
    translation: Object.create(null),
    specialLore: null,
    specialLoreAuto: null,
    currentUid: "",
    articleAuthor: "",
    observer: null,
    tableObserver: null,
    siteObserver: null,
    siteExpected: 0,
    lastEditReward: 0,
    siteSignature: "",
    siteWarningText: "",
    siteCheckTimer: null,
    refreshTimer: null,
    lastPageKey: "",
    lastEntryId: ""
  };

  // ------------------------------------------------------------------ //
  // Helpers
  // ------------------------------------------------------------------ //

  function t(key, fallback) {
    const i18n = window.__HWGC_I18N__;
    const value = i18n && typeof i18n.t === "function" ? i18n.t(key) : "";
    return value || fallback || key;
  }

  function unitLabel(unit) {
    return t(`unit.${unit}`, UNIT_LABELS[unit] || unit);
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, "&#96;");
  }

  function fmt(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return "0";
    if (Math.abs(number - Math.round(number)) < 0.001) {
      return Math.round(number).toLocaleString("ru-RU");
    }
    return number.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
  }

  function fmtRange(min, max) {
    const low = Number(min) || 0;
    const high = Number(max) || 0;
    if (Math.abs(low - high) < 0.001) return fmt(low);
    return `${fmt(low)}–${fmt(high)}`;
  }

  function normalise(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/&/g, " and ")
      .replace(/[^a-zа-я0-9+/ ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function plainText(value) {
    return String(value == null ? "" : value)
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokens(value) {
    const stop = new Set([
      "the", "a", "an", "of", "and", "or", "for", "to", "in", "on",
      "with", "per", "each", "all", "other", "additional", "section",
      "sections", "module", "modules", "info", "information"
    ]);
    return new Set(normalise(value).split(" ").filter((word) => word && !stop.has(word)));
  }

  function canonicalSection(value) {
    const text = normalise(value);
    for (const [key, aliases] of SECTION_ALIASES) {
      for (const alias of aliases) {
        if (text === alias) return key;
      }
    }
    for (const [key, aliases] of SECTION_ALIASES) {
      for (const alias of aliases) {
        if (text.startsWith(alias)) return key;
      }
    }
    return text;
  }

  function textMatchesSection(text, sections) {
    const value = normalise(text);
    if (!value) return false;
    const valueTokens = tokens(text);
    const valueCanon = canonicalSection(text);
    for (const section of sections || []) {
      const target = normalise(section);
      if (!target) continue;
      if (value === target) return true;
      const targetTokens = tokens(section);
      const targetWords = [...targetTokens];
      // A rule such as "Weapon Recommendations" applies to the page module
      // "Weapon and Artifact Recommendations": all rule words are present.
      if (targetWords.length && targetWords.every((token) => valueTokens.has(token))) {
        // A single generic word ("Media", "Gallery") must not match a longer
        // unrelated heading such as "Social Media Art".
        if (targetWords.length > 1 || valueTokens.size <= 1) return true;
      }
      // Only compare longer phrases by containment; otherwise "Description"
      // would match "Icon & Description" and "Quest Description".
      if (
        targetTokens.size >= 2 &&
        valueTokens.size >= 2 &&
        (value.includes(target) || target.includes(value))
      ) {
        return true;
      }
      if (
        valueTokens.size === 1 &&
        target.startsWith(value) &&
        value.length >= 6
      ) {
        return true;
      }
      if (valueCanon && canonicalSection(section) === valueCanon) return true;
    }
    return false;
  }

  function debounce(fn, delay) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  // Content-script callbacks must never throw: an uncaught exception is shown
  // in chrome://extensions as an extension error.
  function guard(label, fn) {
    return (...args) => {
      try {
        const result = fn(...args);
        if (result && typeof result.catch === "function") {
          result.catch((error) => console.debug("HWGC " + label, error));
        }
        return result;
      } catch (error) {
        console.debug("HWGC " + label, error);
        return undefined;
      }
    };
  }

  function translateMenu(value) {
    return MENU_RU[String(value || "").trim()] || value;
  }

  function translateModule(value) {
    const text = String(value || "").trim();
    if (MODULE_RU[text]) return MODULE_RU[text];
    // Sub-headings are often "Связи: Варка" / "Получение: ..."; match by prefix.
    for (const [ru, en] of Object.entries(MODULE_RU)) {
      if (ru.length >= 4 && text.startsWith(ru)) return en;
    }
    return text;
  }

  function clampQuantity(value) {
    const number = Math.floor(Number(value));
    if (!Number.isFinite(number) || number < 0) return 0;
    return Math.min(number, 100000);
  }

  // ------------------------------------------------------------------ //
  // Data
  // ------------------------------------------------------------------ //

  async function ensureData() {
    if (state.data) return state.data;
    const [rulesResponse, capsResponse] = await Promise.all([
      fetch(chrome.runtime.getURL("data/rewards_rules_normalized.json")),
      fetch(chrome.runtime.getURL("data/reward_caps.json"))
    ]);
    if (!rulesResponse.ok) throw new Error(`правила: HTTP ${rulesResponse.status}`);
    if (!capsResponse.ok) throw new Error(`потолки: HTTP ${capsResponse.status}`);
    const rules = await rulesResponse.json();
    const caps = await capsResponse.json();

    // The check list is refreshed in the background from Google Sheets.  Use
    // the stored copy when present and fall back to the bundled snapshot.
    let checklist = null;
    let checklistMeta = null;
    try {
      const stored = await chrome.storage.local.get([
        "translationChecklist",
        "translationChecklistMeta"
      ]);
      if (
        stored.translationChecklist &&
        stored.translationChecklist.by_entry &&
        Object.keys(stored.translationChecklist.by_entry).length
      ) {
        checklist = stored.translationChecklist;
        checklistMeta = stored.translationChecklistMeta || null;
      }
    } catch (_) {
      /* storage can be unavailable on some pages */
    }
    if (!checklist) {
      const checklistResponse = await fetch(
        chrome.runtime.getURL("data/translation_checklist.json")
      ).catch(() => null);
      checklist =
        checklistResponse && checklistResponse.ok
          ? await checklistResponse.json()
          : { by_entry: {} };
    }

    state.data = {
      version: rules.version,
      menus: rules.menus || {},
      rules: rules.rules || [],
      // Domain rules participate in the same lookup as basic/featured rules,
      // so view, audit and writer mode use one rule table.
      content: (rules.rules || []).filter(
        (rule) =>
          rule.table === "basic" ||
          rule.table === "featured" ||
          rule.table === "domain"
      ),
      caps,
      checklist: checklist.by_entry || {},
      checklistMeta
    };
    return state.data;
  }

  function checklistFor(entryId) {
    if (!entryId || !state.data || !state.data.checklist) return null;
    return state.data.checklist[String(entryId)] || null;
  }

  function checklistTotal(rows, field) {
    if (!rows || !rows.length) return 0;
    return rows.reduce((sum, row) => {
      const value = field ? row[field] : row.reward;
      return sum + (Number(value) || 0);
    }, 0);
  }

  // Language-independent dialogue detection: the 2.2 rule sheets are always
  // in English, so a module that matched the "Dialogue" rule is a dialogue
  // module regardless of the page language.
  function isDialogueComputed(item) {
    const title = String((item.module && (item.module.titleEn || item.module.title)) || "");
    if (/dialog|диалог/i.test(title)) return true;
    return (item.rows || []).some((row) =>
      ((row.rule && row.rule.sections) || []).some((section) =>
        /dialogue/i.test(String(section))
      )
    );
  }

  // Sections that are paid as lore from the "Lore" sheet of the check list.
  // The category check uses the English menu name, so it works on any UI
  // language.
  function loreSectionKind(title, menu) {
    const value = String(title || "").trim().toLowerCase();
    const menuValue = String(menu || "").trim().toLowerCase();
    if (!value) return "";
    if (/^lore$/.test(value) || /\blore\b/.test(value)) return "lore";
    if (
      /^events?$/.test(value) &&
      /definitions?|explanations?|terms?/.test(menuValue)
    ) {
      return "event";
    }
    if (
      /^archon quests?$/.test(value) &&
      /definitions?|nations?|countr/.test(menuValue)
    ) {
      return "archon";
    }
    // "Области" is "Areas" or "Locations" in the English wiki.
    if (/^(sub)?(areas?|locations?)$/.test(value) && /definitions?/.test(menuValue)) {
      return "areas";
    }
    if (/^buildings?$/.test(value) && /groups?/.test(menuValue)) {
      return "building";
    }
    return "";
  }

  function moduleLoreKind(item, menu) {
    const module = item.module || {};
    const titles = [
      module.titleEn || module.title || "",
      ...(module.headings || []),
      ...(module.subsections || []).map(
        (subsection) => subsection.titleEn || subsection.title || ""
      )
    ];
    for (const title of titles) {
      const kind = loreSectionKind(title, menu);
      if (kind) return kind;
    }
    return "";
  }

  function loreRowValue(rows, kind) {
    if (!rows || !rows.length) return 0;
    const matches = (pattern) =>
      rows.filter(
        (row) =>
          pattern.test(String(row.name || "")) || pattern.test(String(row.notes || ""))
      );
    let chosen = [];
    if (kind === "areas") chosen = matches(/subarea|area|област/i);
    else if (kind === "lore") chosen = matches(/\(lore\)|lore|лор/i);
    else if (kind === "archon") chosen = matches(/archon quest|задани/i);
    else if (kind === "event") chosen = matches(/event|событ/i);
    else if (kind === "building") chosen = matches(/building|здан/i);
    if (!chosen.length) {
      const generic = rows.filter((row) => !/[()]/.test(String(row.name || "")));
      chosen = generic.length ? generic : rows;
    }
    return chosen.reduce((sum, row) => sum + (Number(row.reward) || 0), 0);
  }

  function checklistScope(rows) {
    if (!rows || !rows.length) return null;
    const first = rows[0];
    return {
      kind: first.kind,
      sheet: first.sheet,
      scope: first.scope,
      rows
    };
  }

  // The reward always ends in 0; the team rounds to the nearest ten.
  function roundReward(value) {
    const number = Number(value) || 0;
    return Math.round(number / 10) * 10;
  }

  // ------------------------------------------------------------------ //
  // Page analysis
  // ------------------------------------------------------------------ //

  function entryIdFromUrl() {
    const match = location.pathname.match(/\/(?:entry|editor)\/(\d+)/);
    return match ? match[1] : "";
  }

  function auditIdFromUrl() {
    const match = location.pathname.match(/\/audit\/([0-9a-z]+)/i);
    return match ? match[1] : "";
  }

  // The editor is an SPA: switching its internal pages changes the URL but
  // not the article.  Key resets by article (entry/audit id), not by href, so
  // the reward and the baseline survive those transitions.
  function rewardPageKey() {
    const entry = entryIdFromUrl();
    if (entry) return `entry:${entry}`;
    const audit = auditIdFromUrl();
    if (audit) return `audit:${audit}`;
    return `url:${location.pathname}${location.search}${location.hash}`;
  }

  function detectAudit() {
    const auditId = auditIdFromUrl();
    if (!auditId) return null;
    const iframe = document.querySelector("#auditContentIframe") || document.querySelector("iframe[src*='/entry/']");
    const src = iframe ? iframe.getAttribute("src") || iframe.src || "" : "";
    const entryMatch = src.match(/\/entry\/(\d+)/);
    const params = new URLSearchParams(location.search);
    return {
      auditId,
      entryId: entryMatch ? entryMatch[1] : "",
      lang: params.get("audit_lang") || params.get("lang") || "en-us",
      iframe
    };
  }

  // ------------------------------------------------------------------ //
  // Wiki API: module data that is not visible in the DOM
  // "Дополнительно" opens in a popup, gallery/video items are lazy-loaded,
  // and the editor hides several modules.  The public entry API is the
  // reliable source for those counts.
  // ------------------------------------------------------------------ //

  function pageLang() {
    const params = new URLSearchParams(location.search);
    return params.get("lang") || params.get("audit_lang") || "ru-ru";
  }

  function rowIsCharacterLink(row) {
    const entries = [...row.querySelectorAll("custom-entry, .custom-entry-wrapper")];
    if (!entries.length) return false;
    const names = entries
      .map((entry) => (entry.getAttribute("name") || entry.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (!names.length) return false;
    let rest = (row.textContent || "").replace(/\s+/g, " ").trim();
    for (const name of names) rest = rest.split(name).join(" ");
    rest = rest.replace(/[«»"'.,:;!?()[\]{}\-–—\s]/g, "");
    return rest.length === 0;
  }

  function countMentionRowsInElement(root) {
    if (!root) return 0;
    let total = 0;
    for (const table of root.querySelectorAll("table")) {
      const rows = [...table.querySelectorAll("tr")];
      if (!rows.length) continue;
      if (rows.length === 1) {
        // A single row usually contains the character link and the quote
        // together; it is one mention.
        total += 1;
        continue;
      }
      const linkRows = rows.filter(rowIsCharacterLink).length;
      total += Math.max(0, rows.length - linkRows);
    }
    return total;
  }

  function countMentionRowsInDoc(doc) {
    return countMentionRowsInElement(doc);
  }

  // A media entry looks like: image or video, a date, a title/description and
  // a HoYoLab (or YouTube) link — the link may be plain text.  Such entries
  // often live inside another section, not in a standalone "Media" module.
  const MEDIA_DATE =
    /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{1,2}\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}\b/i;
  const MEDIA_LINK =
    /hoyolab\.com|youtube\.com|youtu\.be|bilibili|vimeo|twitch|\.mp4\b|https?:\/\//i;
  const MEDIA_VIDEO = /youtube\.com|youtu\.be|bilibili|vimeo|twitch|\.mp4\b/i;

  function mediaEntriesInElement(root) {
    if (!root) return { rich: 0, link: 0 };
    let rich = 0;
    let link = 0;
    const counted = [];
    const candidates = [
      ...root.querySelectorAll(
        "table, custom-post, figure, li, [class*='media'], [class*='video'], [class*='post']"
      )
    ];
    for (const node of candidates) {
      if (counted.some((item) => item.contains(node) || node.contains(item))) continue;
      const text = (node.innerText || node.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      const html = node.innerHTML || "";
      const hasImage = Boolean(node.querySelector("img, custom-image, picture"));
      const hasVideo =
        Boolean(node.querySelector("iframe, video")) || MEDIA_VIDEO.test(`${text} ${html}`);
      const hasLink = MEDIA_LINK.test(`${text} ${html}`) || /https?:\/\//.test(text);
      const hasDate = MEDIA_DATE.test(text);
      const hasText = text.length > 30;
      if ((hasImage || hasVideo) && hasDate && (hasLink || hasText)) {
        rich += 1;
        counted.push(node);
        continue;
      }
      if ((hasImage || hasVideo) && hasLink && hasText) {
        rich += 1;
        counted.push(node);
        continue;
      }
      if (hasLink && !hasImage && !hasVideo) {
        link += 1;
        counted.push(node);
      }
    }
    return { rich, link };
  }

  function mediaEntriesInDoc(doc) {
    return mediaEntriesInElement(doc);
  }

  function countCharacterLoreBlocks(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const text = (doc.body.textContent || "").replace(/\s+/g, " ").trim();
    const startMatch = text.match(/Взаимоотношения с персонажами|Relationships/i);
    if (!startMatch) return 0;
    const after = text.slice(startMatch.index + startMatch[0].length);
    // Case-sensitive: headings are capitalised, while the same words inside
    // quotes are lowercase ("событиях, произошедших...").
    const sectionPatterns = [
      /Задания Архонтов/,
      /Задания легенд/,
      /События/,
      /Истории путешествий/,
      /Archon Quests/,
      /Story Quests/,
      /Events/,
      /Travelers'? Tales/
    ];
    const ends = sectionPatterns
      .map((pattern) => {
        const match = after.match(pattern);
        return match ? match.index : -1;
      })
      .filter((index) => index >= 0);
    const end = ends.length ? Math.min(...ends) : after.length;
    const relationship = after.slice(0, end);
    const quotes = [
      ...relationship.matchAll(
        /[А-ЯЁA-Z][а-яёa-z]+(?:\s+[А-ЯЁA-Z][а-яёa-z]+)?\s+о(?:б)?\s+[А-ЯЁа-яёA-Za-z\s]+?(?:\([^)]*\))?:/g
      )
    ].length;
    const stories = [...relationship.matchAll(/История\s+[А-ЯЁ][а-яё]+(?:\s+\d+)?/g)].length;
    const descriptions = [...relationship.matchAll(/Описание персонажа\s+[А-ЯЁ][а-яё]+/g)].length;
    return quotes + stories + descriptions;
  }

  function recommendationCounts(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const counts = { weapons: 0, sets: 0, combos: 0, teams: 0, talentOverview: 0 };
    for (const heading of doc.querySelectorAll("h1,h2,h3")) {
      const title = (heading.textContent || "").trim().toLowerCase();
      const nodes = [];
      let node = heading.nextSibling;
      while (node) {
        if (node.nodeType === 1 && /^H[1-3]$/.test(node.tagName)) break;
        nodes.push(node);
        node = node.nextSibling;
      }
      const holder = doc.createElement("div");
      for (const part of nodes) holder.appendChild(part.cloneNode(true));
      const entries = [...holder.querySelectorAll("custom-entry")]
        .map((entry) => entry.getAttribute("name"))
        .filter(Boolean);
      const unique = new Set(entries).size;
      if (/обзор талантов|talent overview/.test(title)) counts.talentOverview = 1;
      if (/(3★|4★|5★|оружие|weapon)/.test(title) && unique) counts.weapons += unique;
      if (/(полные комплекты|full sets)/.test(title) && unique) counts.sets += unique;
      if (/(комбинация 2\/2|2\/2)/.test(title) && unique) counts.combos += unique;
      if (/примеры отрядов|team examples/.test(title)) {
        counts.teams += holder.querySelectorAll("table tr").length;
      }
    }
    return counts;
  }

  function countQuestDescriptions(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const headings = [...doc.querySelectorAll("h1,h2,h3,h4")]
      .map((heading) => (heading.textContent || "").trim())
      .filter(Boolean);
    const sectionRe =
      /^(Задания Архонтов|Задания легенд|События|Истории путешествий|Archon Quests|Story Quests|Events|Travelers'? Tales)$/i;
    let inSection = false;
    let count = 0;
    for (const title of headings) {
      if (sectionRe.test(title)) {
        inSection = true;
        continue;
      }
      if (/^(Взаимоотношения с персонажами|Relationships)$/i.test(title)) {
        inSection = false;
        continue;
      }
      if (inSection) count += 1;
    }
    return count;
  }

  // Module names and the menu from the English version of the same entry.
  // Rule sheets are English, so this makes the matching independent of the
  // language the article is displayed in.
  async function ensureEnglishReference(entryId, lang) {
    if (!entryId) return;
    if (/^en(?:-|$)/i.test(String(lang || ""))) return;
    if (state.entryEnglish && state.entryEnglishKey === entryId) return;
    try {
      const data = await fetchApi(
        `entry_page_v2?entry_page_id=${entryId}&lang=en-us`,
        "en-us"
      );
      const page = data && data.page;
      if (!page) return;
      const names = {};
      for (const module of page.modules || []) {
        names[String(module.id || "")] = module.name || "";
      }
      state.entryEnglish = { page, names, menu: page.menu_name || "" };
      state.entryEnglishKey = entryId;
    } catch (_) {
      /* the local language is still usable */
    }
  }

  async function loadEntryData(entryId) {
    if (!entryId) return null;
    const lang = pageLang();
    const key = `${entryId}|${lang}`;
    if (state.entryData && state.entryDataKey === key) return state.entryData;
    await ensureEnglishReference(entryId, lang);
    try {
      const data = await fetchApi(
        `entry_page_v2?entry_page_id=${entryId}&lang=${encodeURIComponent(lang)}`,
        lang
      );
      const page = (data && data.page) || null;
      if (!page) throw new Error("empty page");
      const modules = {};
      let additional = null;
      for (const module of page.modules || []) {
        const id = String(module.id || "");
        const entry = { id, name: module.name || "", components: [] };
        for (const component of module.components || []) {
          entry.components.push(component.component_id);
          if (component.component_id === "gallery_character") {
            const payload = parseComponentData(component);
            entry.galleryCount =
              (payload && Array.isArray(payload.list) ? payload.list.length : 0) +
              (payload && payload.pic ? 1 : 0);
          } else if (component.component_id === "video_collection") {
            const payload = parseComponentData(component);
            entry.videoCount = ((payload && payload.list) || []).reduce(
              (sum, group) => sum + ((group.videos || []).length),
              0
            );
          } else if (component.component_id === "talent") {
            const payload = parseComponentData(component);
            entry.skillsCount = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "story") {
            const payload = parseComponentData(component);
            entry.storyCount = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "voice") {
            const payload = parseComponentData(component);
            entry.voiceCount = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "textual_research") {
            const payload = parseComponentData(component);
            entry.additionalEntries = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "customize") {
            const payload = parseComponentData(component);
            if (payload && typeof payload.data === "string") {
              const doc = new DOMParser().parseFromString(payload.data, "text/html");
              const name = normalise(module.name || "");
              if (/mention|упоминан/.test(name)) {
                entry.mentionRows = countMentionRowsInDoc(doc);
              }
              // Media can be a whole module or a section inside another one.
              const media = mediaEntriesInDoc(doc);
              entry.mediaRich = (entry.mediaRich || 0) + media.rich;
              entry.mediaLink = (entry.mediaLink || 0) + media.link;
              if (/^(lore|лор)$/.test((module.name || "").trim().toLowerCase())) {
                entry.characterLore = {
                  relationships: countCharacterLoreBlocks(payload.data),
                  questDescriptions: countQuestDescriptions(payload.data)
                };
              }
              if (/рекомендац|recommend/.test(name)) {
                entry.recommendations = recommendationCounts(payload.data);
              }
            }
          }
        }
        modules[id] = entry;
        if (entry.additionalEntries != null) additional = entry;
      }
      state.entryData = { page, modules, additional };
      state.entryDataKey = key;
      return state.entryData;
    } catch (_) {
      state.entryData = null;
      state.entryDataKey = key;
      return null;
    }
  }

  function menuFromBreadcrumb() {
    // The editor exposes the category in the side menu, e.g.
    // "Книги/Краткая история…".  Prefer it over page breadcrumbs.
    const editorCategory = document.querySelector(
      ".et-menu-type-value, [class*='menu-type-value']"
    );
    if (editorCategory) {
      const value = (editorCategory.innerText || "").split("/")[0].trim();
      if (value) {
        const translated = translateMenu(value);
        if (translated) return translated;
      }
    }
    const crumb = document.querySelector("[class*='bread'], [class*='crumb']");
    if (!crumb) return "";
    const parts = (crumb.innerText || "")
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean)
      .filter((part) => !/^home$/i.test(part));
    return parts.length >= 2 ? translateMenu(parts[parts.length - 2]) : "";
  }

  function isEditorPage() {
    return /\/editor\/\d+/.test(location.pathname);
  }

  function isEditMode() {
    return (
      /\/editor\//.test(location.pathname) ||
      Boolean(
        document.querySelector(
          "[contenteditable='true'], [contenteditable='true'].ProseMirror, .ProseMirror[contenteditable='true']"
        )
      )
    );
  }

  function uniqueElements(elements) {
    const result = [];
    const seen = new Set();
    for (const element of elements) {
      if (!element || seen.has(element)) continue;
      if (result.some((parent) => parent.contains(element))) continue;
      for (let index = result.length - 1; index >= 0; index -= 1) {
        if (element.contains(result[index])) result.splice(index, 1);
      }
      seen.add(element);
      result.push(element);
    }
    return result;
  }

  function isDecorativeImage(image) {
    const className = `${image.className || ""} ${image.parentElement ? image.parentElement.className : ""}`;
    if (/gallery/i.test(className)) return false;
    if (/icon|avatar|emoji|sprite|logo|star|level|material|bg|deco|arrow|close|loading|badge|element|weapon-icon|item-icon/i.test(className)) {
      return true;
    }
    const rect = image.getBoundingClientRect();
    if (rect.width && rect.height && rect.width < 36 && rect.height < 36) return true;
    return false;
  }

  // Column labels that are safe to treat as a header even without <th>.
  const HEADER_LABELS = new Set([
    "монстр", "монстры", "враг", "враги", "уровень", "количество", "кол-во",
    "награда", "награды", "предмет", "предметы", "название", "имя", "тип",
    "описание", "стоимость", "цена", "задание", "цель", "достижение", "этап",
    "статус", "локация", "местоположение", "регион", "элемент", "элементы",
    "персонаж", "персонажи", "изображение", "ссылка", "дата", "время",
    "товар", "товары", "обновление", "обновления", "эффект", "эффекты",
    "monster", "monsters", "enemy", "enemies", "level", "amount", "quantity",
    "reward", "rewards", "item", "items", "name", "type", "description",
    "price", "cost", "quest", "objective", "achievement", "stage", "status",
    "location", "region", "element", "elements", "character", "characters",
    "image", "link", "date", "time", "product", "products", "goods", "update",
    "effect", "effects"
  ]);

  // The first row is a header only when it really looks like column names:
  // either it uses <th>, every cell is a known label, every cell is bold
  // (HoYoWiki writes headers as <td><p><strong>…), or it is plain text while
  // the data rows below contain links, images or entries.
  function rowLooksLikeHeader(row) {
    if (!row) return false;
    if (row.querySelector("th")) return true;
    const cells = [...row.children];
    if (!cells.length) return false;
    const values = cells.map((cell) =>
      (cell.textContent || "").replace(/\s+/g, " ").trim()
    );
    const nonEmpty = values.filter(Boolean);
    if (!nonEmpty.length) return false;
    if (
      nonEmpty.length <= 6 &&
      nonEmpty.every((value) => HEADER_LABELS.has(value.toLowerCase().replace(/:$/, "")))
    ) {
      return true;
    }

    const next = row.nextElementSibling;
    const nextCells = next ? [...next.children] : [];
    // HoYoWiki's real table format: the header is a bold <strong> in every
    // <td>, while the data rows below are not bold.  This does not depend on
    // the language or on the exact column names.
    const allBold = cells.every((cell) => Boolean(cell.querySelector("strong, b")));
    const nextBold =
      nextCells.length > 0 &&
      nextCells.every((cell) => Boolean(cell.querySelector("strong, b")));
    if (allBold && nextCells.length && !nextBold) return true;

    const nextValues = nextCells
      .map((cell) => (cell.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const nextIsLabels =
      nextValues.length > 0 &&
      nextValues.every((value) =>
        HEADER_LABELS.has(value.toLowerCase().replace(/:$/, ""))
      );
    if (
      nonEmpty.length <= 6 &&
      nonEmpty.every((value) =>
        HEADER_LABELS.has(value.toLowerCase().replace(/:$/, ""))
      ) &&
      nextValues.length &&
      !nextIsLabels
    ) {
      return true;
    }

    const structured = (element) =>
      Boolean(
        element &&
          [...element.children].some((cell) =>
            cell.querySelector("img, a, custom-entry, .custom-entry-wrapper")
          )
      );
    if (!next || !next.children.length) return false;
    // If the first row is plain and the following rows are structured, the
    // first row is a header.  Two plain rows are data.
    if (structured(row) || !structured(next)) return false;
    return nonEmpty.every(
      (value) => value.length <= 40 && !/\d{2,}/.test(value)
    );
  }

  function tableDataRows(root) {
    if (!root) return 0;
    let total = 0;
    for (const table of root.querySelectorAll("table")) {
      const rows = [...table.querySelectorAll("tr")];
      if (!rows.length) continue;
      total += Math.max(0, rows.length - (rowLooksLikeHeader(rows[0]) ? 1 : 0));
    }
    return total;
  }

  // ------------------------------------------------------------------ //
  // Table column widths
  // ------------------------------------------------------------------ //
  // HoYoWiki tables use table-layout: fixed.  With merged cells the widths
  // are naturally different, so those tables are ignored.  A table without
  // merges must have equal columns; an explicit <col style="width:…"> from a
  // column drag makes them unequal.
  function tableColumnWarnings(roots) {
    const warnings = [];
    let index = 0;
    for (const root of roots || []) {
      for (const table of root.querySelectorAll("table")) {
        index += 1;
        if (!table.isConnected) continue;
        if (table.getBoundingClientRect().width < 60) continue;
        // Ignore merged columns, but still check the rest of the table.  Use
        // the first row that has at least two plain cells.
        const rows = [...table.querySelectorAll("tr")];
        const sample = rows
          .map((row) =>
            [...row.children].filter(
              (cell) => cell.tagName === "TD" || cell.tagName === "TH"
            )
          )
          .find(
            (cells) =>
              cells.filter(
                (cell) => cell.colSpan === 1 && cell.rowSpan === 1
              ).length >= 2
          );
        if (!sample) continue;
        const plain = sample.filter(
          (cell) => cell.colSpan === 1 && cell.rowSpan === 1
        );
        const widths = plain
          .map((cell) => cell.getBoundingClientRect().width)
          .filter((width) => width > 0);
        if (widths.length < 2) continue;
        const min = Math.min(...widths);
        const max = Math.max(...widths);
        if (max - min > 1) {
          warnings.push({ index, columns: plain.length });
        }
      }
    }
    return warnings;
  }

  function currentTableColumnWarnings() {
    if (auditIdFromUrl()) return [];
    const roots = isEditorPage()
      ? [...document.querySelectorAll(".ed-module")]
      : [...document.querySelectorAll(".genshin-entry-child-page-module")];
    return tableColumnWarnings(roots);
  }

  const tableWarningTexts = new Set();

  function tableColumnsWarningText(items) {
    const text = items
      .map((item) =>
        `${t("warn.tableColumns", "Ширина колонок изменена")} — ${t(
          "warn.tableColumnsTable",
          "таблица"
        )} ${item.index}. ${t(
          "warn.tableColumnsHint",
          "Колонки неодинаковые: проверьте, не сдвинута ли колонка."
        )}`
      )
      .join(" ");
    if (text) tableWarningTexts.add(text);
    return text;
  }

  function warningLineHtml(warning) {
    // The audit prefixes the warning with the module name ("Прохождение: …"),
    // so an exact Set lookup is not enough.  Match the translated phrase too.
    const marker = t("warn.tableColumns", "Ширина колонок изменена");
    const quoteMarker = t(
      "warn.quotes",
      "Typographic quotes are used in English text (’ “ ”). Use straight quotes: ' and \"."
    );
    const danger =
      tableWarningTexts.has(warning) ||
      (marker && String(warning).includes(marker)) ||
      (quoteMarker && String(warning).includes(quoteMarker))
        ? " hwgc-rw-warning-danger"
        : "";
    return `<div class="hwgc-rw-warning${danger}">• ${escapeHtml(warning)}</div>`;
  }

  // English wiki text uses straight quotes; curly apostrophes and quotation
  // marks are a formatting mistake there (and normal typography in Russian).
  function looksEnglishArticle(text) {
    const sample = String(text || "");
    const cyrillic = (sample.match(/[А-Яа-яЁё]/g) || []).length;
    const latin = (sample.match(/[A-Za-z]/g) || []).length;
    if (cyrillic >= 15 && cyrillic >= latin * 0.22) return false;
    if (latin >= 40 && cyrillic < latin * 0.05) return true;
    const lang = pageLang();
    return /^en/i.test(lang) && !/^ru/i.test(lang);
  }

  function typographicQuoteWarning(text) {
    const sample = String(text || "");
    if (!/[\u2018\u2019\u201C\u201D]/.test(sample)) return "";
    if (!looksEnglishArticle(sample)) return "";
    return t(
      "warn.quotes",
      "Typographic quotes are used in English text (’ “ ”). Use straight quotes: ' and \"."
    );
  }

  // Audit works with the API HTML, where widths are stored in <colgroup>.
  function htmlTableSignatures(module) {
    const signatures = [];
    for (const component of (module && module.components) || []) {
      const payload = parseComponentData(component);
      if (!payload || typeof payload.data !== "string" || !payload.data) continue;
      const doc = new DOMParser().parseFromString(payload.data, "text/html");
      for (const table of doc.querySelectorAll("table")) {
        const cols = [...table.querySelectorAll("colgroup > col")];
        if (cols.length) {
          if (cols.some((col) => Number(col.getAttribute("span") || 1) > 1)) {
            signatures.push("span");
            continue;
          }
          signatures.push(
            cols
              .map((col) => {
                const match = String(col.getAttribute("style") || "").match(
                  /width\s*:\s*([\d.]+)px/i
                );
                return match ? String(Math.round(Number(match[1]))) : "";
              })
              .join("|")
          );
          continue;
        }
        // HoYoWiki stores column widths on the cells as colwidth="492".
        // A table with colspan/rowspan in its first row cannot be mapped to
        // plain columns, so it is ignored.
        const firstRow = table.querySelector("tr");
        if (!firstRow) {
          signatures.push("");
          continue;
        }
        const cells = [...firstRow.children].filter(
          (cell) => cell.tagName === "TD" || cell.tagName === "TH"
        );
        if (
          !cells.length ||
          cells.some((cell) => cell.colSpan > 1 || cell.rowSpan > 1)
        ) {
          signatures.push("span");
          continue;
        }
        signatures.push(
          cells
            .map((cell) => {
              const value = String(cell.getAttribute("colwidth") || "").trim();
              return /^\d+(\.\d+)?$/.test(value)
                ? String(Math.round(Number(value)))
                : "";
            })
            .join("|")
        );
      }
    }
    return signatures;
  }

  function unequalTableSignature(signature) {
    if (!signature || signature === "span") return false;
    const widths = signature
      .split("|")
      .map((value) => (value === "" ? null : Number(value)));
    const explicit = widths.filter((value) => value != null);
    if (!explicit.length) return false;
    const allExplicit = widths.every((value) => value != null);
    const min = Math.min(...explicit);
    const max = Math.max(...explicit);
    return !allExplicit || max - min > 0.5;
  }

  function htmlTableColumnWarnings(newModule, oldModule) {
    const next = htmlTableSignatures(newModule);
    const items = [];
    next.forEach((signature, index) => {
      if (!unequalTableSignature(signature)) return;
      items.push({
        index: index + 1,
        columns: signature.split("|").length
      });
    });
    return items;
  }

  function tableMaxColumns(root) {
    if (!root) return 0;
    let max = 0;
    for (const table of root.querySelectorAll("table")) {
      for (const row of table.querySelectorAll("tr")) {
        max = Math.max(max, row.children.length);
      }
    }
    return max;
  }

  function countTables(root) {
    if (!root) return 0;
    return tableElements(root).length;
  }

  // Some editor versions wrap a table in .tableWrapper, others render the
  // wrapper and the table as siblings or reuse the wrapper for a non-table
  // block.  Count every <table> once and add only wrappers that do not contain
  // a table, so the wrapper never doubles the plate count.
  function tableElements(root) {
    if (!root) return [];
    const tables = [...root.querySelectorAll("table")];
    const wrappers = [...root.querySelectorAll(".tableWrapper")].filter(
      (wrapper) => !wrapper.querySelector("table")
    );
    return uniqueElements([...tables, ...wrappers]);
  }

  function isNavigationalHref(href) {
    const value = String(href || "").trim();
    if (!value) return false;
    if (value === "#" || value.startsWith("#")) return false;
    if (/^javascript:/i.test(value)) return false;
    return true;
  }

  // A real entry renders an icon/article or a link; an empty editor
  // placeholder (.et-mce / .custom-entry-wrapper without content) is not a
  // plate.
  function tableHasEntry(table) {
    if (table.querySelector("custom-entry, [data-epid], [data-entry-id]")) {
      return true;
    }
    return [...table.querySelectorAll(".custom-entry-wrapper")].some(
      (wrapper) =>
        wrapper.matches("[data-epid], [data-entry-id]") ||
        Boolean(
          wrapper.querySelector("article, img, a[href], [data-epid], [data-entry-id]")
        )
    );
  }

  // A functional Overview row is a table row that actually links somewhere.
  // A row with only words (a section title or column labels) is a header and is
  // not paid, even when the table itself contains entries in another row.
  function rowHasLink(tr) {
    if (!tr) return false;
    const table = tr.closest("table");
    const belongs = (element) => !table || element.closest("table") === table;
    const entries = [
      ...tr.querySelectorAll(
        "custom-entry, [data-epid], [data-entry-id], .custom-entry-wrapper"
      )
    ].filter(belongs);
    if (entries.some((entry) => !entry.matches(".custom-entry-wrapper"))) {
      return true;
    }
    if (
      entries.some(
        (wrapper) =>
          wrapper.matches(".custom-entry-wrapper") &&
          (wrapper.matches("[data-epid], [data-entry-id]") ||
            Boolean(
              wrapper.querySelector(
                "article, img, a[href], [data-epid], [data-entry-id]"
              )
            ))
      )
    ) {
      return true;
    }
    const anchors = [...tr.querySelectorAll("a[href]")].filter(belongs);
    if (
      anchors.some((anchor) => isNavigationalHref(anchor.getAttribute("href")))
    ) {
      return true;
    }
    // The site renders the Location Map button as <custom-map url="..."> in
    // the API HTML and as .custom-map-wrapper in the page; both are links.
    if (
      [...tr.querySelectorAll("custom-map, .custom-map-wrapper")].some(belongs)
    ) {
      return true;
    }
    return /https?:\/\//.test(tr.textContent || "");
  }

  function linkedRowCount(root) {
    if (!root) return 0;
    let count = 0;
    for (const row of root.querySelectorAll("table tr")) {
      if (rowHasLink(row)) count += 1;
    }
    return count;
  }

  // A functional Overview plate is a table that actually links somewhere:
  // a wiki entry, a navigational link or a URL.  Heading-only tables and
  // editor toolbars are a formatting quirk and are not paid.
  function linkedTableCount(root) {
    if (!root) return 0;
    let count = 0;
    for (const table of tableElements(root)) {
      if (tableHasEntry(table)) {
        count += 1;
        continue;
      }
      const anchors = [...table.querySelectorAll("a[href]")].some((anchor) =>
        isNavigationalHref(anchor.getAttribute("href"))
      );
      if (anchors) {
        count += 1;
        continue;
      }
      if (/https?:\/\//.test(table.textContent || "")) count += 1;
    }
    return count;
  }

  function measureElement(root) {
    const wrappers = uniqueElements([
      ...root.querySelectorAll(".custom-image-wrapper, .custom-image, .et-image")
    ]);
    const rawImages = [...root.querySelectorAll("img")];
    const contentImages = rawImages.filter((image) => !isDecorativeImage(image));
    const galleryItems = uniqueElements([
      ...root.querySelectorAll(".d-img, .gallery-item, [class*='gallery'] img")
    ]);
    const images = wrappers.length ? wrappers.length : Math.max(contentImages.length, galleryItems.length);

    const videos = videoUnitCount(root);

    const tables = tableElements(root).length;
    const rows = [...root.querySelectorAll("table tbody tr")].length;
    const listItems = [...root.querySelectorAll("li")].length;
    const gifs = rawImages.filter((image) => /\.gif(\?|$)/i.test(image.src || "")).length;
    const links = uniqueElements([...root.querySelectorAll("a[href]")]).filter((link) => {
      const href = link.getAttribute("href") || "";
      return href && !href.startsWith("#") && !/^javascript:/i.test(href);
    }).length;

    const sectionHeads = [...root.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) => !heading.closest(".entry-common-module-title")
    );
    // "Section" as a reward unit means large sections (H1/H2); H3/H4 are
    // usually sub-items inside one section (Relationships, Related Items…).
    const mainSections = sectionHeads.filter((heading) => /^H[12]$/.test(heading.tagName));
    const textLength = (root.innerText || root.textContent || "").trim().length;
    const skills = uniqueElements([
      ...root.querySelectorAll("[class*='skill'], [class*='talent-skill']")
    ]).length;

    return {
      textLength,
      sections: mainSections.length || (textLength > 60 ? 1 : 0),
      headingCount: sectionHeads.length,
      headings: sectionHeads.map((heading) => (heading.innerText || heading.textContent || "").trim()).filter(Boolean),
      images,
      galleryItems: galleryItems.length,
      videos,
      tables,
      linkedTables: linkedTableCount(root),
      linkedRows: linkedRowCount(root),
      rows,
      dataRows: tableDataRows(root),
      maxColumns: tableMaxColumns(root),
      listItems,
      gifs,
      links,
      skills
    };
  }

  // Structural image/video counts.  They count slots, not unique URLs: the
  // editor and the gallery render lazy placeholders, so several new pictures
  // can share one placeholder URL and src-diffing would count them as one.
  function imageUnitCount(root) {
    if (!root) return 0;
    const wrappers = uniqueElements([
      ...root.querySelectorAll(".custom-image-wrapper, .custom-image, .et-image")
    ]);
    const gallerySlots = uniqueElements([
      ...root.querySelectorAll(
        ".gallery-item, .et-gallery-item, .d-img, [class*='gallery'] img, [class*='gallery'] .d-img"
      )
    ]);
    // The editor gallery is a tab strip: one tab per picture, but only the
    // active tab renders its image.  Count the tabs, not the visible preview.
    const editorGalleryTabs = uniqueElements([
      ...root.querySelectorAll(
        ".ed-module-gallery .ed-module-tab-item, .ed-module-gallery .ed-module-tab"
      )
    ]);
    const contentImages = [...root.querySelectorAll("img")].filter((image) => {
      if (/ProseMirror-separator/.test(String(image.className || ""))) return false;
      return !isDecorativeImage(image);
    });
    return Math.max(
      wrappers.length,
      gallerySlots.length,
      editorGalleryTabs.length,
      contentImages.length
    );
  }

  function videoUnitCount(root) {
    if (!root) return 0;
    // Videos can be iframes, cards, links or rows of the editor's Excel
    // preview.  Count unique video ids from the whole markup so a section with
    // several videos gives several units.
    const html = root.innerHTML || "";
    const ids = new Set();
    const patterns = [
      [
        "yt",
        /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/g
      ],
      ["bili", /bilibili\.com\/video\/(BV[A-Za-z0-9]+)/g],
      ["vimeo", /vimeo\.com\/(\d+)/g]
    ];
    for (const [name, pattern] of patterns) {
      let match;
      while ((match = pattern.exec(html))) ids.add(`${name}:${match[1]}`);
    }
    if (ids.size) return ids.size;
    return uniqueElements([
      ...root.querySelectorAll(
        "iframe[src*='youtube'], iframe[src*='youtu.be'], iframe[src*='bilibili'], iframe[src*='vimeo'], video, custom-video, [class*='video-section'], [class*='video-item'], [class*='video-card'], [class*='videoCollection'] [class*='item']"
      )
    ]).length;
  }

  function extractDomContent(root) {
    const content = emptyContent();
    if (!root) return content;
    const text = (root.textContent || root.innerText || "").replace(/\s+/g, " ").trim();
    const blocks = [...root.querySelectorAll("p, h1, h2, h3, h4, li, td, th, div")]
      .filter((element) => !element.querySelector("p, h1, h2, h3, h4, li, td, th, div"))
      .map((element) => (element.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const images = [...root.querySelectorAll("img")]
      .filter((image) => !isDecorativeImage(image))
      .map((image) => image.getAttribute("src"))
      .filter(Boolean);
    const entries = [...root.querySelectorAll("custom-entry, .custom-entry-wrapper")].map(
      (element) => ({
        name: (element.getAttribute("name") || element.innerText || element.textContent || "")
          .replace(/\s+/g, " ")
          .trim(),
        amount: element.getAttribute("amount") || "",
        epid: element.getAttribute("epid") || element.getAttribute("data-epid") || ""
      })
    );
    const headings = [...root.querySelectorAll("h1, h2, h3, h4")]
      .map((heading) => (heading.innerText || heading.textContent || "").trim())
      .filter(Boolean);
    const links = [...root.querySelectorAll("a[href]")]
      .map((link) => link.getAttribute("href"))
      .filter((href) => href && !href.startsWith("#"));
    const videos = [...root.querySelectorAll("iframe[src], video[src]")]
      .map((node) => node.getAttribute("src"))
      .filter(Boolean);
    const listItems = [...root.querySelectorAll("li")].map((item) => ({
      key: (item.innerText || item.textContent || "").trim(),
      value: ""
    }));
    const media = mediaEntriesInElement(root);
    Object.assign(content, {
      text,
      textLen: text.length,
      blocks,
      images,
      imageCount: imageUnitCount(root),
      videoCount: videoUnitCount(root),
      entries,
      headings,
      links,
      videos,
      items: listItems,
      mentionRows: countMentionRowsInElement(root),
      mediaRich: media.rich,
      mediaLink: media.link,
      tables: tableElements(root).length,
      linkedTables: linkedTableCount(root),
      linkedRows: linkedRowCount(root),
      rows: root.querySelectorAll("table tbody tr").length,
      dataRows: tableDataRows(root),
      rawLength: (root.innerHTML || "").length
    });
    return content;
  }

  function slug(value) {
    return normalise(value).replace(/[^a-zа-я0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  }

  function buildSubsections(contentRoot, moduleKey) {
    const headings = [...contentRoot.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) =>
        !heading.closest(".entry-common-module-title") &&
        // A title inside a media entry must not split the section.
        !heading.closest(
          "table, custom-post, figure, li, [class*='media'], [class*='video'], [class*='post']"
        )
    );
    const result = [];
    for (const heading of headings) {
      const title = (heading.innerText || heading.textContent || "").trim();
      if (!title) continue;
      const nodes = [];
      let node = heading;
      while (node) {
        nodes.push(node);
        node = node.nextSibling;
        if (node && node.nodeType === 1 && /^H[1-4]$/.test(node.tagName)) break;
      }
      const holder = document.createElement("div");
      for (const part of nodes) holder.appendChild(part.cloneNode(true));
      const counts = measureElement(holder);
      if (!counts.textLength && !counts.images && !counts.tables) continue;
      const content = extractDomContent(holder);
      result.push({
        key: `${moduleKey}::${slug(title)}`,
        title,
        titleEn: translateModule(title),
        headings: [title],
        element: null,
        content,
        mediaRich: content.mediaRich,
        mediaLink: content.mediaLink,
        ...counts,
        sections: counts.textLength ? 1 : 0
      });
    }
    return result;
  }

  // Abstract in the editor keeps the filter/tags outside the description
  // editor, so a tag-only change is invisible to the text diff.  Capture the
  // module markup (buttons/chrome stripped) so any change there counts.
  // Filters and tags are interactive controls.  Their state often lives in
  // properties (`checked`, `selectedIndex`) rather than attributes, so a clone
  // of the markup does not see the change.  Read the live values instead.
  function editorFilterSignature(element) {
    if (!element) return "";
    const parts = [];
    const selector =
      "input, select, textarea, [aria-pressed], [aria-selected], [class*='filter'], [class*='tag'], [class*='chip']";
    let nodes = [...element.querySelectorAll(selector)];
    if (!nodes.length && element.parentElement) {
      // Some editor layouts keep the filter bar next to the module instead of
      // inside it.
      nodes = [...element.parentElement.querySelectorAll(selector)].filter(
        (node) => !node.closest(".ed-module") || node.closest(".ed-module") === element
      );
    }
    for (const node of nodes) {
      if (node.closest(".ed-module-btn, button")) continue;
      const bits = [node.tagName, String(node.className || "").replace(/\s+/g, " ").slice(0, 120)];
      if ("type" in node) bits.push(String(node.type));
      if ("checked" in node) bits.push(node.checked ? "1" : "0");
      if ("value" in node && typeof node.value === "string" && node.value.length <= 80) {
        bits.push(node.value);
      }
      if ("selectedIndex" in node) bits.push(String(node.selectedIndex));
      for (const attr of ["aria-pressed", "aria-selected", "aria-checked", "data-value", "data-selected"]) {
        const value = node.getAttribute(attr);
        if (value != null) bits.push(`${attr}=${value}`);
      }
      const text = (node.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (text) bits.push(text);
      parts.push(bits.join("~"));
    }
    return parts.join("|");
  }

  function editorModuleSignature(element) {
    if (!element) return "";
    const clone = element.cloneNode(true);
    for (const node of clone.querySelectorAll(
      ".ed-module-btn, button, svg, script, style"
    )) {
      node.remove();
    }
    let html = clone.innerHTML || "";
    html = html.replace(/<!--[\s\S]*?-->/g, " ");
    html = html.replace(
      /ProseMirror-(focused|selectednode|hideselection|trailingBreak)/g,
      ""
    );
    html = html.replace(/\s+\d+\s*\/\s*\d+\s*/g, " ");
    html = html.replace(/\sstyle="[^"]*"/g, "");
    html = html.replace(/\s+/g, " ").trim();
    return html;
  }

  function analyseModule(element, index) {
    try {
      return analyseModuleUnsafe(element, index);
    } catch (error) {
      console.debug("HWGC module", error);
      return null;
    }
  }

  function analyseModuleUnsafe(element, index) {
    if (
      !element ||
      element.nodeType !== 1 ||
      typeof element.querySelector !== "function"
    ) {
      return null;
    }
    const idMatch = (element.id || "").match(/^(\d+)_/);
    const moduleId = idMatch ? idMatch[1] : "";
    const titleElement =
      element.querySelector(".entry-common-module-title") ||
      element.querySelector(".ed-module-title") ||
      element.querySelector("[class*='module-title']");
    const headings = [...element.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) => !heading.closest(".entry-common-module-title")
    );
    const firstHeading = headings[0];
    const title = (
      (titleElement && titleElement.innerText) ||
      (firstHeading && firstHeading.innerText) ||
      ""
    ).trim().replace(/\s+/g, " ");

    const contentRoot =
      element.querySelector(".ed-module-content") ||
      element.querySelector(".et-custom-editor") ||
      element;
    const counts = measureElement(contentRoot);
    const moduleKey = moduleId || `module-${index}`;
    const englishName =
      moduleId &&
      state.entryEnglish &&
      state.entryEnglish.names &&
      state.entryEnglishKey === entryIdFromUrl()
        ? state.entryEnglish.names[moduleId] || ""
        : "";
    const titleEn = translateModule(englishName || title);
    // ID 0 and the English title are language-independent; the first module
    // of the editor is also the Abstract when a translated title is unknown.
    const isAbstractModule =
      moduleId === "0" ||
      /icons?\s*(&|and)\s*description|^abstract$/i.test(titleEn) ||
      index === 0;

    return {
      key: moduleKey,
      id: moduleId,
      index,
      element,
      title: title || `Модуль ${moduleId || index + 1}`,
      titleEn,
      content: extractDomContent(contentRoot),
      mediaRich: mediaEntriesInElement(contentRoot).rich,
      mediaLink: mediaEntriesInElement(contentRoot).link,
      signature: isAbstractModule
        ? `${editorModuleSignature(element)}##${editorFilterSignature(element)}`
        : "",
      ...counts,
      subsections: buildSubsections(contentRoot, moduleKey)
    };
  }

  function analysePage() {
    try {
      return analysePageUnsafe();
    } catch (error) {
      console.debug("HWGC page analysis", error);
      return {
        entryId: entryIdFromUrl(),
        title: document.title || "",
        menu: "",
        edit: false,
        modules: [],
        fallback: true,
        error: true
      };
    }
  }

  function analysePageUnsafe() {
    const entryId = entryIdFromUrl();
    // The panel can be refreshed before the rule files finish loading (slow
    // storage, an SPA switch, a retry after an error).  Treat missing data as
    // empty instead of throwing a TypeError in the content script.
    const caps = (state.data && state.data.caps) || {};
    const capsEntry = entryId && caps.entries ? caps.entries[entryId] : null;
    const englishRaw =
      state.entryEnglish && state.entryEnglishKey === entryId
        ? state.entryEnglish.menu
        : "";
    const englishMenu = englishRaw ? translateMenu(englishRaw) || englishRaw : "";
    const detectedMenu =
      (capsEntry && capsEntry.menu) || englishMenu || translateMenu(menuFromBreadcrumb()) || "";
    const menu = state.menuOverride || detectedMenu;
    const menuCaps = (caps.menu_sections || []).filter((row) => row[0] === menu);
    const edit = isEditMode();

    let moduleElements = uniqueElements([
      ...document.querySelectorAll(".genshin-entry-child-page-module"),
      ...document.querySelectorAll(".ed-module"),
      ...document.querySelectorAll("[class*='anchor_entry_module_']")
    ]);

    let fallback = false;
    if (!moduleElements.length && entryId) {
      const editorRoots = uniqueElements([
        ...document.querySelectorAll(".et-custom-editor"),
        ...document.querySelectorAll(".ProseMirror")
      ]).filter((element) => (element.innerText || "").trim().length > 20);
      if (editorRoots.length) {
        moduleElements = editorRoots;
        fallback = true;
      } else {
        const root = document.querySelector(".genshin-entry-page, main, article") || document.body;
        moduleElements = [root];
        fallback = true;
      }
    }

    const modules = moduleElements
      .map((element, index) => {
        try {
          return analyseModule(element, index);
        } catch (error) {
          console.debug("HWGC: module skipped", error);
          return null;
        }
      })
      .filter(Boolean)
      .map((module) => {
        if (fallback) {
          module.title = module.title || "Статья";
          module.fallback = true;
        }
      const entryCapRow =
        capsEntry && capsEntry.modules
          ? capsEntry.modules.find((row) => String(row[0]) === String(module.id))
          : null;
      const menuCapRow =
        !entryCapRow && menuCaps.length
          ? menuCaps.find((row) => normalise(row[1]) === normalise(module.title))
          : null;
      const capRow = entryCapRow || menuCapRow || null;
      module.cap = entryCapRow
        ? { first: entryCapRow[2], add: entryCapRow[3], error: entryCapRow[4], unpublished: entryCapRow[5] }
        : menuCapRow
          ? { first: menuCapRow[3], add: menuCapRow[4], error: menuCapRow[5], unpublished: menuCapRow[6] }
          : null;
      if ((!module.title || /^Модуль \d+$/.test(module.title)) && capRow && capRow[1]) {
        module.title = String(capRow[1]);
      }
      return module;
    });

    // The editor keeps Description / Additional Information / Voice-Over as
    // child blocks inside the Abstract module.  They have their own caps and
    // rules, so promote each child block to a module-like row.
    if (moduleElements.some((element) => element.classList.contains("ed-module"))) {
      const children = [...document.querySelectorAll(".ed-module-header-child")];
      for (const child of children) {
        const title = (child.querySelector(".ed-module-header-child-title")?.innerText || "").trim();
        if (!title) continue;
        const translated = translateModule(title);
        const capRow =
          capsEntry && capsEntry.modules
            ? capsEntry.modules.find(
                (row) =>
                  normalise(row[1]) === normalise(translated) ||
                  normalise(row[1]) === normalise(title)
              )
            : null;
        const id = capRow ? String(capRow[0]) : "";
        if (id && modules.some((module) => String(module.id) === id)) continue;
        const empty = Boolean(child.querySelector(".ed-module-header-child-empty"));
        const counts = empty
          ? {
              textLength: 0,
              sections: 0,
              headingCount: 0,
              headings: [],
              images: 0,
              galleryItems: 0,
              videos: 0,
              tables: 0,
              rows: 0,
              listItems: 0,
              gifs: 0,
              links: 0,
              skills: 0
            }
          : measureElement(child);
        modules.push({
          key: id ? `child-${id}` : `child-${slug(title)}`,
          id,
          index: modules.length,
          element: child,
          title,
          titleEn: translated,
          content: empty ? emptyContent() : extractDomContent(child),
          ...counts,
          subsections: [],
          emptyEditor: empty,
          cap: capRow
            ? { first: capRow[2], add: capRow[3], error: capRow[4], unpublished: capRow[5] }
            : null
        });
      }
    }

    // Modules known from the wiki database but not rendered in the current
    // view (tabs, child pages, lazy sections).  They still count for error
    // correction and remind the moderator that the article has more sections.
    if (capsEntry && capsEntry.modules) {
      const realIds = new Set(modules.map((module) => String(module.id || "")).filter(Boolean));
      for (const row of capsEntry.modules) {
        const id = String(row[0] || "");
        const name = String(row[1] || "").trim();
        if (!id || !name || realIds.has(id)) continue;
        modules.push({
          key: `virtual-${id}`,
          id,
          virtual: true,
          index: modules.length,
          element: null,
          title: name,
          titleEn: id === "0" ? "Icons & Description" : translateModule(name),
          content: emptyContent(),
          textLength: 0,
          sections: 0,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          cap: { first: row[2], add: row[3], error: row[4], unpublished: row[5] }
        });
      }
    }

    // Merge module data from the entry API: gallery/video counts, skills,
    // mentions (rows minus the character-link row), media entries and the
    // "Дополнительно" popup, which is not rendered as a normal module.
    if (state.entryData) {
      for (const module of modules) {
        const remote = state.entryData.modules[String(module.id)];
        if (!remote) continue;
        // The editor sometimes shows the placeholder name "Blank" while the
        // module is known as "Медиа"/"Media" in the API.  Use the API name so
        // the module is classified (and titled) correctly.
        const rawTitle = String(module.title || "").trim();
        if (remote.name && (!rawTitle || /^(blank|модуль \d+|module \d+)$/i.test(rawTitle))) {
          module.title = remote.name;
          const english =
            state.entryEnglish &&
            state.entryEnglish.names &&
            state.entryEnglish.names[String(module.id)];
          module.titleEn = translateModule(english || remote.name);
        }
        // The editor draft is the source of truth for counts; the public API
        // only enriches the viewer.
        if (!edit) {
          if (remote.galleryCount != null) {
            module.galleryItems = remote.galleryCount;
            module.images = remote.galleryCount;
          }
          if (remote.videoCount != null) module.videos = remote.videoCount;
          if (remote.skillsCount != null) module.skills = Math.max(module.skills || 0, remote.skillsCount);
          if (remote.storyCount > 0) {
            module.textLength = Math.max(module.textLength || 0, 1);
            module.sections = Math.max(module.sections || 0, 1);
            module.storyCount = remote.storyCount;
          }
          if (remote.voiceCount > 0) {
            module.textLength = Math.max(module.textLength || 0, 1);
            module.sections = Math.max(module.sections || 0, 1);
            module.voiceCount = remote.voiceCount;
          }
        }
        if (remote.mentionRows != null) module.mentionRows = remote.mentionRows;
        if (remote.characterLore) module.characterLore = remote.characterLore;
        if (remote.recommendations) module.recommendations = remote.recommendations;
        if (remote.mediaRich != null) {
          module.mediaRich = remote.mediaRich;
          module.mediaLink = remote.mediaLink || 0;
        }
        if (remote.additionalEntries != null) {
          module.additionalEntries = Math.max(
            remote.additionalEntries,
            moduleHasContent(module) ? 1 : 0
          );
        }
      }

      for (const remote of Object.values(state.entryData.modules || {})) {
        if (!remote.id || modules.some((module) => String(module.id) === String(remote.id))) continue;
        const isStory = (remote.storyCount || 0) > 0;
        const isVoice = (remote.voiceCount || 0) > 0;
        if (!isStory && !isVoice) continue;
        modules.push({
          key: `api-${remote.id}`,
          id: String(remote.id),
          virtual: true,
          index: modules.length,
          element: null,
          title: remote.name || (isStory ? "Описание" : "Озвучивание"),
          titleEn: isStory ? "Description" : "Voice-Over",
          content: emptyContent(),
          textLength: 1,
          sections: 1,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          listItems: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          storyCount: remote.storyCount || 0,
          voiceCount: remote.voiceCount || 0,
          subsections: []
        });
      }

      const additional = state.entryData.additional;
      if (
        additional &&
        additional.additionalEntries > 0 &&
        !modules.some((module) => String(module.id) === String(additional.id))
      ) {
        modules.push({
          key: `additional-${additional.id || "25"}`,
          id: additional.id || "25",
          virtual: true,
          index: modules.length,
          element: null,
          title: additional.name || "Дополнительно",
          titleEn: "Additional Information",
          content: emptyContent(),
          textLength: 0,
          sections: 0,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          listItems: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          additionalEntries: additional.additionalEntries,
          subsections: []
        });
      }
    }

    // Abstract is the article header (icon + short description), not a DOM
    // module in the public view.
    const abstractModule = modules.find(
      (module) =>
        String(module.id) === "0" ||
        /icons?\s*(&|and)\s*description|^abstract$/i.test(module.titleEn || module.title)
    );
    const headerDesc =
      document.querySelector(".detail-header-common-describe")?.innerText?.trim() ||
      document.querySelector(".detail-header-cover-describe")?.innerText?.trim() ||
      "";
    if (!edit && abstractModule) {
      if (!moduleHasContent(abstractModule)) {
        abstractModule.textLength = Math.max(headerDesc.length, 1);
        abstractModule.sections = 1;
        abstractModule.titleEn = "Icons & Description";
        abstractModule.abstract = true;
      }
    } else if (!edit && !abstractModule && entryId) {
      // Only a real article page gets an Abstract.  List pages such as the
      // Review Center have no entry id and must not show a phantom 10.
      modules.unshift({
          key: "abstract",
          id: "0",
          virtual: true,
          abstract: true,
          index: 0,
          element: null,
          title: "Abstract",
          titleEn: "Icons & Description",
          content: emptyContent(),
          textLength: headerDesc.length,
          sections: headerDesc ? 1 : 0,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          listItems: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          subsections: []
        });
    }

    return {
      entryId,
      title: (capsEntry && capsEntry.name) || document.title.replace(/\s*[-|].*$/, "") || "",
      menu,
      detectedMenu,
      edit,
      fallback,
      modules,
      capsEntry,
      url: location.href
    };
  }

  // ------------------------------------------------------------------ //
  // Editor: reward only for content added after the baseline snapshot
  // ------------------------------------------------------------------ //

  // A schema bump invalidates baselines captured by older versions (they could
  // be taken before the editor finished loading).
  const EDITOR_BASELINE_SCHEMA = 5;

  function editorBaselineKey(entryId) {
    return `rewardEditorBaseline:${entryId}`;
  }

  async function saveEditorBaseline(baseline) {
    if (!baseline || !baseline.entryId) return;
    try {
      await chrome.storage.local.set({ [editorBaselineKey(baseline.entryId)]: baseline });
    } catch (_) {
      /* storage can be unavailable in some profiles */
    }
  }

  async function loadEditorBaseline(entryId) {
    if (!entryId) return null;
    try {
      const key = editorBaselineKey(entryId);
      const stored = await chrome.storage.local.get(key);
      const baseline = stored && stored[key];
      return baseline && baseline.entryId === entryId && baseline.modules ? baseline : null;
    } catch (_) {
      return null;
    }
  }

  function snapshotEditorBaseline(analysis) {
    if (!analysis) return;
    state.draftPreImport = false;
    state.editorEdits = Object.create(null);
    state.editorConfirmed = Object.create(null);
    state.confirmedRewards = Object.create(null);
    state.notificationModules = Object.create(null);
    state.notificationBaseline = null;
    state.editorBaseline = {
      entryId: analysis.entryId,
      at: Date.now(),
      schema: EDITOR_BASELINE_SCHEMA,
      confirmed: {},
      notification: {},
      modules: Object.fromEntries(
        (analysis.modules || []).map((module) => [
          module.key,
          {
            content: module.content || emptyContent(),
            signature: module.signature || "",
            mediaRich: module.mediaRich || 0,
            mediaLink: module.mediaLink || 0,
            subsections: Object.fromEntries(
              (module.subsections || []).map((subsection) => [
                subsection.key,
                {
                  content: subsection.content || emptyContent(),
                  mediaRich: subsection.mediaRich || 0,
                  mediaLink: subsection.mediaLink || 0
                }
              ])
            )
          }
        ])
      )
    };
    saveEditorBaseline(state.editorBaseline);
    state.editorSettled = true;
  }

  function editorDomSignature() {
    return [...document.querySelectorAll(".ed-module")]
      .map((element) => {
        const text = (element.innerText || "").replace(/\s+/g, " ").trim();
        return `${text.length}:${element.querySelectorAll("img").length}:${element.querySelectorAll("table tbody tr").length}`;
      })
      .join("|");
  }

  // The editor fills modules asynchronously (attributes, loot, images).  Wait
  // until the module DOM stops changing so the baseline is not taken from a
  // half-loaded state.
  async function waitForEditorSettled() {
    if (state.editorSettled) return;
    if (state.editorSettlePromise) return state.editorSettlePromise;
    state.editorSettlePromise = (async () => {
      let last = "";
      let stable = 0;
      const started = Date.now();
      // 1.6 s of quiet is enough for the editor to finish its first paint.
      // The hard cap keeps the panel responsive even if images keep loading.
      while (Date.now() - started < 4500) {
        const signature = editorDomSignature();
        if (signature && signature === last) {
          stable += 1;
          if (stable >= 4) {
            state.editorSettled = true;
            break;
          }
        } else {
          stable = 0;
          last = signature;
        }
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      state.editorSettlePromise = null;
    })();
    return state.editorSettlePromise;
  }

  // The editor delta must be measured against the published article, not
  // against whatever was already typed when the extension was opened.  For a
  // new article the published modules are empty, so all editor content counts
  // as added; for an existing article only the difference is rewarded.
  function publishedEditorBaseline(analysis) {
    const data = state.entryData;
    if (!data || !data.page || !analysis) return null;
    const page = data.page;
    const publishedById = new Map(
      (page.modules || []).map((module) => [String(module.id), module])
    );
    const modules = {};
    for (const module of analysis.modules || []) {
      const id = String(module.id || "");
      let content;
      if (id === "0") {
        const desc = String(page.desc || "");
        content = {
          ...emptyContent(),
          text: desc.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
          rawLength: desc.length
        };
      } else {
        let published = publishedById.get(id);
        if (!published && (module.titleEn || module.title)) {
          const target = normalise(module.titleEn || module.title);
          published = (page.modules || []).find(
            (item) =>
              normalise(item.name || "") === target ||
              normalise(translateModule(item.name || "")) === target
          );
        }
        content = published ? extractContent(published) : emptyContent();
      }
      const sectionMap = new Map();
      for (const section of content.sections || []) {
        if (section.title) sectionMap.set(normalise(section.title), section.content);
        if (section.titleEn) sectionMap.set(normalise(section.titleEn), section.content);
      }
      const subsections = {};
      for (const subsection of module.subsections || []) {
        const found =
          sectionMap.get(normalise(subsection.title || "")) ||
          sectionMap.get(normalise(subsection.titleEn || ""));
        subsections[subsection.key] = { content: found || emptyContent() };
      }
      modules[module.key] = { content, subsections };
    }
    return {
      entryId: analysis.entryId,
      at: Date.now(),
      version: String(page.version || ""),
      published: true,
      modules
    };
  }

  function contentHasData(content) {
    if (!content) return false;
    return Boolean(
      (content.text && content.text.trim()) ||
        (content.images || []).length ||
        (content.entries || []).length ||
        (content.items || []).length ||
        (content.tables || 0) ||
        (content.rows || 0) ||
        (content.blocks || []).length ||
        (content.sections || []).length
    );
  }

  function publishedPageHasContent(page) {
    if (!page) return false;
    if (String(page.desc || "").replace(/<[^>]*>/g, "").trim()) return true;
    for (const module of page.modules || []) {
      if (contentHasData(extractContent(module))) return true;
    }
    return false;
  }

  async function ensureEditorBaseline(analysis) {
    if (!isEditorPage() || !analysis) return;
    // During SPA navigation the editor briefly renders no modules.  Do not
    // overwrite a good baseline with that empty state; wait for the modules.
    if (!analysis.modules || !analysis.modules.length) return;
    // Reuse the baseline already captured for this article.  It survives page
    // switches and reloads, so the reward keeps counting only additions.
    if (
      state.editorBaseline &&
      state.editorBaseline.entryId === analysis.entryId &&
      !state.editorBaseline.published &&
      state.editorBaseline.schema === EDITOR_BASELINE_SCHEMA
    ) {
      if (!state.editorConfirmed || !Object.keys(state.editorConfirmed).length) {
        state.editorConfirmed = { ...(state.editorBaseline.confirmed || {}) };
      }
      if (!state.notificationModules || !Object.keys(state.notificationModules).length) {
        state.notificationModules = { ...(state.editorBaseline.notification || {}) };
      }
      return;
    }
    const stored = await loadEditorBaseline(analysis.entryId);
    if (
      stored &&
      stored.entryId === analysis.entryId &&
      !stored.published &&
      stored.schema === EDITOR_BASELINE_SCHEMA
    ) {
      state.editorBaseline = stored;
      state.editorConfirmed = { ...(stored.confirmed || {}) };
      state.notificationModules = { ...(stored.notification || {}) };
      state.editorSettled = true;
      return;
    }
    // First visit to this article: remember the editor as it is now.  Wait
    // until asynchronous modules finish loading so partially rendered content
    // is not counted as a later addition.
    state.editorBaseline = null;
    await waitForEditorSettled();
    const settled = analysePage();
    if (!settled.modules || !settled.modules.length) return;
    snapshotEditorBaseline(settled);
  }

  function editorKind(module) {
    const title = String(module.titleEn || module.title || "").toLowerCase();
    if (/gallery/.test(title)) return "gallery";
    if (/attributes|characteristics/.test(title)) return "base";
    if (/timeline/.test(title)) return "timeline";
    return "custom";
  }

  function editorRuleUnit(rule) {
    const payload = rule.reward || {};
    const variant = (payload.variants || [])[0];
    if (variant) return variant.unit;
    return "flat";
  }

  function editorAddedUnits(rule, delta) {
    const unit = editorRuleUnit(rule);
    switch (unit) {
      case "image":
        // Compare counts, not sources: lazy loading the editor gallery
        // changes image URLs but does not add pictures.  Count placeholders
        // too, so several pictures added in one edit are not collapsed into
        // one shared placeholder URL.
        if (delta && delta.addedImages != null) return delta.addedImages;
        return Math.max(
          0,
          ((delta.newContent && delta.newContent.images) || []).length -
            ((delta.oldContent && delta.oldContent.images) || []).length
        );
      case "video":
        return delta.addedVideos;
      case "table":
        return delta.addedTables;
      case "tableRow":
        // Only rows that actually link somewhere are functional; a row with
        // only words is a section title or column header and is not paid.
        if (delta.addedLinkedRows != null) return delta.addedLinkedRows;
        if (delta.addedLinkedTables != null) return delta.addedLinkedTables;
        return Math.max(delta.addedTables || 0, addedTableRows(delta));
      case "row":
        return delta.addedDataRows != null
          ? delta.addedDataRows
          : Math.max(0, delta.addedRows - (delta.addedTables || 0));
      case "gif":
        return delta.images.added.filter((src) => /\.gif(\?|$)/i.test(src)).length;
      case "link":
        return delta.items.added.length + delta.addedSentences.length;
      case "section":
      case "flat":
        return delta.volume > 0.01 || delta.addedTextChars >= 20 ? 1 : 0;
      case "mediaInfo":
        return (
          delta.entries.added.length +
          delta.images.added.length +
          delta.addedSentences.length
        );
      case "mention":
        return Math.max(
          0,
          (delta.newContent.mentionRows || 0) - (delta.oldContent.mentionRows || 0)
        );
      case "relationship":
        // Only a new table row is a new relationship; a link inside an existing
        // row is a content edit and is handled by the text-edit fallback.
        return relationshipAddedUnits(delta);
      case "item":
      case "quest":
      case "achievement":
      case "character":
        return delta.volume > 0
          ? Math.max(1, delta.entries.added.length + delta.items.added.length)
          : 0;
      case "module":
        if (
          delta.newContent.additionalEntries != null ||
          delta.oldContent.additionalEntries != null
        ) {
          return Math.max(
            0,
            (delta.newContent.additionalEntries || 0) -
              (delta.oldContent.additionalEntries || 0)
          );
        }
        return delta.volume > 0.01 ? 1 : 0;
      default:
        return delta.volume > 0.01 ? 1 : 0;
    }
  }

  // Gallery pictures added in the editor.  The published API count is the
  // reliable baseline: editor images can be lazily rendered or get new URLs
  // without the writer adding anything.
  function isGalleryModule(module) {
    if (!module) return false;
    const title = String(module.titleEn || module.title || "").trim();
    if (/^gallery$/i.test(title)) return true;
    const ids = (module.components || []).map((component) => component.component_id);
    if (ids.includes("gallery_character")) return true;
    try {
      return Boolean(module.element && module.element.querySelector(".ed-module-gallery"));
    } catch (_) {
      return false;
    }
  }

  function editorGalleryAdded(module, base) {
    if (!isGalleryModule(module)) return 0;
    const contentImages = (module.content && module.content.images) || [];
    const current =
      module.content && module.content.imageCount != null
        ? Number(module.content.imageCount)
        : contentImages.length;
    const remote =
      state.entryData && state.entryData.modules
        ? state.entryData.modules[String(module.id)]
        : null;
    const published =
      remote && remote.galleryCount != null ? Number(remote.galleryCount) : null;
    // Take the larger of the editor snapshot and the published count: lazy
    // rendering can leave the snapshot short, while a draft may already have
    // more images than the published version when the panel is opened.
    const baseImages = (base && base.content && base.content.images) || [];
    const domBaseline =
      base && base.content && base.content.imageCount != null
        ? Number(base.content.imageCount)
        : baseImages.length;
    let baseline = Math.max(domBaseline, published != null ? published : 0);
    // An empty gallery still shows one "Enter content" tab.  It is not a
    // picture: the first upload replaces it, so the baseline is zero.
    if (!baseImages.length && !(published > 0)) baseline = 0;
    return Math.max(0, current - baseline);
  }

  function isDraftOrRejectedEditor() {
    // Any draft/rejected marker in the query string, e.g. ?draft=1,
    // ?status=rejected, ?is_unpublished=true.
    if (/draft|reject|unpublished/i.test(String(location.search || ""))) {
      return true;
    }
    if (/\/(?:draft|reject(?:ed)?)(?:\/|$)/i.test(location.pathname)) return true;

    // A plain "Сохранить черновик" action button must not switch the whole
    // editor into draft mode, otherwise every module is scored against the
    // published API as changed.  Only an explicit state label counts.
    // No \b here: JavaScript word boundaries do not treat Cyrillic letters as
    // word characters, so "Отклонено" would never match.
    const labels =
      /^(черновик|отклонен|отклонён|статья\s+отклонен|draft|rejected|entwurf|borrador|brouillon|bozza|草案|초안|ฉบับร่าง|bản nháp|taslak|чернетка|abgelehnt|rechazado|rejeté|rifiutato|已拒绝|거부|ถูกปฏิเสธ|bị từ chối|reddedildi|відхилено)/i;
    const classNodes = document.querySelectorAll(
      "[class*='draft'], [class*='reject'], [class*='unpublish'], [class*='status-badge'], [class*='state-badge'], .ed-status, .editor-status"
    );
    for (const node of classNodes) {
      if (
        node.closest(
          "button, a, [role='button'], .et-button, [class*='btn'], .ed-scores-pop, [class*='scores-pop'], .modals-container"
        )
      ) {
        continue;
      }
      const value = (node.innerText || node.textContent || "").trim();
      if (value.length <= 40 && labels.test(value)) return true;
    }

    // The real editor may render the state as plain text without a telling
    // class (e.g. "Отклонено модератором").  Scan short visible labels.
    const root =
      document.querySelector(".genshin-editor-child-page, .genshin-editor, main") ||
      document.body;
    if (!root) return false;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = (walker.currentNode.nodeValue || "").trim();
      if (!text || text.length > 40 || !labels.test(text)) continue;
      const parent = walker.currentNode.parentElement;
      if (
        !parent ||
        parent.closest(
          "button, a, select, option, script, style, [role='button'], .et-button, [class*='btn'], .ed-bottom-btn, .ed-scores-pop, [class*='scores-pop'], .modals-container"
        )
      ) {
        continue;
      }
      const style = window.getComputedStyle(parent);
      if (style.display === "none" || style.visibility === "hidden") continue;
      return true;
    }
    return false;
  }

  function editorModuleForElement(element) {
    if (!element) return null;
    const analysis = state.analysis || analysePage();
    const modules = analysis.modules || [];
    return (
      modules.find((module) => module.element === element) ||
      modules.find((module) => module.element && module.element.contains(element)) ||
      null
    );
  }

  function captureEditorEdit(moduleElement) {
    if (!moduleElement) return;
    state.analysis = analysePage();
    const module = editorModuleForElement(moduleElement);
    if (!module) return;
    // Keep the first Edit baseline for this module.  Pressing «Редактировать»
    // again after a confirmation must not reset the reward: the second edit is
    // cumulative with the first one.  Only Cancel or a baseline reset clears it.
    if (state.editorEdits[module.key]) return;
    // After a reload the in-memory edit session is gone, but the module may
    // already be confirmed.  Reuse the original saved baseline instead of the
    // current (already edited) DOM, otherwise the reward drops to zero.
    const savedBaseline =
      state.editorConfirmed[module.key] === true &&
      state.editorBaseline &&
      state.editorBaseline.modules
        ? state.editorBaseline.modules[module.key] || null
        : null;
    state.editorEdits[module.key] = {
      startedAt: Date.now(),
      baseline: savedBaseline || {
        content: module.content || emptyContent(),
        signature: module.signature || "",
        mediaRich: module.mediaRich || 0,
        mediaLink: module.mediaLink || 0,
        subsections: Object.fromEntries(
          (module.subsections || []).map((subsection) => [
            subsection.key,
            {
              content: subsection.content || emptyContent(),
              mediaRich: subsection.mediaRich || 0,
              mediaLink: subsection.mediaLink || 0
            }
          ])
        )
      }
    };
  }

  function markEditorConfirmed(moduleElement) {
    const module = editorModuleForElement(moduleElement);
    if (!module) return;
    state.editorConfirmed[module.key] = true;
    if (state.editorBaseline && state.editorBaseline.entryId === entryIdFromUrl()) {
      state.editorBaseline.confirmed = {
        ...(state.editorBaseline.confirmed || {}),
        [module.key]: true
      };
      saveEditorBaseline(state.editorBaseline);
    }
  }

  function computeEditorDelta() {
    const analysis = state.analysis;
    const baseline = state.editorBaseline;
    if (!analysis || !baseline) return null;
    const candidates = candidatesFor(analysis.menu);
    const domainKind =
      analysis.menu === "Domain" ? domainKindForAnalysis(analysis) : "";
    const published = publishedEditorBaseline(analysis);
    const draftMode = state.draftMode || isDraftOrRejectedEditor();
    const editorLoreChecklist = checklistScope(checklistFor(analysis.entryId));
    const modules = [];
    let totalMin = 0;
    let totalMax = 0;
    let localizationMin = 0;
    let localizationMax = 0;
    const warnings = [];
    const tableWarnings = currentTableColumnWarnings();
    if (tableWarnings.length) {
      warnings.push(tableColumnsWarningText(tableWarnings));
    }
    const editorQuoteWarning = typographicQuoteWarning(
      (analysis.modules || [])
        .map((module) => (module.content && module.content.text ? module.content.text : ""))
        .join("\n")
    );
    if (editorQuoteWarning) warnings.push(editorQuoteWarning);

    for (const module of analysis.modules) {
      // Only modules the writer actually edited and confirmed are rewarded.
      // Drafts and rejected articles are compared with the published version.
      const confirmed = draftMode || state.editorConfirmed[module.key] === true;
      if (!confirmed) continue;
      const editSession = state.editorEdits[module.key] || null;
      // Content loaded from the staff notification is not the writer's work.
      // It only counts if the writer then edits the module themselves.
      if (state.notificationModules[module.key] && !editSession) continue;
      const publishedModule =
        published && published.modules ? published.modules[module.key] : null;
      const domBase = baseline.modules[module.key] || null;
      const current = module.content || emptyContent();
      const kind = editorKind(module);
      const fromEntry = (entry, signature) => {
        const content = (entry && entry.content) || emptyContent();
        return {
          content,
          subsections: (entry && entry.subsections) || {},
          signature,
          mediaRich: (entry && entry.mediaRich) || content.mediaRich || 0,
          mediaLink: (entry && entry.mediaLink) || content.mediaLink || 0
        };
      };
      let base;
      if (editSession) {
        // Normal editing: measure only what changed between «Редактировать»
        // and «Подтвердить».
        base = fromEntry(editSession.baseline, editSession.baseline.signature || "");
      } else if (draftMode) {
        // A draft / rejected version was loaded on top of the version that was
        // there before.  When the pre-import snapshot exists, always compare
        // against it — including modules that did not exist before the import
        // (their base is empty).  The published API is not used here: it can
        // already contain the rejected text and would produce 0.
        if (state.draftPreImport) {
          base = fromEntry(domBase, domBase ? domBase.signature || "" : null);
        } else {
          const domDelta = domBase ? diffUnits(domBase.content, current, kind) : null;
          if (domBase && hasAnyDelta(domDelta)) {
            base = fromEntry(domBase, domBase.signature || "");
          } else if (publishedModule) {
            base = fromEntry(publishedModule, null);
          } else {
            base = fromEntry(domBase, domBase ? domBase.signature || "" : null);
          }
        }
      } else if (publishedModule) {
        base = fromEntry(publishedModule, null);
      } else {
        base = fromEntry(domBase, domBase ? domBase.signature || "" : null);
      }
      const moduleDelta = diffUnits(base.content, current, kind);
      // Abstract filters/tags live outside the description text.  A signature
      // change (for example a new filter) is still an Abstract change, but
      // only when measured against the state at the Edit click.
      const signatureBase = base.signature;
      const signatureChanged = Boolean(
        module.signature &&
          signatureBase != null &&
          signatureBase !== module.signature
      );
      const rows = [];

      const mediaModule = isMediaModule(module);
      const subsectionRows = [];
      if (!mediaModule) for (const subsection of module.subsections || []) {
        const baseSubsection = base.subsections[subsection.key] || { content: emptyContent() };
        const subsectionDelta = diffUnits(
          baseSubsection.content,
          subsection.content || emptyContent(),
          "custom"
        );
        // A rejected import is a fix of moderator findings: corrections inside
        // an existing section are not rewarded, only new rows/sections.
        if (correctionOnlyModule(baseSubsection.content, subsectionDelta)) {
          continue;
        }
        // A section that was already filled is not paid as a new whole
        // section.  For Achievements (e.g. inside an enemy/Blank module) pay
        // only for the changed achievements: 10 / 5 each.
        const existingSection = contentHasData(baseSubsection.content);
        const achievementSection = /achievement|достижени/i.test(
          subsection.titleEn || subsection.title || ""
        );
        const rules = findRulesForModule(subsection, candidates, analysis.modules);
        if (existingSection && achievementSection) {
          const added = sectionChangeUnits(subsectionDelta);
          if (added > 0) {
            const rule = existingAchievementRule(subsection);
            const firstFill = sectionFirstFillAmounts(
              rules,
              baseSubsection.content
            );
            // A change to an already filled section cannot exceed the reward
            // for filling that section from scratch.  Cap the paid units too,
            // so the row does not show "7 × 10 = 10".
            const maxUnits =
              firstFill.original > 0
                ? Math.max(1, Math.floor(firstFill.original / 10))
                : added;
            const paidUnits = Math.min(added, maxUnits);
            const key = `edit|${subsection.key}|existing-achievements`;
            const quantity =
              state.qty[key] != null ? state.qty[key] : paidUnits;
            const reward = amountFor(rule, quantity, false, key);
            const localization = localizationAmountFor(
              rule,
              quantity,
              key,
              subsection
            );
            subsectionRows.push({
              rule,
              key,
              quantity,
              reward,
              localization,
              subsection,
              delta: subsectionDelta
            });
          }
          continue;
        }
        const subsectionRowsBefore = subsectionRows.length;
        for (const rule of rules) {
          const media = isMediaRule(rule)
            ? mediaAdded(subsection, {
                mediaRich:
                  (baseSubsection.content && baseSubsection.content.mediaRich) ||
                  baseSubsection.mediaRich ||
                  0,
                mediaLink:
                  (baseSubsection.content && baseSubsection.content.mediaLink) ||
                  baseSubsection.mediaLink ||
                  0
              })
            : null;
          let units = media ? media.quantity : editorAddedUnits(rule, subsectionDelta);
          if (!units) continue;
          const key = `edit|${subsection.key}|${rule.id}`;
          const quantity = state.qty[key] != null ? state.qty[key] : units;
          const reward = media ? media.reward : amountFor(rule, quantity, false, key);
          const localization = media
            ? media.localization
            : localizationAmountFor(rule, quantity, key, subsection);
          subsectionRows.push({
            rule,
            key,
            quantity,
            reward,
            localization,
            subsection,
            delta: subsectionDelta
          });
        }
        if (
          subsectionRows.length === subsectionRowsBefore &&
          existingSection &&
          structuredSectionBase(baseSubsection.content) &&
          !deltaAddsNewStructure(subsectionDelta) &&
          hasAnyDelta(subsectionDelta)
        ) {
          // Text added inside an existing table row (a sentence or a wiki
          // link): a content edit worth 10, not a new row.
          const textEdit = textEditAmounts(rules, baseSubsection.content);
          const key = `edit|${subsection.key}|text-edit`;
          subsectionRows.push({
            rule: {
              id: "existing-text-edit",
              sections: [subsection.titleEn || subsection.title || "Edit"],
              reward: {
                variants: [
                  { unit: "flat", min: textEdit.original, max: textEdit.original }
                ]
              },
              localization: {
                variants: [
                  {
                    unit: "flat",
                    min: textEdit.localization,
                    max: textEdit.localization
                  }
                ]
              }
            },
            key,
            quantity: 1,
            reward: { min: textEdit.original, max: textEdit.original },
            localization: {
              min: textEdit.localization,
              max: textEdit.localization
            },
            subsection,
            delta: subsectionDelta
          });
        }
      }

      const moduleTitle = String(module.titleEn || module.title || "").trim();
      const correctionsOnly = correctionOnlyModule(base.content, moduleDelta);
      if (subsectionRows.length) {
        rows.push(...subsectionRows);
      } else if (isGalleryModule(module)) {
        const added = editorGalleryAdded(module, base);
        const row = added
          ? flatRow(module, "edit-gallery-10", "Gallery", added, 10, 10, "image")
          : null;
        if (row) rows.push({ ...row, delta: moduleDelta });
      } else if (
        analysis.menu === "Echo" &&
        !correctionsOnly &&
        isPropertiesModule(module) &&
        (hasAnyDelta(moduleDelta) || signatureChanged)
      ) {
        const row = flatRow(
          module,
          "edit-echo-challenge",
          "Challenge Information",
          1,
          50,
          50
        );
        if (row) rows.push({ ...row, delta: moduleDelta });
      } else if (analysis.menu === "Domain" && !correctionsOnly) {
        rows.push(...editorDomainRows(module, domainKind, base, moduleDelta));
      } else if (!correctionsOnly) {
        let rules = findRulesForModule(module, candidates, analysis.modules);
        if (mediaModule) {
          rules = [mediaModuleRule()];
        } else if (!rules.length && isOverviewLikeModule(module, analysis.menu)) {
          rules.push(
            usesLocationOverviewRate(module, analysis.menu)
              ? locationOverviewRule()
              : overviewRuleForSize(module)
          );
        }
        const rowsBefore = rows.length;
        for (const rule of rules) {
          const baseMedia = {
            mediaRich: base.mediaRich || 0,
            mediaLink: base.mediaLink || 0,
            tables: (base.content && base.content.tables) || 0
          };
          const media = isMediaRule(rule)
            ? mediaModule
              ? mediaModuleAdded(module, baseMedia)
              : mediaAdded(module, baseMedia)
            : null;
          const units = media ? media.quantity : editorAddedUnits(rule, moduleDelta);
          if (!units) continue;
          const key = `edit|${module.key}|${rule.id}`;
          const quantity = state.qty[key] != null ? state.qty[key] : units;
          const reward = media ? media.reward : amountFor(rule, quantity, false, key);
          const localization = media
            ? media.localization
            : localizationAmountFor(rule, quantity, key, module);
          rows.push({ rule, key, quantity, reward, localization, delta: moduleDelta });
        }
        const additionalRules = rules.filter(isAdditionalRule);
        if (
          rows.length === rowsBefore &&
          additionalRules.length &&
          contentHasData(base.content) &&
          hasAnyDelta(moduleDelta) &&
          !deltaAddsRecords(moduleDelta)
        ) {
          // A line added inside an existing Additional Information record:
          // a content edit worth 10, not a new record.
          const textEdit = textEditAmounts(additionalRules, base.content);
          const key = `edit|${module.key}|text-edit`;
          rows.push({
            rule: {
              id: "existing-text-edit",
              sections: ["Additional Information"],
              reward: {
                variants: [
                  { unit: "flat", min: textEdit.original, max: textEdit.original }
                ]
              },
              localization: {
                variants: [
                  {
                    unit: "flat",
                    min: textEdit.localization,
                    max: textEdit.localization
                  }
                ]
              }
            },
            key,
            quantity: 1,
            reward: { min: textEdit.original, max: textEdit.original },
            localization: {
              min: textEdit.localization,
              max: textEdit.localization
            },
            delta: moduleDelta
          });
        }
      }

      // Any change in Abstract (even a new tag) is one addition worth 10.
      if (
        !rows.length &&
        !correctionsOnly &&
        (module.abstract || String(module.id) === "0") &&
        (hasAnyDelta(moduleDelta) || signatureChanged)
      ) {
        const rule = {
          id: "abstract-change",
          sections: ["Icons & Description"],
          reward: { variants: [{ unit: "flat", min: 10, max: 10 }] },
          localization: { variants: [{ unit: "flat", min: 10, max: 10 }] }
        };
        rows.push({
          rule,
          key: "edit|abstract",
          quantity: 1,
          reward: { min: 10, max: 10 },
          localization: { min: 10, max: 10 },
          delta: moduleDelta
        });
      }

      // Defaults for categories without their own rates: Attributes 10.
      if (
        !rows.length &&
        !correctionsOnly &&
        !(module.abstract || String(module.id) === "0") &&
        (hasAnyDelta(moduleDelta) || signatureChanged)
      ) {
        if (isAttributesModule(module)) {
          const row = flatRow(module, "edit-attributes-10", "Attributes", 1, 10, 10);
          if (row) rows.push({ ...row, delta: moduleDelta });
        }
      }

      // A couple of links added to an existing table are a small edit: 10.
      if (isLinkModuleTitle(module) && isSmallEditDelta(moduleDelta, base.content)) {
        rows.length = 0;
        const row = flatRow(module, "edit-small-10", "Small edit", 1, 10, 10);
        if (row) rows.push({ ...row, delta: moduleDelta });
      }

      if (!rows.length) {
        // The same module was already confirmed and rewarded.  Re-opening
        // «Редактировать» without new changes must not drop its reward.
        const cached = confirmed ? state.confirmedRewards[module.key] : null;
        if (cached) {
          totalMin += cached.min;
          totalMax += cached.max;
          localizationMin += cached.locMin;
          localizationMax += cached.locMax;
          modules.push({
            module,
            rows: cached.rows || [],
            delta: moduleDelta,
            min: cached.min,
            max: cached.max,
            locMin: cached.locMin,
            locMax: cached.locMax
          });
          continue;
        }
        // Lore sections may have no 2.2 rule of their own; still keep the
        // module so the check-list value can be assigned below.
        const isLoreChange =
          editorLoreChecklist &&
          editorLoreChecklist.kind === "lore" &&
          hasAnyDelta(moduleDelta) &&
          moduleLoreKind({ module }, analysis.menu);
        if (!isLoreChange) continue;
      }
      let moduleMin = 0;
      let moduleMax = 0;
      let moduleLocMin = 0;
      let moduleLocMax = 0;
      for (const row of rows) {
        moduleMin += row.reward.min;
        moduleMax += row.reward.max;
        moduleLocMin += row.localization.min;
        moduleLocMax += row.localization.max;
      }
      // Never reduce an already confirmed module on a repeated edit.
      const cachedReward = confirmed
        ? state.confirmedRewards[module.key]
        : null;
      if (cachedReward) {
        moduleMin = Math.max(moduleMin, cachedReward.min);
        moduleMax = Math.max(moduleMax, cachedReward.max);
        moduleLocMin = Math.max(moduleLocMin, cachedReward.locMin);
        moduleLocMax = Math.max(moduleLocMax, cachedReward.locMax);
      }
      if (confirmed) {
        state.confirmedRewards[module.key] = {
          min: moduleMin,
          max: moduleMax,
          locMin: moduleLocMin,
          locMax: moduleLocMax,
          rows: rows.slice()
        };
      }
      totalMin += moduleMin;
      totalMax += moduleMax;
      localizationMin += moduleLocMin;
      localizationMax += moduleLocMax;

      modules.push({
        module,
        rows,
        delta: moduleDelta,
        min: moduleMin,
        max: moduleMax,
        locMin: moduleLocMin,
        locMax: moduleLocMax
      });
    }

    // Quest dialogues are paid from the check-list file (Wiki Translation
    // Check List), not by the per-row 2.2 rate.  When the writer changed a
    // dialogue module, show the check-list value instead of the row total.
    const questChecklist = checklistScope(checklistFor(analysis.entryId));
    if (questChecklist && questChecklist.kind === "quest") {
      const dialogue = roundReward(checklistTotal(questChecklist.rows, "dialogue"));
      const dialogueModules = dialogue ? modules.filter(isDialogueComputed) : [];
      if (dialogueModules.length) {
        const weights = dialogueModules.map((item) => Math.max(1, item.max || 0));
        const weightSum = weights.reduce((sum, value) => sum + value, 0);
        let remaining = dialogue;
        dialogueModules.forEach((item, index) => {
          const value =
            index === dialogueModules.length - 1
              ? remaining
              : Math.round((dialogue * weights[index]) / weightSum);
          remaining -= value;
          totalMin -= item.min;
          totalMax -= item.max;
          localizationMin -= item.locMin;
          localizationMax -= item.locMax;
          item.rows = [
            {
              rule: {
                id: `checklist-dialogue-${index}`,
                sections: [t("checklist.dialogue", "Dialogue (check list)")],
                reward: { variants: [{ unit: "flat", min: value, max: value }] },
                localization: { variants: [{ unit: "flat", min: value, max: value }] }
              },
              key: "checklist-dialogue",
              quantity: 1,
              reward: { min: value, max: value },
              localization: { min: value, max: value }
            }
          ];
          item.min = value;
          item.max = value;
          item.locMin = value;
          item.locMax = value;
          item.checklist = true;
          totalMin += value;
          totalMax += value;
          localizationMin += value;
          localizationMax += value;
        });
      }
    }

    // Lore sections are paid from the "Lore" sheet of the check list.
    const loreChecklist = editorLoreChecklist;
    if (loreChecklist && loreChecklist.kind === "lore") {
      const loreRows = (loreChecklist.rows || []).filter(
        (row) => !row.kind || row.kind === "lore"
      );
      const loreLabel = t("checklist.lore", "Lore (check list)");
      for (const item of modules) {
        if (item.module.virtual) continue;
        const kind = moduleLoreKind(item, analysis.menu);
        if (!kind) continue;
        const value = roundReward(loreRowValue(loreRows, kind));
        if (!value) continue;
        totalMin -= item.min;
        totalMax -= item.max;
        localizationMin -= item.locMin;
        localizationMax -= item.locMax;
        item.rows = [
          {
            rule: {
              id: `checklist-lore-${kind}`,
              sections: [loreLabel],
              reward: { variants: [{ unit: "flat", min: value, max: value }] },
              localization: { variants: [{ unit: "flat", min: value, max: value }] }
            },
            key: "checklist-lore",
            quantity: 1,
            reward: { min: value, max: value },
            localization: { min: value, max: value }
          }
        ];
        item.min = value;
        item.max = value;
        item.locMin = value;
        item.locMax = value;
        item.checklist = true;
        totalMin += value;
        totalMax += value;
        localizationMin += value;
        localizationMax += value;
      }
    }

    let mixedMin = 0;
    let mixedMax = 0;
    let anyTranslation = false;
    for (const item of modules) {
      const translation = state.translation[item.module.key] === true;
      if (translation) anyTranslation = true;
      mixedMin += translation ? item.locMin : item.min;
      mixedMax += translation ? item.locMax : item.max;
    }

    return {
      analysis,
      modules,
      totalMin: roundReward(totalMin),
      totalMax: roundReward(totalMax),
      localizationMin: roundReward(localizationMin),
      localizationMax: roundReward(localizationMax),
      mixedMin: roundReward(mixedMin),
      mixedMax: roundReward(mixedMax),
      anyTranslation,
      warnings,
      baselineAt: baseline.at
    };
  }

  function candidatesFor(menu) {
    const menus = (state.data && state.data.menus) || {};
    const list = menus[translateMenu(menu)] || [];
    return list.map(([category, subcategory]) => ({
      category: normalise(category),
      subcategory: normalise(subcategory)
    }));
  }

  function ruleMatchesMenu(rule, candidates) {
    if (!candidates.length) return false;
    const categories = (rule.categories || []).map(normalise);
    const subcategories = (rule.subcategories || []).map(normalise).filter(Boolean);
    return candidates.some((candidate) => {
      if (!categories.includes(candidate.category)) return false;
      if (!subcategories.length) return true;
      return subcategories.some(
        (subcategory) =>
          subcategory === candidate.subcategory ||
          subcategory.includes(candidate.subcategory) ||
          candidate.subcategory.includes(subcategory)
      );
    });
  }

  function findRulesForModule(module, candidates, allModules) {
    const titleMatches = [];
    const headingMatches = [];
    const moduleTitle = module.titleEn || module.title;
    const otherTitles = (allModules || []).filter((item) => item.key !== module.key);

    const rules = (state.data && state.data.content) || [];
    for (const rule of rules) {
      if (!ruleMatchesMenu(rule, candidates)) continue;
      if (textMatchesSection(moduleTitle, rule.sections)) {
        titleMatches.push(rule);
        continue;
      }
      if (!module.headings.length) continue;
      if (!textMatchesSection(module.headings.join("\n"), rule.sections)) continue;
      // Do not pull a rule from a sub-heading if that section is actually a
      // separate module on the page (e.g. "Voice-Over" inside "Mentions").
      const belongsToOtherModule = (rule.sections || []).some((section) =>
        otherTitles.some((item) => textMatchesSection(item.titleEn || item.title, [section]))
      );
      if (!belongsToOtherModule) headingMatches.push(rule);
    }

    const result = [];
    const seen = new Set();
    for (const rule of [...titleMatches, ...headingMatches]) {
      if (seen.has(rule.id)) continue;
      seen.add(rule.id);
      result.push(rule);
    }
    // A place Overview is one module-level unit.  Returning the per-section
    // "Related Items" rule together with it would pay the same rows twice.
    const definitionCandidates = (candidates || []).some(
      (candidate) => candidate.category === "teyvat dictionary"
    );
    if (
      definitionCandidates &&
      Array.isArray(module.subsections) &&
      usesLocationOverviewRate(module)
    ) {
      return [locationOverviewRule()];
    }
    return result.map((rule) =>
      rule.id === "2.2-r104" && usesLocationOverviewRate(module)
        ? locationOverviewRule()
        : rule
    );
  }

  // ------------------------------------------------------------------ //
  // Audit page: compare the published revision with the pending one
  // ------------------------------------------------------------------ //

  async function fetchApi(path, lang) {
    const url = path.startsWith("http")
      ? path
      : `https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/${path}`;
    // Content-script fetch keeps the page origin and cookies; the HoYoWiki API
    // allows https://wiki.hoyolab.com and returns the same JSON as the site.
    const response = await fetch(url, {
      credentials: "include",
      headers: {
        accept: "application/json, text/plain, */*",
        "x-rpc-language": lang || "en-us",
        "x-rpc-wiki_app": "genshin"
      }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (payload && payload.retcode !== 0) {
      throw new Error(payload.message || `retcode ${payload.retcode}`);
    }
    return payload ? payload.data : null;
  }

  async function loadAuditData(audit) {
    if (!audit || !audit.auditId) throw new Error("Не удалось определить audit_content_id из URL.");
    const lang = encodeURIComponent(audit.lang || "en-us");
    const newData = await fetchApi(
      `get_audit_content?lang=${lang}&audit_content_id=${audit.auditId}`,
      audit.lang
    );
    const newPage = (newData && newData.page) || null;
    const entryId = audit.entryId || (newPage && newPage.id) || "";
    if (!entryId) throw new Error("В данных аудита нет entry_page_id.");
    const [oldData, scoreData] = await Promise.all([
      fetchApi(`entry_page_v2?entry_page_id=${entryId}&lang=${lang}`, audit.lang),
      fetchApi(`score/default_module_score?lang=${lang}&entry_page_id=${entryId}`, audit.lang)
    ]);
    state.auditData = {
      auditId: audit.auditId,
      entryId,
      lang: audit.lang,
      newPage,
      oldPage: (oldData && oldData.page) || null,
      audit: newData || null,
      scores: (scoreData && scoreData.scores) || []
    };
    return state.auditData;
  }

  function parseComponentData(component) {
    if (!component || !component.data) return null;
    try {
      return JSON.parse(component.data);
    } catch (_) {
      return null;
    }
  }

  function htmlUnits(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const blocks = [...doc.querySelectorAll("p, h1, h2, h3, h4, li, td, th, div")]
      .filter((element) => !element.querySelector("p, h1, h2, h3, h4, li, td, th, div"))
      .map((element) => (element.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const media = mediaEntriesInElement(doc);
    return {
      text: (doc.body.textContent || "").replace(/\s+/g, " ").trim(),
      mediaRich: media.rich,
      mediaLink: media.link,
      blocks,
      images: [...doc.querySelectorAll("img")]
        .map((image) => image.getAttribute("src"))
        .filter(Boolean),
      entries: [...doc.querySelectorAll("custom-entry")].map((entry) => ({
        name: entry.getAttribute("name") || "",
        amount: entry.getAttribute("amount") || "",
        epid: entry.getAttribute("epid") || ""
      })),
      headings: [...doc.querySelectorAll("h1,h2,h3,h4")]
        .map((heading) => (heading.textContent || "").trim())
        .filter(Boolean),
      links: [...doc.querySelectorAll("a[href]")]
        .map((link) => link.getAttribute("href"))
        .filter((href) => href && !href.startsWith("#")),
      videos: [...doc.querySelectorAll("iframe[src], video[src]")]
        .map((node) => node.getAttribute("src"))
        .filter(Boolean),
      tables: doc.querySelectorAll("table").length,
      linkedTables: linkedTableCount(doc),
      linkedRows: linkedRowCount(doc),
      rows: doc.querySelectorAll("tr").length,
      dataRows: tableDataRows(doc),
      mentionRows: countMentionRowsInDoc(doc)
    };
  }

  function htmlSections(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const headings = [...doc.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) =>
        !heading.closest(
          "table, custom-post, figure, li, [class*='media'], [class*='video'], [class*='post']"
        )
    );
    const sections = [];
    const occurrences = new Map();
    for (const heading of headings) {
      const title = (heading.textContent || "").trim();
      if (!title) continue;
      const nodes = [];
      let node = heading;
      while (node) {
        nodes.push(node);
        node = node.nextSibling;
        if (node && node.nodeType === 1 && /^H[1-4]$/.test(node.tagName)) break;
      }
      const holder = doc.createElement("div");
      for (const part of nodes) holder.appendChild(part.cloneNode(true));
      const units = htmlUnits(holder.innerHTML);
      const titleNorm = normalise(title);
      const occurrence = occurrences.get(titleNorm) || 0;
      occurrences.set(titleNorm, occurrence + 1);
      sections.push({
        title,
        titleEn: translateModule(title),
        occurrence,
        ...units,
        items: [],
        textLen: units.text.length
      });
    }
    return sections;
  }

  function emptyContent() {
    return {
      text: "",
      images: [],
      imageCount: 0,
      videoCount: 0,
      entries: [],
      headings: [],
      links: [],
      videos: [],
      items: [],
      blocks: [],
      sections: [],
      tables: 0,
      linkedTables: 0,
      linkedRows: 0,
      rows: 0,
      dataRows: 0,
      mentionRows: 0,
      additionalEntries: 0,
      mediaRich: 0,
      mediaLink: 0,
      rawLength: 0
    };
  }

  function moduleKind(module) {
    const ids = (module.components || []).map((component) => component.component_id);
    if (ids.includes("gallery_character")) return "gallery";
    if (ids.includes("baseInfo")) return "base";
    if (ids.includes("timeline")) return "timeline";
    if (ids.includes("customize")) return "custom";
    if (ids.includes("voice") || ids.includes("story") || ids.includes("textual_research")) return "list";
    return "list";
  }

  function extractContent(module) {
    const content = emptyContent();
    if (!module) return content;
    const textParts = [];
    for (const component of module.components || []) {
      const payload = parseComponentData(component);
      content.rawLength += (component.data || "").length;
      if (!payload) continue;

      if (component.component_id === "gallery_character") {
        for (const item of payload.list || []) {
          const entry = {
            key: item.key || "",
            img: item.img || "",
            desc: plainText(item.imgDesc)
          };
          content.items.push(entry);
          if (entry.img) content.images.push(entry.img);
          if (entry.desc) {
            textParts.push(entry.desc);
            content.blocks.push(entry.desc);
          }
        }
        continue;
      }

      if (component.component_id === "baseInfo") {
        for (const item of payload.list || []) {
          content.items.push({
            key: item.key || "",
            value: JSON.stringify(item.value || "")
          });
          const valueText = (item.value || [])
            .map((value) => String(value).replace(/<[^>]*>/g, " "))
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          if (valueText) {
            textParts.push(valueText);
            content.blocks.push(valueText);
          }
        }
        continue;
      }

      if (component.component_id === "video_collection") {
        // The video module stores one group per section (Cameo, Animation, …)
        // and several videos inside each group.  Count every video URL, not
        // the group and not only the iframes the page happens to render.
        for (const group of (payload.list || [])) {
          for (const video of (group && group.videos) || []) {
            const url = String((video && (video.url || video.src)) || "").trim();
            if (url) content.videos.push(url);
          }
        }
        continue;
      }

      if (typeof payload.data === "string" && payload.data) {
        const units = htmlUnits(payload.data);
        content.images.push(...units.images);
        content.entries.push(...units.entries);
        content.headings.push(...units.headings);
        content.links.push(...units.links);
        content.videos.push(...units.videos);
        content.blocks.push(...units.blocks);
        content.sections.push(...htmlSections(payload.data));
        content.tables += units.tables;
        content.linkedTables += units.linkedTables || 0;
        content.linkedRows += units.linkedRows || 0;
        content.rows += units.rows;
        content.dataRows += units.dataRows || 0;
        content.mediaRich += units.mediaRich || 0;
        content.mediaLink += units.mediaLink || 0;
        if (/mention|упоминан/i.test(module.name || "")) {
          content.mentionRows += units.mentionRows;
        }
        if (units.text) textParts.push(units.text);
        continue;
      }

      if (Array.isArray(payload.list)) {
        if (component.component_id === "textual_research") {
          content.additionalEntries = payload.list.length;
          // Compare visible text only: re-uploaded images and <p>/<br>
          // formatting are not content changes.
          for (const item of payload.list) {
            const title = plainText(item.title || item.name || "");
            const desc = plainText(item.desc || item.text || item.content || "");
            content.items.push({ key: title, value: desc });
            if (title) textParts.push(title);
            if (desc) {
              textParts.push(desc);
              content.blocks.push(desc);
            }
          }
          continue;
        }
        for (const item of payload.list) {
          content.items.push({ key: item.key || "", value: JSON.stringify(item) });
          if (item.text) textParts.push(String(item.text));
          if (item.content) textParts.push(String(item.content));
        }
      }
    }
    content.imageCount = content.images.length;
    content.videoCount = content.videos.length;
    content.text = textParts.join(" ").replace(/\s+/g, " ").trim();
    content.textLen = content.text.length;
    return content;
  }

  function keyedDiff(oldItems, newItems, keyFn) {
    const oldMap = new Map(oldItems.map((item) => [keyFn(item), item]));
    const newMap = new Map(newItems.map((item) => [keyFn(item), item]));
    const added = [];
    const removed = [];
    for (const [key, item] of newMap) {
      if (!oldMap.has(key)) added.push(item);
    }
    for (const [key, item] of oldMap) {
      if (!newMap.has(key)) removed.push(item);
    }
    return { added, removed };
  }

  function diffUnits(oldContent, newContent, kind) {
    if (!oldContent) oldContent = emptyContent();
    if (!newContent) newContent = emptyContent();
    const images =
      kind === "gallery"
        ? { added: [], removed: [] }
        : keyedDiff(oldContent.images || [], newContent.images || [], (value) => value);
    const optionCount = (content, key) =>
      content && content[key] != null ? Number(content[key]) : 0;
    const addedImages =
      kind === "gallery"
        ? Math.max(
            0,
            optionCount(newContent, "imageCount") - optionCount(oldContent, "imageCount")
          )
        : Math.max(
            images.added.length,
            Math.max(
              0,
              optionCount(newContent, "imageCount") - optionCount(oldContent, "imageCount")
            )
          );
    const entries = keyedDiff(
      oldContent.entries || [],
      newContent.entries || [],
      (entry) => `${entry.name}|${entry.epid}`
    );
    const items =
      kind === "gallery"
        ? keyedDiff(
            oldContent.items || [],
            newContent.items || [],
            (item) => `${item.key}|${item.desc || ""}`
          )
        : keyedDiff(
            oldContent.items || [],
            newContent.items || [],
            (item) => `${item.key}|${item.img || ""}|${item.value || ""}`
          );
    const headings = keyedDiff(oldContent.headings || [], newContent.headings || [], (value) => value);
    const blocks = keyedDiff(oldContent.blocks || [], newContent.blocks || [], (value) => value);
    const addedSentences = blocks.added;
    const removedSentences = blocks.removed;
    const addedTextChars = addedSentences.reduce((sum, block) => sum + String(block).length, 0);
    const removedTextChars = removedSentences.reduce((sum, block) => sum + String(block).length, 0);
    const addedRows = Math.max(0, newContent.rows - oldContent.rows);
    const addedTables = Math.max(0, newContent.tables - oldContent.tables);
    const addedLinkedTables = Math.max(
      0,
      (newContent.linkedTables != null ? Number(newContent.linkedTables) : 0) -
        (oldContent.linkedTables != null ? Number(oldContent.linkedTables) : 0)
    );
    const addedLinkedRows = Math.max(
      0,
      (newContent.linkedRows != null ? Number(newContent.linkedRows) : 0) -
        (oldContent.linkedRows != null ? Number(oldContent.linkedRows) : 0)
    );
    // Data rows exclude table headers exactly when the header is recognised.
    const addedDataRows = Math.max(
      0,
      (newContent.dataRows != null && oldContent.dataRows != null
        ? newContent.dataRows - oldContent.dataRows
        : addedRows - addedTables)
    );
    const addedVideos = Math.max(
      keyedDiff(oldContent.videos || [], newContent.videos || [], (value) => value).added.length,
      Math.max(
        0,
        optionCount(newContent, "videoCount") - optionCount(oldContent, "videoCount")
      )
    );

    const oldEmpty =
      !oldContent.text &&
      !(oldContent.images || []).length &&
      !(oldContent.entries || []).length &&
      !(oldContent.items || []).length &&
      !(oldContent.headings || []).length &&
      !(oldContent.videos || []).length;
    const newEmpty =
      !newContent.text &&
      !(newContent.images || []).length &&
      !(newContent.entries || []).length &&
      !(newContent.items || []).length &&
      !(newContent.headings || []).length &&
      !(newContent.videos || []).length;

    const numericRemoved = (oldContent.blocks || []).filter((block) =>
      /^\d+([.,]\d+)?$/.test(String(block).trim())
    ).length;
    const netEntries = Math.max(0, entries.added.length - numericRemoved);

    let volume = 0;
    if (kind === "gallery") {
      volume = Math.max(items.added.length, addedImages);
    } else if (kind === "base") {
      volume = items.added.length || items.removed.length || oldContent.text !== newContent.text ? 0.5 : 0;
    } else if (kind === "timeline") {
      volume = headings.added.length + addedTextChars / 200;
    } else if (kind === "custom") {
      volume =
        netEntries +
        images.added.length +
        addedVideos +
        addedTables +
        addedRows * 0.2 +
        addedTextChars / 200 +
        headings.added.length * 0.5;
    } else {
      volume =
        items.added.length + addedVideos + addedTextChars / 200 + headings.added.length;
    }

    const removedVolume =
      images.removed.length +
      Math.max(0, entries.removed.length - numericRemoved) +
      items.removed.length +
      Math.max(0, oldContent.rows - newContent.rows) * 0.2 +
      removedTextChars / 200;

    const changedText =
      normalise(oldContent.text) !== normalise(newContent.text) ||
      blocks.added.length > 0 ||
      blocks.removed.length > 0;
    const technicalOnly =
      !oldEmpty &&
      !newEmpty &&
      volume < 0.01 &&
      removedVolume < 0.01 &&
      (oldContent.rawLength !== newContent.rawLength || changedText === false);

    return {
      kind,
      oldContent,
      newContent,
      images,
      addedImages,
      entries,
      items,
      headings,
      blocks,
      addedSentences,
      removedSentences,
      addedTextChars,
      removedTextChars,
      addedRows,
      addedDataRows,
      addedTables,
      addedLinkedTables,
      addedLinkedRows,
      addedVideos,
      oldEmpty,
      newEmpty,
      changedText,
      technicalOnly,
      volume,
      removedVolume
    };
  }

  function hasAnyDelta(delta) {
    if (!delta) return false;
    return Boolean(
      delta.volume > 0 ||
        delta.removedVolume > 0 ||
        delta.changedText ||
        delta.addedTextChars > 0 ||
        (delta.images && (delta.images.added.length || delta.images.removed.length)) ||
        (delta.entries && (delta.entries.added.length || delta.entries.removed.length)) ||
        (delta.items && (delta.items.added.length || delta.items.removed.length)) ||
        (delta.headings && (delta.headings.added.length || delta.headings.removed.length)) ||
        delta.addedTables > 0 ||
        delta.addedRows > 0 ||
        (delta.oldContent &&
          delta.newContent &&
          (delta.oldContent.rawLength || 0) !== (delta.newContent.rawLength || 0))
    );
  }

  // A small correction: up to two links/rows were added to an existing
  // module, without new tables, images, videos or headings.  Such an edit is
  // worth a flat 10 even when the table itself is large.
  function isSmallEditDelta(delta, oldContent) {
    if (!delta || !oldContent) return false;
    const existedBefore = Boolean(
      oldContent.text ||
        (oldContent.entries || []).length ||
        (oldContent.items || []).length ||
        (oldContent.tables || 0) > 0 ||
        (oldContent.images || []).length > 0
    );
    if (!existedBefore) return false;
    const addedImages = ((delta.images && delta.images.added) || []).length;
    const addedEntries = ((delta.entries && delta.entries.added) || []).length;
    const addedItems = ((delta.items && delta.items.added) || []).length;
    const addedBlocks = ((delta.blocks && delta.blocks.added) || []).length;
    const addedHeadings = ((delta.headings && delta.headings.added) || []).length;
    if (addedImages || delta.addedVideos > 0 || delta.addedTables > 0) return false;
    if (addedHeadings || delta.addedRows > 2) return false;
    if (addedEntries + addedItems > 2) return false;
    if (addedBlocks > 6) return false;
    return delta.volume > 0 || addedBlocks > 0 || delta.addedRows > 0;
  }

  function isLinkModuleTitle(module) {
    return /mentions?|related items|links?|упоминан|связанные предметы|ссылки/i.test(
      String((module && (module.titleEn || module.title)) || "").trim()
    );
  }

  function sectionKey(section) {
    return `${normalise(section.titleEn || section.title)}#${section.occurrence || 0}`;
  }

  function diffContent(oldContent, newContent, kind) {
    const base = diffUnits(oldContent, newContent, kind);
    const oldSections = oldContent.sections || [];
    const newSections = newContent.sections || [];
    const oldMap = new Map(oldSections.map((section) => [sectionKey(section), section]));
    const sectionDiffs = [];
    for (const section of newSections) {
      const key = sectionKey(section);
      const previous = oldMap.get(key) || null;
      oldMap.delete(key);
      const diff = diffUnits(previous || emptyContent(), section, "custom");
      diff.title = section.title;
      diff.titleEn = section.titleEn;
      diff.oldSection = previous;
      diff.newSection = section;
      sectionDiffs.push(diff);
    }
    for (const section of oldMap.values()) {
      const diff = diffUnits(section, emptyContent(), "custom");
      diff.title = section.title;
      diff.titleEn = section.titleEn;
      diff.oldSection = section;
      diff.newSection = null;
      sectionDiffs.push(diff);
    }
    return { ...base, sections: sectionDiffs };
  }

  function moduleScoreConfig(config, type) {
    const defaults = (config && config.default_scores) || [];
    const item = defaults.find((score) => score.type === type);
    if (!item) return null;
    return {
      min: Number(item.min_score) || 0,
      max: Number(item.max_score) || 0,
      score: Number(item.score) || 0
    };
  }

  function chooseAuditType(delta, context) {
    const firstFill = Boolean(context && context.firstFill);
    if (delta.newEmpty) return "Non";
    const addedSomething =
      delta.volume > 0.01 ||
      delta.addedTextChars > 0 ||
      delta.addedRows > 0 ||
      delta.addedTables > 0 ||
      delta.addedVideos > 0 ||
      (delta.images && delta.images.added.length) ||
      (delta.entries && delta.entries.added.length) ||
      (delta.items && delta.items.added.length) ||
      (delta.headings && delta.headings.added.length) ||
      (delta.blocks && delta.blocks.added.length);
    if (addedSomething) {
      // "First fill" only when the published article had no modules at all.
      // Adding content to an existing article — including an existing blank
      // module — is "content addition", not a first fill.
      return firstFill ? "FirstTimeEditing" : "AddNewContent";
    }
    // A module can gain rows/items while its text volume stays 0 (Loot,
    // Trophies).  Such changes are content additions, not "no changes".
    if (delta.removedVolume > 0.01 || delta.changedText) return "ErrorCorrection";
    if (delta.technicalOnly) return "Non";
    return "Non";
  }

  function sentenceList(text) {
    return String(text || "")
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);
  }

  function sentenceTokenSet(text) {
    return new Set((String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []));
  }

  function sentenceSimilarity(a, b) {
    const left = sentenceTokenSet(a);
    const right = sentenceTokenSet(b);
    if (!left.size || !right.size) return 0;
    let common = 0;
    for (const token of left) if (right.has(token)) common += 1;
    return common / Math.max(left.size, right.size);
  }

  function countWords(text) {
    return (String(text || "").match(/[\p{L}\p{N}]+/gu) || []).length;
  }

  // Added lore words for the author who writes lore before it reaches the
  // check list: new sentences minus the old sentences they rewrite.
  function addedLoreWords(delta) {
    if (!delta) return 0;
    const oldText = (delta.oldContent && delta.oldContent.text) || "";
    const newText = (delta.newContent && delta.newContent.text) || "";
    const oldSentences = sentenceList(oldText);
    const oldSet = new Set(oldSentences);
    const added = sentenceList(newText).filter((sentence) => !oldSet.has(sentence));
    let words = countWords(added.join(" "));
    let overlap = 0;
    for (const oldSentence of oldSentences) {
      let best = 0;
      for (const addedSentence of added) {
        const similarity = sentenceSimilarity(oldSentence, addedSentence);
        if (similarity > best) best = similarity;
      }
      // 0.6–0.95: a rewritten sentence.  ≥0.95: punctuation-only change.
      if (best > 0.6 && best < 0.95) {
        overlap += countWords(oldSentence);
      }
    }
    return Math.max(0, words - overlap);
  }

  function suggestAuditScore(type, delta, config) {
    if (type === "Non") return 0;
    const bounds = moduleScoreConfig(config, type) || { min: 10, max: type === "FirstTimeEditing" ? 50 : 10 };
    if (!bounds || bounds.max <= 0) return 0;
    const min = Math.max(0, bounds.min);
    const max = Math.max(min, bounds.max);
    if (type === "FirstTimeEditing") return max;
    if (type === "ErrorCorrection") {
      return Math.min(max, Math.max(min, Math.round(min + (delta.removedVolume + (delta.changedText ? 1 : 0)) * 2)));
    }
    if (type === "UnpublishedContent") {
      const ratio = delta.volume > 0 ? Math.min(1, delta.volume / 10) : 0;
      return Math.round(min + (max - min) * ratio);
    }
    const units = Math.max(1, Math.ceil(delta.volume));
    return Math.max(min, Math.min(max, Math.round(min * units)));
  }

  function changedSectionCount(delta) {
    const sections = delta.sections || [];
    const changed = sections.filter(
      (section) =>
        section &&
        (section.volume > 0 ||
          section.addedTextChars > 0 ||
          section.addedTables > 0 ||
          (section.headings && (section.headings.added || []).length))
    ).length;
    if (changed) return changed;
    if (delta.headings && (delta.headings.added || []).length) {
      return delta.headings.added.length;
    }
    return delta.volume > 0 ? 1 : 0;
  }

  function sectionAddedUnits(delta, unit) {    switch (unit) {
      case "image":
        return delta && delta.addedImages != null
          ? delta.addedImages
          : delta.images.added.length;
      case "video":
        return delta.addedVideos;
      case "table":
        return delta.addedTables;
      case "tableRow":
        // Only rows that actually link somewhere are functional; words-only
        // header rows are not paid.
        if (delta.addedLinkedRows != null) return delta.addedLinkedRows;
        if (delta.addedLinkedTables != null) return delta.addedLinkedTables;
        return Math.max(delta.addedTables || 0, addedTableRows(delta));
      case "row":
        // Header rows are not paid, and only rows that look like column names
        // are treated as headers (see rowLooksLikeHeader).
        return delta.addedDataRows != null
          ? delta.addedDataRows
          : Math.max(0, delta.addedRows - (delta.addedTables || 0));
      case "gif":
        return 0;
      case "section":
        return changedSectionCount(delta);
      case "mediaInfo":
        return delta.entries.added.length + delta.images.added.length + delta.addedSentences.length;
      case "mention":
        return Math.max(
          0,
          (delta.newContent.mentionRows || 0) - (delta.oldContent.mentionRows || 0)
        );
      case "relationship":
        // A relationship is a table row.  Inline wiki links (mentions) inside
        // an existing row must not be counted as new relationships.
        return relationshipAddedUnits(delta);
      case "item":
      case "quest":
      case "achievement":
      case "character":
        return delta.volume > 0
          ? Math.max(1, delta.entries.added.length + delta.items.added.length)
          : 0;
      case "module":
        if (
          delta.newContent.additionalEntries != null ||
          delta.oldContent.additionalEntries != null
        ) {
          return Math.max(
            0,
            (delta.newContent.additionalEntries || 0) -
              (delta.oldContent.additionalEntries || 0)
          );
        }
        return delta.volume > 0 ? 1 : 0;
      case "flat":
        return delta.volume > 0 ? 1 : 0;
      default:
        return delta.volume > 0 ? 1 : 0;
    }
  }

  // New table rows added since the previous version.  The row count is the
  // reliable signal: a sentence or a wiki link typed inside an existing row
  // does not add a row.
  function addedTableRows(delta) {
    if (!delta) return 0;
    const direct = Number(delta.addedDataRows);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const rows = Math.max(0, Number(delta.addedRows) || 0);
    const tables = Math.max(0, Number(delta.addedTables) || 0);
    return Math.max(0, rows - tables);
  }

  function relationshipAddedUnits(delta) {
    if (!delta) return 0;
    const rows = addedTableRows(delta);
    if (rows > 0) return rows;
    const oldTables = (delta.oldContent && delta.oldContent.tables) || 0;
    const newTables = (delta.newContent && delta.newContent.tables) || 0;
    // List-style relationships (no table) still count added list items.
    if (!oldTables && !newTables) {
      return delta.volume > 0
        ? Math.max(1, delta.entries.added.length + delta.items.added.length)
        : 0;
    }
    return 0;
  }

  // NPC Additional Information pays 20 for localization per record even though
  // the sheet leaves the localization column empty.
  function npcAdditionalLocalizationRate(rule) {
    if (!rule) return 0;
    const cats = (rule.categories || []).map((value) => String(value).toLowerCase());
    const subs = (rule.subcategories || []).map((value) => String(value).toLowerCase());
    const sections = (rule.sections || []).map((value) => String(value).toLowerCase());
    if (!cats.includes("characters") || !subs.includes("npc")) return 0;
    if (!sections.some((value) => value.includes("additional information"))) return 0;
    return 20;
  }

  // An already filled table section that only got text (a sentence or a wiki
  // link inside a row) is a content edit, worth 10, capped by the first fill.
  function textEditAmounts(rules, baseContent) {
    const firstFill = sectionFirstFillAmounts(rules, baseContent);
    const original = Math.min(10, firstFill.original || 10);
    const localization = Math.max(
      0,
      Math.min(original, firstFill.localization || original)
    );
    return { original, localization };
  }

  function structuredSectionBase(content) {
    if (!content) return false;
    return Boolean(
      (content.rows || 0) > 0 ||
        (content.tables || 0) > 0 ||
        (content.dataRows || 0) > 0
    );
  }

  // Localization never pays more than the original reward for the same row.
  function clampLocalization(localization, reward) {
    if (!localization || !reward) return localization;
    return {
      min: Math.min(Number(localization.min) || 0, Number(reward.min) || 0),
      max: Math.min(Number(localization.max) || 0, Number(reward.max) || 0)
    };
  }

  // The number of changed units inside an existing section (achievements,
  // rows, entries, images…).  Used instead of a flat "whole section" rate.
  // A new table, row, image or video is new content.  Text corrections inside
  // an existing row or paragraph are fixes, not new content.
  function deltaAddsNewStructure(delta) {
    if (!delta) return false;
    if ((delta.addedRows || 0) > 0) return true;
    if (addedTableRows(delta) > 0) return true;
    if ((delta.addedTables || 0) > 0) return true;
    if ((delta.addedVideos || 0) > 0) return true;
    if (((delta.images && delta.images.added) || []).length > 0) return true;
    if (((delta.items && delta.items.added) || []).length > 0) return true;
    if (((delta.headings && delta.headings.added) || []).length > 0) return true;
    return false;
  }

  // A new record in Additional Information / Description.
  function deltaAddsRecords(delta) {
    if (!delta || !delta.newContent || !delta.oldContent) return false;
    const count = (content) =>
      content.additionalEntries != null
        ? content.additionalEntries
        : (content.items || []).length;
    return count(delta.newContent) > count(delta.oldContent);
  }

  // After a rejected article is imported for fixing, moderator corrections are
  // not rewarded.  Only genuinely new rows, tables, sections, records, images
  // or modules are.
  function correctionOnlyModule(baseContent, delta) {
    return Boolean(
      state.draftPreImport &&
        contentHasData(baseContent) &&
        !deltaAddsNewStructure(delta) &&
        !deltaAddsRecords(delta)
    );
  }

  function sectionChangeUnits(delta) {
    if (!delta) return 0;
    const addedRows =
      delta.addedDataRows != null ? delta.addedDataRows : delta.addedRows || 0;
    const units = Math.max(
      addedRows,
      (delta.entries && delta.entries.added.length) || 0,
      (delta.items && delta.items.added.length) || 0,
      (delta.images && delta.images.added.length) || 0,
      delta.addedTables || 0
    );
    if (units > 0) return units;
    return delta.volume > 0.01 || delta.addedTextChars > 0 ? 1 : 0;
  }

  function existingAchievementRule(subsection) {
    return {
      id: `existing-achievements-${subsection.key}`,
      sections: ["Achievements"],
      reward: { variants: [{ unit: "achievement", min: 10, max: 10 }] },
      localization: { variants: [{ unit: "achievement", min: 5, max: 5 }] }
    };
  }

  function contentUnitCount(content) {
    if (!content) return 0;
    const structural = Math.max(
      content.dataRows || 0,
      (content.entries || []).length,
      (content.items || []).length
    );
    if (structural > 0) return structural;
    return Math.max(
      content.rows || 0,
      (content.images || []).length,
      (content.blocks || []).length
    );
  }

  // Reward for filling the whole section from scratch.  A change to an
  // already filled section cannot exceed this amount.
  function sectionFirstFillAmounts(rules, baseContent) {
    const content = baseContent || emptyContent();
    const delta = diffUnits(emptyContent(), content, "custom");
    let original = 0;
    let localization = 0;
    for (const rule of rules || []) {
      const variant = ((rule.reward || {}).variants || [])[0];
      if (!variant) continue;
      let units = sectionAddedUnits(delta, variant.unit);
      if (
        !units &&
        /^(achievement|item|quest|relationship|character|section|flat|module)$/i.test(
          variant.unit
        )
      ) {
        units = contentUnitCount(content) || 1;
      }
      if (!units) continue;
      original += variant.min * units;
      const locVariant = ((rule.localization || {}).variants || [])[0];
      localization +=
        (locVariant ? locVariant.min : npcAdditionalLocalizationRate(rule) || variant.min) *
        units;
    }
    if (!original) {
      const units = contentUnitCount(content);
      original = units * 10;
      localization = units * 5;
    }
    return { original, localization };
  }

  function suggestSectionScore(delta, rules, config) {
    if (delta.volume <= 0 && !delta.addedTextChars) return 0;
    let total = 0;
    for (const rule of rules) {
      const payload = rule.reward || {};
      const variant = (payload.variants || [])[0];
      const unit = variant ? variant.unit : payload.tiers && payload.tiers.length ? "flat" : "flat";
      const units = sectionAddedUnits(delta, unit);
      if (!units) continue;
      if (payload.tiers && payload.tiers.length) {
        const index = Math.min(units - 1, payload.tiers.length - 1);
        total += payload.tiers[Math.max(0, index)];
      } else if (variant) {
        total += variant.min * units;
      }
    }
    if (!total) {
      // A section that has no explicit rate is worth a flat 10.  Using the
      // module limit minimum here would inflate one small section to 380.
      total = 10;
    }
    return total;
  }

  // Localization for one section, computed from the localization column of the
  // same rules.  A flat localization rate is paid once per section and is not
  // multiplied by rows.  Rules without a localization column mirror the
  // original reward, so localization is always visible.
  function suggestSectionLocalization(delta, rules, score) {
    if (delta.volume <= 0 && !delta.addedTextChars) return 0;
    let total = 0;
    for (const rule of rules) {
      const reward = rule.reward || {};
      const variant = (reward.variants || [])[0];
      const unit = variant ? variant.unit : "flat";
      const units = sectionAddedUnits(delta, unit);
      if (!units) continue;
      const loc = rule.localization;
      if (!loc) {
        // NPC Additional Information keeps its 20 per record localization.
        const npcRate = npcAdditionalLocalizationRate(rule);
        if (npcRate) {
          total += npcRate * units;
          continue;
        }
        // No localization rate: localization equals the original for the rule.
        if (reward.tiers && reward.tiers.length) {
          const index = Math.min(units - 1, reward.tiers.length - 1);
          total += reward.tiers[Math.max(0, index)];
        } else if (variant) {
          total += variant.min * units;
        }
        continue;
      }
      const locVariant = (loc.variants || [])[0];
      if (loc.tiers && loc.tiers.length) {
        const index = Math.min(units - 1, loc.tiers.length - 1);
        total += loc.tiers[Math.max(0, index)];
      } else if (locVariant) {
        total += (locVariant.unit === "flat" ? 1 : units) * locVariant.min;
      }
    }
    // The section was paid by the module minimum, not by a rate: mirror it.
    if (!total && score > 0) return score;
    return total;
  }

  function auditModuleName(module, config) {
    return (
      (module && module.name) ||
      (config && config.module_name) ||
      (module && module.id === "0"
        ? "Abstract"
        : t("audit.module", "Модуль"))
    );
  }

  function computeAuditRows() {
    const data = state.auditData;
    if (!data) return null;
    const oldPage = data.oldPage || { modules: [], desc: "", version: "0" };
    const newPage = data.newPage || { modules: [], desc: "", version: "0" };
    const scoreConfig = data.scores || [];
    const menu = translateMenu(newPage.menu_name || oldPage.menu_name || "");
    const candidates = candidatesFor(menu);
    const oldModules = new Map((oldPage.modules || []).map((module) => [String(module.id), module]));
    const newModules = new Map((newPage.modules || []).map((module) => [String(module.id), module]));

    const ids = new Set([
      ...newModules.keys(),
      ...oldModules.keys(),
      ...scoreConfig.map((item) => String(item.module_id))
    ]);

    const rows = [];
    const warnings = [];
    for (const [id, newModule] of newModules) {
      const items = htmlTableColumnWarnings(newModule, oldModules.get(id));
      if (!items.length) continue;
      const label = newModule && newModule.name ? `${newModule.name}: ` : "";
      warnings.push(label + tableColumnsWarningText(items));
    }
    const firstFill = !oldPage.modules || !oldPage.modules.length || String(oldPage.version) === "0";
    const checklist = checklistScope(checklistFor(data.entryId));
    const questDialogue =
      checklist && checklist.kind === "quest"
        ? roundReward(checklistTotal(checklist.rows, "dialogue"))
        : 0;
    if (!newPage.modules || !newPage.modules.length) {
      warnings.push(
        t(
          "audit.newMissing",
          "Новая версия страницы не загрузилась или не содержит модулей."
        )
      );
    }
    if (!oldPage.modules || !oldPage.modules.length || String(oldPage.version) === "0") {
      warnings.push(
        t(
          "audit.oldMissing",
          "Опубликованная версия пуста: весь контент считается первичным заполнением."
        )
      );
    }

    for (const id of ids) {
      const oldModule = oldModules.get(id) || null;
      const newModule = newModules.get(id) || null;
      const config = scoreConfig.find((item) => String(item.module_id) === id) || null;
      const kind = moduleKind(newModule || oldModule || { components: [] });

      const oldContent = firstFill
        ? emptyContent()
        : id === "0"
          ? {
              ...emptyContent(),
              text: String(oldPage.desc || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
              rawLength: String(oldPage.desc || "").length
            }
          : extractContent(oldModule);
      const newContent = id === "0"
        ? {
            ...emptyContent(),
            text: String(newPage.desc || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
            rawLength: String(newPage.desc || "").length
          }
        : extractContent(newModule);
      oldContent.textLen = oldContent.text.length;
      newContent.textLen = newContent.text.length;

      const delta = diffContent(oldContent, newContent, id === "0" ? "list" : kind);
      const moduleName = auditModuleName(newModule || oldModule, config);
      const overviewPseudo = {
        key: `audit-${id}`,
        title: moduleName,
        titleEn: translateModule(moduleName),
        headings: newContent.headings || [],
        headingCount: (newContent.headings || []).length,
        tables: newContent.tables,
        linkedTables: newContent.linkedTables,
        linkedRows: newContent.linkedRows,
        textLength: newContent.textLen,
        mediaRich: newContent.mediaRich,
        mediaLink: newContent.mediaLink,
        dataRows: newContent.dataRows,
        rows: newContent.rows,
        subsections: (delta.sections || []).map((section) => ({
          title: section.title,
          titleEn: section.titleEn,
          tables: (section.newContent && section.newContent.tables) || 0,
          linkedTables: (section.newContent && section.newContent.linkedTables) || 0,
          linkedRows: (section.newContent && section.newContent.linkedRows) || 0
        }))
      };
      // A place Overview is paid per functional row for the whole module, not
      // per section heading: do not build section rows for it.
      const placeOverview =
        isOverviewLikeModule(overviewPseudo, menu) &&
        usesLocationOverviewRate(overviewPseudo, menu);
      const sectionRows = [];
      for (const sectionDelta of delta.sections || []) {
        if (placeOverview) break;
        const pseudo = {
          title: sectionDelta.title,
          titleEn:
            sectionDelta.titleEn || translateModule(sectionDelta.title || ""),
          headings: [sectionDelta.title],
          images: sectionDelta.newContent.images.length,
          tables: sectionDelta.newContent.tables,
          rows: sectionDelta.newContent.rows,
          listItems: sectionDelta.newContent.items.length
        };
        const existingSection = contentHasData(sectionDelta.oldSection);
        const achievementSection = /achievement|достижени/i.test(
          sectionDelta.titleEn || sectionDelta.title || ""
        );
        const rules = findRulesForModule(pseudo, candidates, []);
        if (existingSection && achievementSection) {
          const added = sectionChangeUnits(sectionDelta);
          if (added > 0) {
            const rule = existingAchievementRule({
              key: normalise(sectionDelta.title || "")
            });
            const firstFillAmounts = sectionFirstFillAmounts(
              rules,
              sectionDelta.oldSection
            );
            const maxUnits = firstFillAmounts.original
              ? Math.max(1, Math.floor(firstFillAmounts.original / 10))
              : added;
            const paidUnits = Math.min(added, maxUnits);
            sectionRows.push({
              title: sectionDelta.title,
              delta: sectionDelta,
              rules: [rule],
              score: paidUnits * 10,
              localization: paidUnits * 5
            });
          }
          continue;
        }
        if (menu === "Domain") {
          const title = String(sectionDelta.title || "");
          const titleEn = String(
            sectionDelta.titleEn || translateModule(title) || ""
          );
          const newSection = sectionDelta.newSection || {};
          const rows =
            Number(newSection.dataRows) || Number(newSection.rows) || 0;
          let score = null;
          let localization = null;
          // Pay per data row only when the section really has a table.  A
          // heading with text only (Recommended Elements, Trial Features)
          // keeps its flat rule amount instead of becoming 0.
          if (rows > 0 && (/^rewards?$/i.test(titleEn) || /^награды$/i.test(title))) {
            score = rows * 20;
            localization = rows * 10;
          } else if (
            rows > 0 &&
            (/^(trial features|trial description|monster list|trial characters|recommended elements?)$/i.test(
              titleEn
            ) ||
              /подробности испытани|список монстров|пробные персонажи|рекомендованные элементы/i.test(
                title
              ))
          ) {
            score = rows * 20;
            localization = rows * 10;
          } else if (
            /^(location|locations)$/i.test(titleEn) ||
            /^местоположение$/i.test(title)
          ) {
            score = 20;
            localization = 10;
          }
          if (score != null) {
            sectionRows.push({
              title,
              delta: sectionDelta,
              rules,
              score,
              localization
            });
            continue;
          }
        }
        if (!rules.length) continue;
        let sectionScore = suggestSectionScore(sectionDelta, rules, config);
        let sectionLocalization = suggestSectionLocalization(
          sectionDelta,
          rules,
          sectionScore
        );
        // Media entries may sit inside another section (image + date + text +
        // HoYoLab/YouTube link).  Count them by their format, not by the
        // section name.
        const isMediaSection =
          rules.some(isMediaRule) || /^(media|медиа)$/i.test(sectionDelta.title || "");
        if (isMediaSection) {
          const oldSection = sectionDelta.oldSection || {};
          const newSection = sectionDelta.newSection || {};
          const rich = Math.max(
            0,
            (Number(newSection.mediaRich) || 0) - (Number(oldSection.mediaRich) || 0)
          );
          const link = Math.max(
            0,
            (Number(newSection.mediaLink) || 0) - (Number(oldSection.mediaLink) || 0)
          );
          if (rich || link) {
            sectionScore = rich * 50 + link * 20;
            sectionLocalization = rich * 40 + link * 10;
          }
        }
        // A table section whose row count did not grow only received text
        // (a sentence or a wiki link inside an existing row).  That is a
        // content edit: 10, not a new relationship or section.
        if (
          existingSection &&
          !isMediaSection &&
          structuredSectionBase(sectionDelta.oldSection) &&
          !deltaAddsNewStructure(sectionDelta) &&
          hasAnyDelta(sectionDelta)
        ) {
          const textEdit = textEditAmounts(rules, sectionDelta.oldSection);
          sectionScore = textEdit.original;
          sectionLocalization = textEdit.localization;
        }
        if (sectionDelta.volume > 0 || sectionScore > 0 || sectionLocalization > 0) {
          sectionRows.push({
            title: sectionDelta.title,
            delta: sectionDelta,
            rules,
            score: sectionScore,
            localization: sectionLocalization
          });
        }
      }

      // Localization never pays more than the original for the same section.
      for (const section of sectionRows) {
        const score = Number(section.score) || 0;
        const localization = Number(section.localization) || 0;
        section.localization = score > 0 ? Math.min(localization, score) : 0;
      }
      if (placeOverview) sectionRows.length = 0;
      // Domain "Properties" often keeps "Trial Features"/"Trial Description"
      // headings inside table cells.  htmlSections skips those (to avoid media
      // card titles), but the Domain rules pay them 10 each.
      if (menu === "Domain" && /^(properties|details)$/i.test(translateModule(moduleName || ""))) {
        const trialPattern =
          /trial features|challenge features|trial description|challenge description|особенности испытани|описание испытани|подробности испытани/i;
        for (const heading of delta.headings.added || []) {
          const title = String(heading || "").trim();
          if (!title || !trialPattern.test(title)) continue;
          if (sectionRows.some((row) => normalise(row.title) === normalise(title))) continue;
          sectionRows.push({ title, delta, rules: [], score: 10, localization: 10 });
        }
      }
      let moduleRules = !sectionRows.length
        ? findRulesForModule(overviewPseudo, candidates, [])
        : [];
      // The Overview is one module-level unit: do not add per-section rules
      // ("Related Items", 20/Section) on top of the functional-row rate.
      if (placeOverview) moduleRules = [locationOverviewRule()];
      if (isMediaModule(overviewPseudo)) moduleRules = [mediaModuleRule()];
      // Definitions → Locations lists its Overview module as "Подробности"
      // ("Properties"), which does not match the "Overview" rule by name.  The
      // module is detected by structure (functional table rows), so a localised
      // or renamed title works too.  A place definition is paid 20 per
      // functional row (10 localization); other definitions use the size-based
      // rate.
      if (!moduleRules.length && isDefinitionsMenu(menu)) {
        if (isOverviewLikeModule(overviewPseudo, menu)) {
          moduleRules.push(
            usesLocationOverviewRate(overviewPseudo, menu)
              ? locationOverviewRule()
              : overviewRuleForSize(overviewPseudo)
          );
        }
      }
      const moduleRuleScore =
        moduleRules.length > 0 ? suggestSectionScore(delta, moduleRules, config) : 0;
      const moduleRuleLocalization =
        moduleRules.length > 0
          ? suggestSectionLocalization(delta, moduleRules, moduleRuleScore)
          : 0;
      let moduleMediaScore = 0;
      let moduleMediaLocalization = 0;
      if (moduleRules.some(isMediaRule)) {
        const rich = Math.max(
          0,
          (Number(newContent.mediaRich) || 0) - (Number(oldContent.mediaRich) || 0)
        );
        const link = Math.max(
          0,
          (Number(newContent.mediaLink) || 0) - (Number(oldContent.mediaLink) || 0)
        );
        if (rich || link) {
          moduleMediaScore = rich * 50 + link * 20;
          moduleMediaLocalization = rich * 40 + link * 10;
        }
      }
      // A module explicitly named "Media" is media even when the entries are
      // not recognised individually: each new table is one media block.
      if (!moduleMediaScore && isMediaModule(overviewPseudo)) {
        const tables = Math.max(0, newContent.tables - oldContent.tables);
        if (tables) {
          moduleMediaScore = tables * 50;
          moduleMediaLocalization = tables * 40;
        }
      }

      let type = state.auditTypes[id] || chooseAuditType(delta, { firstFill });
      let suggested = suggestAuditScore(type, delta, config);
      if (sectionRows.length) {
        const raw = sectionRows.reduce((sum, section) => sum + section.score, 0);
        let bounds = moduleScoreConfig(config, type);
        // A section-based edit can have module volume 0 (headings/tables only)
        // and be classified as "Non".  Do not zero a real section reward.
        if (!bounds || (raw > 0 && bounds.max <= 0)) {
          bounds = moduleScoreConfig(config, "AddNewContent");
        } else if (raw > bounds.max) {
          // Several table sections can exceed the first-fill limit of the
          // module; use the content-addition limit instead of truncating the
          // sum of the sections.
          const added = moduleScoreConfig(config, "AddNewContent");
          if (added && added.max >= raw) bounds = added;
        }
        // The live limit is a ceiling, never a floor.  Raising 150+20+80+20
        // to the limit minimum produced 380 instead of 270.
        let value = raw;
        if (bounds) {
          if (bounds.max > 0) value = Math.min(value, bounds.max);
          if (raw <= 0 && bounds.min > 0) value = bounds.min;
        }
        suggested = value;
      } else if (moduleMediaScore > 0) {
        suggested = moduleMediaScore;
      } else if (moduleRuleScore > 0) {
        // The section headings may not match the rule wording (for example
        // "Quick start" inside "Additional Information").  Fall back to the
        // rule for the module title so 20/section is still applied.
        suggested = moduleRuleScore;
      }
      // Any change in Abstract (including a new tag) is one addition worth 10.
      // The published entry may already contain the change, so the author's
      // declared Abstract score is used as a fallback.
      if (String(id) === "0" && state.auditTypes[id] == null) {
        const selfScores =
          (state.auditData &&
            state.auditData.audit &&
            state.auditData.audit.audit_scores &&
            state.auditData.audit.audit_scores.self_score &&
            state.auditData.audit.audit_scores.self_score.module_scores) ||
          [];
        const selfRow = selfScores.find((item) => String(item.module_id) === "0");
        const selfScore = selfRow ? Number(selfRow.score && selfRow.score.score) || 0 : 0;
        if (hasAnyDelta(delta) || selfScore > 0) {
          type = "AddNewContent";
          suggested = Math.max(10, suggested || 0);
        }
      }
      // Domains: module rates depend on the subtype from the Attributes
      // "Type" field.  Trials exist only in Will / Mastery / Blessing /
      // Punishment domains.
      let domainLocalization = null;
      if (menu === "Domain" && hasAnyDelta(delta)) {
        const domainKind = domainKindForPage(newPage);
        const moduleNameEn = String(translateModule(moduleName || "") || "").trim();
        if (/^additional information$/i.test(moduleNameEn)) {
          // Each record is a separate 10-point module (the Domain sheet says
          // 10/Module).  First fill counts all records; an edit counts only
          // the records added since the baseline.
          const entries =
            (firstFill ? Number(newContent.additionalEntries) || 0 : 0) ||
            (delta.items && delta.items.added ? delta.items.added.length : 0);
          if (entries) {
            suggested = entries * 10;
            domainLocalization = entries * 10;
          }
        } else if (/^(trials?|испытания?)$/i.test(moduleNameEn)) {
          if (domainKind === "special" || domainKind === "quest") {
            suggested = 0;
            domainLocalization = 0;
          } else {
            const rate = DOMAIN_TRIALS[domainKind] || DOMAIN_TRIALS.will;
            suggested = rate.original;
            domainLocalization = rate.localization;
          }
        } else if (
          domainKind === "special" &&
          /^recommended elements?$/i.test(moduleNameEn)
        ) {
          suggested = (delta.addedRows || 0) * 20;
          domainLocalization = (delta.addedRows || 0) * 10;
        } else if (/^trial characters?$/i.test(moduleNameEn)) {
          suggested = 20;
          domainLocalization = 10;
        } else if (/^(properties|details)$/i.test(moduleNameEn)) {
          // Inner sections are already scored one by one above.  Only when a
          // Properties module has no headings (a bare rewards table) fall back
          // to 20 per data row.  A quest-domain Properties module with sections
          // keeps the section score; it must not be zeroed after it was added
          // to the total.
          if (!sectionRows.length) {
            if (domainKind === "quest") {
              suggested = 0;
              domainLocalization = 0;
            } else {
              const added =
                delta.addedDataRows != null
                  ? delta.addedDataRows
                  : Math.max(0, (delta.addedRows || 0) - (delta.addedTables || 0));
              suggested = added * 20;
              domainLocalization = added * 10;
            }
          }
        } else if (domainKind === "special" && /^(rewards?)$/i.test(moduleNameEn)) {
          const added =
            delta.addedDataRows != null
              ? delta.addedDataRows
              : Math.max(0, (delta.addedRows || 0) - (delta.addedTables || 0));
          suggested = added * 20;
          domainLocalization = added * 10;
        }
      }
      // Attributes changes in a Domain: 10 / 10.  The section unit does not
      // count a plain text change, so the row disappeared from the audit even
      // when the Attributes table was edited.
      if (
        menu === "Domain" &&
        /^attributes$/i.test(translateModule(moduleName || "")) &&
        type !== "Non" &&
        hasAnyDelta(delta) &&
        !sectionRows.length &&
        suggested <= 0
      ) {
        suggested = 10;
        domainLocalization = 10;
      }
      // Teyvat's Resources: the Tutorials section is 10 per table row.
      if (menu === "Teyvat's Resources" && hasAnyDelta(delta) && sectionRows.length) {
        let raw = 0;
        let hasTutorials = false;
        for (const section of sectionRows) {
          const sectionTitle = String(section.title || "").trim();
          if (/^(tutorials?|обучение)$/i.test(sectionTitle)) {
            hasTutorials = true;
            section.score = Math.max(0, section.delta.addedRows || 0) * 10;
            raw += section.score;
          } else {
            raw += section.score;
          }
        }
        if (hasTutorials) suggested = raw;
      }
      // Categories without their own rate sheet still get the base rules:
      // Abstract 10, Attributes 10, Gallery 10 per added image.
      if (!candidates.length && hasAnyDelta(delta)) {
        const moduleNameEn = String(translateModule(moduleName || "") || "").trim();
        if (/^attributes$/i.test(moduleNameEn)) {
          suggested = 10;
        } else if (/^gallery$/i.test(moduleNameEn)) {
          suggested = ((delta.images && delta.images.added) || []).length * 10;
        }
      }
      // A small edit to an existing module — a couple of links or rows — is
      // worth a flat 10, no matter how large the table is.  Only when no rate
      // was found: a matched rule (for example 30 per new Additional
      // Information record) must never be overwritten by this fallback.
      if (
        state.auditScores[id] == null &&
        type !== "Non" &&
        !sectionRows.length &&
        moduleRuleScore <= 0 &&
        moduleMediaScore <= 0 &&
        isSmallEditDelta(delta, oldContent)
      ) {
        suggested = 10;
      }
      let localization =
        sectionRows.reduce((sum, section) => sum + (section.localization || 0), 0) +
        moduleMediaLocalization;
      if (!localization && moduleRuleLocalization) {
        localization = moduleRuleLocalization;
      }
      // Abstract has no separate localization column; its localization
      // mirrors the original (10 for a description/tag change).
      if (String(id) === "0" && suggested > 0 && !localization) {
        localization = suggested;
      }
      if (domainLocalization != null) {
        localization = domainLocalization;
      }
      // Categories without their own rate sheet mirror the original.
      if (!localization && !candidates.length && suggested > 0) {
        localization = suggested;
      }
      let specialLoreWords = 0;
      const isLoreRow =
        String(id) === "68" || /^(lore|лор)$/i.test(String(moduleName || "").trim());
      if (isSpecialLoreAuthor() && isLoreRow) {
        const words = addedLoreWords(delta);
        if (words > 0) {
          specialLoreWords = words;
          suggested = roundReward(words * 0.8);
          localization = roundReward(words * 0.8 * 0.7);
        }
      }
      // Localization is a variant of the same reward: never above the original.
      if (suggested > 0) {
        localization = Math.min(localization, suggested);
      } else {
        localization = 0;
      }
      let score = state.auditScores[id] != null ? Number(state.auditScores[id]) : suggested;
      if (isSpecialLoreAuthor() && isLoreRow && state.auditScores[id] == null) {
        score = suggested;
      }

      rows.push({
        id,
        name: moduleName,
        nameEn: translateModule(moduleName),
        components: ((newModule || oldModule || {}).components || []).map(
          (component) => component.component_id
        ),
        config,
        delta,
        sectionRows,
        type,
        suggested,
        localization,
        specialLoreWords,
        score: Math.max(0, Number(score) || 0)
      });
    }

    // A quest's dialogue reward comes from the check list, not from the
    // per-row 2.2 rate.  Assign that value to the dialogue module(s) so the
    // audit shows the same number as the reward panel.  An unchanged article
    // must not receive any dialogue reward at all.
    const hasAnyAuditChange = rows.some(
      (row) => hasAnyDelta(row.delta) || row.type !== "Non"
    );
    if (questDialogue > 0 && hasAnyAuditChange) {
      let dialogueRows = rows.filter(
        (row) =>
          /dialogue|диалог/i.test(String(row.name || "")) &&
          hasAnyDelta(row.delta)
      );
      if (!dialogueRows.length) {
        // Some quests keep dialogue in unnamed custom modules.  Pick the
        // largest added table/text block as the dialogue module.
        const candidates = rows.filter(
          (row) =>
            row.type !== "Non" &&
            (row.components || []).includes("customize") &&
            (row.delta.addedTables >= 3 || row.delta.addedRows >= 10)
        );
        if (candidates.length) {
          candidates.sort(
            (a, b) =>
              (b.delta.addedTables || 0) * 100 +
              (b.delta.addedRows || 0) -
              ((a.delta.addedTables || 0) * 100 + (a.delta.addedRows || 0))
          );
          dialogueRows = [candidates[0]];
        }
      }
      if (dialogueRows.length) {
        const weights = dialogueRows.map((row) => Math.max(1, row.suggested || 0));
        const weightSum = weights.reduce((sum, value) => sum + value, 0);
        let remaining = questDialogue;
        dialogueRows.forEach((row, index) => {
          const value =
            index === dialogueRows.length - 1
              ? remaining
              : Math.round((questDialogue * weights[index]) / weightSum);
          remaining -= value;
          row.suggested = value;
          row.localization = value;
          if (state.auditScores[row.id] == null) row.score = value;
        });
      } else {
        const emptyDelta = diffContent(emptyContent(), emptyContent(), "custom");
        rows.push({
          id: "checklist-dialogue",
          name: t("checklist.dialogue", "Dialogue (check list)"),
          nameEn: "Dialogue",
          components: [],
          config: null,
          delta: emptyDelta,
          sectionRows: [],
          type: "AddNewContent",
          suggested: questDialogue,
          localization: questDialogue,
          specialLoreWords: 0,
          checklist: true,
          score:
            state.auditScores["checklist-dialogue"] != null
              ? Number(state.auditScores["checklist-dialogue"]) || 0
              : questDialogue
        });
      }
    }

    rows.sort((a, b) => {
      const aNum = Number(a.id);
      const bNum = Number(b.id);
      if (Number.isFinite(aNum) && Number.isFinite(bNum)) return aNum - bNum;
      return String(a.id).localeCompare(String(b.id));
    });

    const auditQuoteWarning = typographicQuoteWarning(
      [
        newPage.desc || "",
        ...(newPage.modules || []).map((module) => extractContent(module).text || "")
      ].join("\n")
    );
    if (auditQuoteWarning && !warnings.includes(auditQuoteWarning)) {
      warnings.push(auditQuoteWarning);
    }

    const total = rows.reduce((sum, row) => sum + row.score, 0);
    return {
      rows,
      total,
      warnings,
      oldPage,
      newPage,
      entryName: newPage.name || oldPage.name || "",
      entryId: data.entryId
    };
  }

  function updateAuditTotal() {
    const computed = computeAuditRows();
    if (!computed || !state.host) return computed;
    const total = state.host.querySelector("[data-rw='summary'] .hwgc-rw-total");
    if (total) {
      total.innerHTML = `${fmt(computed.total)}<small>${escapeHtml(
        t("audit.points", "баллов")
      )}</small>`;
    }
    const count = state.host.querySelector("[data-rw='summary'] [data-rw='audit-changed']");
    if (count) count.textContent = String(computed.rows.filter((row) => row.score > 0 || row.type !== "Non").length);
    const locTotal = state.host.querySelector("[data-rw='summary'] .hwgc-rw-total.loc");
    if (locTotal) {
      locTotal.innerHTML = `${fmt(
        computed.rows.reduce((sum, row) => sum + (row.localization || 0), 0)
      )}<small>${escapeHtml(t("res.localization", "локализация"))}</small>`;
    }
    const banner = state.host.querySelector("[data-rw='banner']");
    if (banner) {
      const warnings = [...computed.warnings];
      const suggestedTotal = computed.rows.reduce((sum, row) => sum + (row.suggested || 0), 0);
      state.siteExpected = suggestedTotal || Number(computed.total) || 0;
      if (suggestedTotal > 0 && computed.total > suggestedTotal * 1.1 + 0.001) {
        warnings.push(
          t(
            "warn.above",
            "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную."
          )
        );
      }
      banner.hidden = !warnings.length;
      banner.innerHTML = warnings.map((warning) => warningLineHtml(warning)).join("");
      updateSiteWarning();
    }
    for (const row of computed.rows) {
      const card = state.host.querySelector(`[data-rw-audit="${CSS.escape(row.id)}"]`);
      const points = card && card.querySelector(".hwgc-rw-points");
      if (points) points.textContent = fmt(row.score);
    }
    return computed;
  }

  function auditDeltaText(delta) {
    const parts = [];
    const pair = (label, oldValue, newValue, added) => {
      if (oldValue || newValue || added) {
        parts.push(`${label} ${oldValue}→${newValue}${added ? ` (+${added})` : ""}`);
      }
    };
    pair(t("delta.images", "изобр."), delta.oldContent.images.length, delta.newContent.images.length, delta.images.added.length);
    pair(
      t("delta.videos", "видео"),
      Number(delta.oldContent.videoCount || 0),
      Number(delta.newContent.videoCount || 0),
      delta.addedVideos || 0
    );
    pair(t("delta.entries", "записи"), delta.oldContent.entries.length, delta.newContent.entries.length, delta.entries.added.length);
    pair(t("delta.items", "элементы"), delta.oldContent.items.length, delta.newContent.items.length, delta.items.added.length);
    pair(t("delta.tables", "таблицы"), delta.oldContent.tables, delta.newContent.tables, delta.addedTables);
    pair(t("delta.rows", "строки"), delta.oldContent.rows, delta.newContent.rows, delta.addedRows);
    if (delta.headings.added.length) {
      parts.push(`${t("delta.sections", "разделы")} +${delta.headings.added.length}`);
    }
    if (delta.oldContent.textLen || delta.newContent.textLen) {
      parts.push(
        `${t("delta.text", "текст")} ${delta.oldContent.textLen || 0}→${delta.newContent.textLen || 0}`
      );
    }
    return parts.join(" · ") || t("delta.none", "без изменений");
  }

  function auditSampleList(delta) {
    const samples = [];
    for (const image of delta.images.added.slice(0, 3)) {
      samples.push(`${t("delta.images", "изображение")}: ${image}`);
    }
    for (const entry of delta.entries.added.slice(0, 3)) {
      samples.push(`${t("delta.entries", "запись")}: ${entry.name || entry.epid}`);
    }
    for (const sentence of delta.addedSentences.slice(0, 3)) {
      samples.push(`${t("delta.text", "текст")}: ${sentence}`);
    }
    for (const heading of delta.headings.added.slice(0, 3)) {
      samples.push(`${t("counts.sections", "раздел")}: ${heading}`);
    }
    return samples;
  }

  function isUnchangedAuditRow(row) {
    return (
      row.type === "Non" &&
      !row.score &&
      !row.localization &&
      !row.checklist
    );
  }

  function auditRowCard(row) {
    const config = row.config;
    const typeConfig = moduleScoreConfig(config, row.type);
    const bounds = typeConfig || { min: 0, max: 0 };
    const status = AUDIT_TYPES[row.type] || row.type;
    const samples = auditSampleList(row.delta);
    return `
      <article class="hwgc-rw-mod audit" data-rw-audit="${escapeAttr(row.id)}">
        <div class="hwgc-rw-mod-head">
          <span class="hwgc-rw-audit-type">${escapeHtml(status)}</span>
          <span class="hwgc-rw-mod-title">${escapeHtml(
            row.name || t("audit.module", "Модуль")
          )}</span>
          ${config ? `<span class="hwgc-rw-cap">${escapeHtml(AUDIT_TYPES[row.type] || row.type)}</span>` : ""}
        </div>
        <div class="hwgc-rw-counts">${escapeHtml(
          row.checklist
            ? t("checklist.dialogue", "Dialogue (check list)")
            : auditDeltaText(row.delta)
        )}</div>
        ${
          row.sectionRows && row.sectionRows.length
            ? `<div class="hwgc-rw-audit-sections">${row.sectionRows
                .map(
                  (section) =>
                    `<div class="hwgc-rw-audit-section"><span>${escapeHtml(section.title)}</span><span class="hwgc-rw-rate">${escapeHtml(auditDeltaText(section.delta))}</span>${section.localization ? `<span class="hwgc-rw-loc">${fmt(section.localization)} loc</span>` : ""}<b>${fmt(section.score)}</b></div>`
                )
                .join("")}</div>`
            : ""
        }
        ${
          samples.length
            ? `<details class="hwgc-rw-audit-samples"><summary>${escapeHtml(
                t("audit.addedSamples", "Что добавлено")
              )} (${samples.length})</summary>${samples
                .map((sample) => `<div>• ${escapeHtml(sample)}</div>`)
                .join("")}</details>`
            : ""
        }
        <div class="hwgc-rw-audit-controls">
          <select class="hwgc-rw-select" data-rw-audit-type="${escapeAttr(row.id)}">
            ${Object.entries(AUDIT_TYPES)
              .map(
                ([type, label]) =>
                  `<option value="${type}"${type === row.type ? " selected" : ""}>${escapeHtml(label)}</option>`
              )
              .join("")}
          </select>
          <span class="hwgc-rw-points">${fmt(row.score)}</span>
          ${
            row.localization
              ? `<span class="hwgc-rw-loc">${fmt(row.localization)} loc</span>`
              : ""
          }
        </div>
      </article>`;
  }

  function renderAudit() {
    const host = state.host;
    if (!host) return;
    const computed = computeAuditRows();
    const summary = host.querySelector("[data-rw='summary']");
    const banner = host.querySelector("[data-rw='banner']");
    const list = host.querySelector("[data-rw='list']");
    const sub = host.querySelector("[data-rw='sub']");
    const note = host.querySelector("[data-rw='note-text']");
    const modes = host.querySelector("[data-rw='modes']");
    const menu = host.querySelector("[data-rw='menu']");
    const locLabel = host.querySelector("[data-rw='loc']")?.closest("label");

    if (modes) {
      modes.innerHTML = `<button class="hwgc-rw-mode active" data-rw-action="audit-refresh" title="${escapeAttr(
        t("btn.refresh", "Обновить")
      )}">⟳ ${escapeHtml(t("btn.refresh", "Обновить"))}</button>`;
    }
    if (menu) menu.hidden = true;
    if (locLabel) locLabel.hidden = true;
    const status = state.shadow?.querySelector("[data-role='status']");
    if (status) {
      status.textContent = t("audit.compare", "Сравнение версий");
    }

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(
        t("audit.loadingVersions", "Загружаю старую и новую версии…")
      )}</div>`;
      list.innerHTML = "";
      return;
    }

    const oldVersion = String(computed.oldPage.version || "").trim();
    const newVersion = String(computed.newPage.version || "").trim();
    const hasVersion =
      (oldVersion && oldVersion !== "0") || (newVersion && newVersion !== "0");
    const versionText = hasVersion
      ? `${t("audit.old", "стар.")} ${
          oldVersion && oldVersion !== "0" ? oldVersion : "—"
        } → ${t("audit.new", "новая")} ${
          newVersion && newVersion !== "0" ? newVersion : "—"
        }`
      : `${t("audit.published", "опубликованная")} → ${t(
          "audit.reviewed",
          "проверяемая"
        )}`;
    sub.textContent = [
      computed.entryName || `entry ${computed.entryId}`,
      versionText,
      state.audit ? state.audit.lang : ""
    ]
      .filter(Boolean)
      .join(" · ");

    summary.innerHTML = `
      <div class="hwgc-rw-total">${fmt(computed.total)}<small>${
        computed.rows.some((row) => row.localization)
          ? escapeHtml(t("res.original", "оригинал"))
          : escapeHtml(t("audit.points", "баллов"))
      }</small></div>
      ${
        computed.rows.some((row) => row.localization)
          ? `<div class="hwgc-rw-total loc">${fmt(
              computed.rows.reduce((sum, row) => sum + (row.localization || 0), 0)
            )}<small>${escapeHtml(t("res.localization", "локализация"))}</small></div>`
          : ""
      }
      <div class="hwgc-rw-break">
        <span>${escapeHtml(t("audit.changedModules", "Изменённых модулей"))}: <b data-rw="audit-changed">${computed.rows.filter((row) => row.score > 0 || row.type !== "Non").length}</b></span>
        <span>${escapeHtml(t("audit.totalModules", "Всего модулей"))}: <b>${computed.rows.length}</b></span>
        ${
          computed.rows.some((row) => row.localization)
            ? `<span>${escapeHtml(t("res.localization", "Локализация"))}: <b>${fmt(
                computed.rows.reduce((sum, row) => sum + (row.localization || 0), 0)
              )}</b></span>`
            : ""
        }
      </div>`;

    const warnings = [...computed.warnings];
    const suggestedTotal = computed.rows.reduce((sum, row) => sum + (row.suggested || 0), 0);
    state.siteExpected = suggestedTotal || Number(computed.total) || 0;
    if (suggestedTotal > 0 && computed.total > suggestedTotal * 1.1 + 0.001) {
      warnings.push(
        t(
          "warn.above",
          "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную."
        )
      );
    }
    banner.hidden = !warnings.length;
    banner.innerHTML = warnings.map((warning) => warningLineHtml(warning)).join("");
    updateSiteWarning();

    const visibleRows = computed.rows.filter((row) => !isUnchangedAuditRow(row));
    list.innerHTML = computed.rows.length
      ? visibleRows.length
        ? visibleRows.map(auditRowCard).join("")
        : `<div class="hwgc-rw-empty-row">${escapeHtml(
            t("delta.none", "Нет изменений")
          )}</div>`
      : `<div class="hwgc-rw-empty-row">${escapeHtml(
          t("audit.noRows", "Не удалось получить модули аудита.")
        )}</div>`;

    note.textContent = t(
      "audit.note",
      "Сравниваются опубликованная и проверяемая версии. Баллы предлагаются только за добавленный или изменённый контент и ограничены живыми лимитами HoYoWiki; итог утверждает модератор."
    );
  }

  function ruleHasSection(rule, needle) {
    return (rule.sections || []).some((section) => normalise(section).includes(normalise(needle)));
  }

  function isAdditionalRule(rule) {
    return ruleHasSection(rule, "Additional Information");
  }

  function isMediaRule(rule) {
    return (rule.sections || []).some((section) => /^media$/i.test(String(section).trim()));
  }

  // A module whose own name is "Media" in any language is a media module even
  // when the editor shows the placeholder name "Blank".  Everything inside it
  // belongs to the Media rule, not to generic section/table rules.
  const MEDIA_MODULE_NAME = /^(media|медиа|メディア|미디어|媒體|媒体|média|medien|medios|mídia)$/i;

  function isMediaModule(module) {
    if (!module) return false;
    return [module.title, module.titleEn, module.name, module.englishName].some(
      (name) => MEDIA_MODULE_NAME.test(String(name || "").trim())
    );
  }

  function mediaModuleRule() {
    return {
      id: "media-module",
      sections: ["Media"],
      reward: {
        raw: "50 per media info",
        variants: [{ unit: "mediaInfo", min: 50, max: 50, note: "" }],
        tiers: [],
        thresholds: []
      },
      localization: {
        raw: "40 per media info",
        variants: [{ unit: "mediaInfo", min: 40, max: 40, note: "" }],
        tiers: [],
        thresholds: []
      }
    };
  }

  function isChallengeRule(rule) {
    return (
      ruleHasSection(rule, "Character Invitation Challenge") ||
      ruleHasSection(rule, "Properties-Guest Challenge")
    );
  }

  function localizationAmountFor(rule, quantity, key, module) {
    const original = amountFor(rule, quantity, false, key);
    // If a rule has no localization column, localization equals the original.
    if (rule.localization) {
      const payload = rule.localization;
      const variants = payload.variants || [];
      const variant = variants[state.variant[key] || 0] || variants[0] || null;
      // A flat localization rate is one amount for the block and must not be
      // multiplied by the number of rows/sections.
      if (variant && variant.unit === "flat" && !(payload.tiers || []).length) {
        return clampLocalization({ min: variant.min, max: variant.max }, original);
      }
      return clampLocalization(amountFor(rule, quantity, true, key), original);
    }
    const npcRate = npcAdditionalLocalizationRate(rule);
    if (npcRate) {
      return clampLocalization(
        { min: npcRate * quantity, max: npcRate * quantity },
        original
      );
    }
    return original;
  }

  function recommendationAmounts(rule, module) {
    const counts = module.recommendations;
    if (!counts) return null;
    if (ruleHasSection(rule, "Weapon Recommendations") && counts.weapons) {
      return {
        quantity: counts.weapons,
        reward: { min: counts.weapons * 50, max: counts.weapons * 50 },
        localization: { min: counts.weapons * 40, max: counts.weapons * 40 }
      };
    }
    if (ruleHasSection(rule, "Artifact Recommendations: 2+2 set") && counts.combos) {
      return {
        quantity: counts.combos,
        reward: { min: counts.combos * 50, max: counts.combos * 50 },
        localization: { min: counts.combos * 30, max: counts.combos * 30 }
      };
    }
    if (ruleHasSection(rule, "Artifact Recommendations") && counts.sets) {
      return {
        quantity: counts.sets,
        reward: { min: counts.sets * 50, max: counts.sets * 50 },
        localization: { min: counts.sets * 40, max: counts.sets * 40 }
      };
    }
    if (ruleHasSection(rule, "Team Recommendations") && counts.teams) {
      return {
        quantity: counts.teams,
        reward: { min: counts.teams * 30, max: counts.teams * 30 },
        localization: { min: counts.teams * 20, max: counts.teams * 20 }
      };
    }
    if (ruleHasSection(rule, "Talent Overview") && counts.talentOverview) {
      return {
        quantity: 1,
        reward: { min: 80, max: 80 },
        localization: { min: 60, max: 60 }
      };
    }
    return null;
  }

  function mediaAmounts(module) {
    let rich = Number(module.mediaRich) || 0;
    let link = Number(module.mediaLink) || 0;
    if (!rich && !link && module.element) {
      const detected = mediaEntriesInElement(module.element);
      rich = detected.rich;
      link = detected.link;
    }
    if (!rich && !link) return null;
    return {
      quantity: rich + link,
      reward: { min: rich * 50 + link * 20, max: rich * 50 + link * 20 },
      localization: { min: rich * 40 + link * 10, max: rich * 40 + link * 10 }
    };
  }

  // Media entries added since the baseline (editor mode).
  function mediaAdded(current, base) {
    const rich = Math.max(
      0,
      (Number(current.mediaRich) || 0) - (Number(base.mediaRich) || 0)
    );
    const link = Math.max(
      0,
      (Number(current.mediaLink) || 0) - (Number(base.mediaLink) || 0)
    );
    if (!rich && !link) return null;
    return {
      quantity: rich + link,
      reward: { min: rich * 50 + link * 20, max: rich * 50 + link * 20 },
      localization: { min: rich * 40 + link * 10, max: rich * 40 + link * 10 }
    };
  }

  // A module named "Media" is paid as media even if its entries are not
  // recognised individually: every table inside it is one media block.
  function mediaModuleAmounts(module) {
    const media = mediaAmounts(module);
    if (media) return media;
    const tables = Number(module.tables) || 0;
    if (!tables) return null;
    return {
      quantity: tables,
      reward: { min: tables * 50, max: tables * 50 },
      localization: { min: tables * 40, max: tables * 40 }
    };
  }

  function mediaModuleAdded(module, base) {
    const media = mediaAdded(module, base);
    if (media) return media;
    const tables = Math.max(
      0,
      (Number(module.tables) || 0) - (Number(base.tables) || 0)
    );
    if (!tables) return null;
    return {
      quantity: tables,
      reward: { min: tables * 50, max: tables * 50 },
      localization: { min: tables * 40, max: tables * 40 }
    };
  }

  function unitBaseQuantity(unit, module) {
    switch (unit) {
      case "section":
        return module.sections || 1;
      case "module":
        return module.additionalEntries != null ? module.additionalEntries : 1;
      case "image":
        return module.images;
      case "video":
        return module.videos;
      case "table":
        // A "Related Cards" subsection is often just a heading inside a
        // one-cell table; the table itself is the unit.
        return module.tables || 1;
      case "tableRow":
        return Math.max(
          Number(module.linkedRows != null ? module.linkedRows : module.linkedTables) || 0,
          1
        );
      case "row":
        // Header rows are not paid; measureElement already exposes the data
        // row count separately from the raw <tr> count.
        return module.dataRows != null ? module.dataRows : module.rows;
      case "gif":
        return module.gifs;
      case "skill":
        return module.skills || 1;
      case "mediaInfo":
        return module.sections || 1;
      case "link":
        return module.links || 1;
      case "mention":
        return module.mentionRows != null
          ? module.mentionRows
          : Math.max(0, module.listItems || module.rows || 0);
      case "relationship":
      case "quest":
      case "achievement":
      case "character":
      case "item":
        return Math.max(1, module.listItems || module.rows || module.links || 1);
      case "flat":
        return 1;
      default:
        return 1;
    }
  }

  function variantFor(rule, key) {
    const index = state.variant[key] || 0;
    const variants = (rule.reward && rule.reward.variants) || [];
    return { variant: variants[index] || variants[0] || null, index };
  }

  function tierIndexFor(rule, quantity) {
    const tiers = (rule.reward && rule.reward.tiers) || [];
    const thresholds = (rule.reward && rule.reward.thresholds) || [];
    if (!tiers.length) return -1;
    if (!thresholds.length) return Math.min(state.tier[rule.id] || 0, tiers.length - 1);
    for (let index = 0; index < thresholds.length; index += 1) {
      const threshold = thresholds[index];
      if (threshold.max == null || quantity <= threshold.max) return Math.min(index, tiers.length - 1);
    }
    return tiers.length - 1;
  }

  function amountFor(rule, quantity, localization, key) {
    const payload = localization ? rule.localization : rule.reward;
    if (!payload) return { min: 0, max: 0, tier: -1, variant: null };
    const tiers = payload.tiers || [];
    if (tiers.length) {
      const index = tierIndexFor(rule, quantity);
      const amount = tiers[index] || 0;
      return { min: amount, max: amount, tier: index, variant: null };
    }
    const variants = payload.variants || [];
    const index = state.variant[key] || 0;
    const variant = variants[index] || variants[0] || null;
    if (!variant) return { min: 0, max: 0, tier: -1, variant: null };
    return {
      min: variant.min * quantity,
      max: variant.max * quantity,
      tier: -1,
      variant
    };
  }

  function suggestQuantity(rule, module, cap) {
    const { variant } = variantFor(rule, `${module.key}|${rule.id}`);
    if (!variant && !(rule.reward.tiers || []).length) return 1;

    let quantity = unitBaseQuantity(variant ? variant.unit : "flat", module);

    // Tiers with thresholds are driven by the detected amount (e.g. shop size).
    if ((rule.reward.tiers || []).length && (rule.reward.thresholds || []).length) {
      if (/shop/i.test(module.title)) return Math.max(1, module.rows || 1);
      return Math.max(1, quantity);
    }

    // No caps: the team counts the actual content, not the observed maximum.
    return Math.max(0, quantity);
  }

  function isLoreModuleTitle(module) {
    return /^(lore|лор|areas|области|event|событие)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function collectAuthorIds(value, ids, depth = 0) {
    if (!value || depth > 8) return;
    if (Array.isArray(value)) {
      for (const item of value) collectAuthorIds(item, ids, depth + 1);
      return;
    }
    if (typeof value !== "object") return;
    for (const [key, item] of Object.entries(value)) {
      if (
        /^(uid|user_?id|author|author_?uid|creator|creator_?uid|created_?by|editor|editor_?uid)$/i.test(
          key
        ) &&
        (typeof item === "string" || typeof item === "number") &&
        /^\d{5,}$/.test(String(item))
      ) {
        ids.add(String(item));
      } else {
        collectAuthorIds(item, ids, depth + 1);
      }
    }
  }

  async function loadAuthorIds() {
    if (!state.currentUid) {
      try {
        const response = await fetch(
          "https://bbs-api-os.hoyolab.com/community/user/wapi/getUserFullInfo",
          { credentials: "include", headers: { accept: "application/json" } }
        );
        const payload = await response.json();
        state.currentUid = String(
          (payload && payload.data && payload.data.user_info && payload.data.user_info.uid) || ""
        );
      } catch (_) {
        /* not signed in or endpoint unavailable */
      }
    }
    const ids = new Set();
    const audit = state.auditData || {};
    collectAuthorIds(audit.newPage, ids);
    collectAuthorIds(audit.oldPage, ids);
    collectAuthorIds(audit.audit, ids);
    collectAuthorIds(state.entryData && state.entryData.page, ids);
    for (const element of document.querySelectorAll(
      "[data-uid], [data-author-id], [data-user-id]"
    )) {
      for (const attribute of ["data-uid", "data-author-id", "data-user-id"]) {
        const value = element.getAttribute(attribute);
        if (value) ids.add(String(value));
      }
    }
    state.articleAuthor = [...ids][0] || "";
    state.specialLoreAuto =
      state.currentUid === SPECIAL_LORE_AUTHOR || ids.has(SPECIAL_LORE_AUTHOR);
  }

  function isSpecialLoreAuthor() {
    if (state.specialLore != null) return state.specialLore;
    return state.specialLoreAuto === true;
  }

  function countLoreWords(module) {
    const text = (module.content && module.content.text) || module.text || "";
    return (String(text).match(/[\p{L}\p{N}]+/gu) || []).length;
  }

  function isAscendModule(module) {
    return /^(ascend|возвысить|возвышение)$/i.test(String(module.titleEn || module.title || "").trim());
  }

  function isCharacterLoreModule(module) {
    return /^(lore|лор)$/i.test(String(module.titleEn || module.title || "").trim());
  }

  function isFirearmCustomization(module) {
    return /сборка оружия|firearm customization/i.test(
      String(module.titleEn || module.title || "")
    );
  }

  function isRecommendationsModule(module) {
    return /рекомендац|recommend/i.test(String(module.titleEn || module.title || ""));
  }

  function moduleHasContent(module) {
    if (!module) return false;
    return Boolean(
      module.abstract ||
        (module.textLength || 0) > 0 ||
        (module.images || 0) > 0 ||
        (module.videos || 0) > 0 ||
        (module.tables || 0) > 0 ||
        (module.rows || 0) > 0 ||
        (module.additionalEntries || 0) > 0 ||
        (module.mentionRows || 0) > 0 ||
        (module.mediaRich || 0) > 0 ||
        (module.mediaLink || 0) > 0 ||
        (module.skills || 0) > 0
    );
  }

  function checklistOnlyTotal(checklist) {
    const rows = checklist.rows;
    if (checklist.kind === "game_mechanics") return checklistTotal(rows, "reward");
    if (rows.some((row) => Number(row.dialogue) > 0)) return checklistTotal(rows, "dialogue");
    return checklistTotal(rows, "localization") || checklistTotal(rows, "reward");
  }

  function isQuestMenu(menu) {
    return [
      "Archon Quests",
      "World Quests",
      "Event Quests",
      "Travelers' Tales",
      "Quests"
    ].includes(menu);
  }

  function isDressingMenu(menu) {
    return [
      "Wind Gliders",
      "Costumes",
      "Character Outfits",
      "Namecards",
      "Thespian Tricks",
      "Radiant Phantasms",
      "Avatar Frames",
      "Echoes",
      "Echo",
      "Music Scores"
    ].includes(menu);
  }

  function isDialogueModule(module) {
    const title = String(module.titleEn || module.title || "").trim();
    return /^(dialogue|диалоги|диалог)$/i.test(title) || /диалог/i.test(String(module.title || ""));
  }

  function isPropertiesModule(module) {
    return /^(properties|подробности|детали|свойства)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function isDescriptionModule(module) {
    return /^(description|описание|история)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function isTimelineModule(module) {
    return /^(timeline|временная шкала)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function isOverviewRule(rule) {
    return (rule.sections || []).some((section) => /^overview$/i.test(String(section).trim()));
  }

  function isAttributesModule(module) {
    return /^(attributes|характеристики|атрибуты)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function flatRow(module, id, label, quantity, origRate, locRate, unit = "flat") {
    if (!quantity) return null;
    const safeLocRate = Math.min(Number(locRate) || 0, Number(origRate) || 0);
    const rule = {
      id,
      sections: [label],
      reward: { variants: [{ unit, min: origRate, max: origRate }] },
      localization: { variants: [{ unit, min: safeLocRate, max: safeLocRate }] }
    };
    return {
      rule,
      key: `${module.key}|${id}`,
      quantity,
      reward: { min: quantity * origRate, max: quantity * origRate },
      localization: { min: quantity * safeLocRate, max: quantity * safeLocRate }
    };
  }

  function characterLoreRows(module) {
    const lore = module.characterLore || { relationships: 0, questDescriptions: 0 };
    const rows = [];
    const relationship = flatRow(module, "char-relationship", "Relationship", lore.relationships, 40, 30);
    if (relationship) rows.push(relationship);
    const questDescription = flatRow(
      module,
      "char-quest-description",
      "Quest Description",
      lore.questDescriptions,
      80,
      60
    );
    if (questDescription) rows.push(questDescription);
    return rows;
  }

  function firearmRows(module) {
    let label = "";
    let origRate = 0;
    let locRate = 0;
    let quantity = 1;
    if (isFirearmCustomization(module)) {
      label = "Firearm Customization";
      origRate = 50;
      locRate = 40;
    } else if (
      module.abstract ||
      /icons?\s*(&|and)\s*description/i.test(module.titleEn || "")
    ) {
      label = "Icons & Description";
      origRate = 10;
      locRate = 10;
    } else if (/^attributes$/i.test(String(module.titleEn || "").trim())) {
      label = "Attributes";
      origRate = 10;
      locRate = 10;
    } else if (/^gallery$/i.test(String(module.titleEn || "").trim())) {
      label = "Gallery";
      quantity = module.galleryItems || 0;
      origRate = 10;
      locRate = 10;
    }
    const row = flatRow(
      module,
      `firearm-${label.toLowerCase().replace(/\s+/g, "-")}`,
      label || "Firearm",
      quantity,
      origRate,
      locRate
    );
    return row ? [row] : [];
  }

  // The "Тип" field in Attributes tells the domain subtype.  The English wiki
  // uses different names than the Russian one (Forgery = воля, Trounce =
  // наказание), so both vocabularies are recognised.
  // Domains of Mastery are paid exactly like Domains of Will.  Mastery reuses
  // the Will object instead of a copy, so the two rates can never diverge.
  const DOMAIN_TRIALS = {
    will: { original: 150, localization: 80 },
    blessing: { original: 80, localization: 40 },
    punishment: { original: 80, localization: 40 }
  };
  DOMAIN_TRIALS.mastery = DOMAIN_TRIALS.will;

  // Explicit subtype names only; returns "" when the text does not name one.
  // Used on the Attributes module, whose Type field is authoritative.
  function explicitDomainKind(value) {
    const text = String(value || "");
    if (/подземель[а-яё]*\s+мастерства|domain of mastery/i.test(text)) {
      return "mastery";
    }
    if (/подземель[а-яё]*\s+благословения|domain of blessing/i.test(text)) {
      return "blessing";
    }
    if (
      /подземель[а-яё]*\s+наказания|trounce domain|domain of punishment/i.test(text)
    ) {
      return "punishment";
    }
    if (/подземель[а-яё]*\s+воли|domain of will|domain of forgery/i.test(text)) {
      return "will";
    }
    return "";
  }

  function domainKindFromText(value) {
    const text = String(value || "");
    if (/подземель[а-яё]*\s+благословения|domain of blessing/i.test(text)) {
      return "blessing";
    }
    if (
      /подземель[а-яё]*\s+наказания|trounce domain|domain of punishment/i.test(text)
    ) {
      return "punishment";
    }
    if (/подземель[а-яё]*\s+мастерства|domain of mastery/i.test(text)) {
      return "mastery";
    }
    if (/особое подземелье|special domain/i.test(text)) return "special";
    if (/сюжетное подземелье|quest domain/i.test(text)) return "quest";
    // Quest domains list the related quest in Attributes; this also covers
    // pages where the Type field is empty.
    if (/(?:^|\s)задание:|(?:^|\s)quest:/i.test(text)) return "quest";
    if (/подземель[а-яё]*\s+воли|domain of will|domain of forgery/i.test(text)) {
      return "will";
    }
    return "will";
  }

  function domainKindForAnalysis(analysis) {
    const modules = (analysis && analysis.modules) || [];
    // Read the Type field in Attributes first: other modules may mention
    // another domain subtype (“looks like a Domain of Blessing”), and that
    // must not change the rate of a Domain of Mastery.
    const attributesText = modules
      .filter((module) =>
        /^(attributes|характеристики|атрибуты)$/i.test(
          String(module.titleEn || module.title || "").trim()
        )
      )
      .map((module) => (module.content && module.content.text) || "")
      .join("\n");
    const fromAttributes = explicitDomainKind(attributesText);
    if (fromAttributes) return fromAttributes;
    const parts = modules.map(
      (module) =>
        `${module.title || ""} ${module.titleEn || ""} ${
          (module.content && module.content.text) || ""
        }`
    );
    return domainKindFromText(parts.join("\n"));
  }

  function domainKindForPage(page) {
    // Use the Attributes "Type" field when available, then fall back to the
    // whole page JSON.  This keeps the audit in sync with the view/editor.
    const modules = (page && page.modules) || [];
    const attributesText = modules
      .filter((module) =>
        /^(attributes|характеристики|атрибуты)$/i.test(
          String(module.name || "").trim()
        )
      )
      .map((module) => extractContent(module).text || "")
      .join("\n");
    const fromAttributes = explicitDomainKind(attributesText);
    if (fromAttributes) return fromAttributes;
    return domainKindFromText(JSON.stringify(page || {}));
  }

  // Domains (Подземелья): fixed rates from the Domains sheet.
  // Handling them here keeps a module at a single rate even when it contains
  // sub-headings, and lets "Additional Information" be paid per record.
  // The same values are also in the rule table so audit suggestions match.
  function domainRows(module, kind = "will") {
    const title = String(module.titleEn || module.title || "").trim();
    const test = (pattern) => pattern.test(title);
    const isQuest = kind === "quest";
    const isSpecial = kind === "special";

    if (module.abstract || test(/^icons?\s*(&|and)\s*description$/i)) {
      const row = flatRow(module, "domain-abstract", "Icons & Description", 1, 10, 10);
      return row ? [row] : [];
    }
    if (test(/^attributes$/i)) {
      const row = flatRow(module, "domain-attributes", "Attributes", 1, 10, 10);
      return row ? [row] : [];
    }
    if (test(/^additional information$/i)) {
      // Each record in Additional Information is a separate module: 10 per
      // record, not one flat 10 for the whole block.
      const entries =
        module.additionalEntries != null
          ? module.additionalEntries
          : module.content && module.content.additionalEntries != null
            ? module.content.additionalEntries
            : 1;
      const row = flatRow(
        module,
        "domain-additional",
        "Additional Information",
        Math.max(1, entries),
        10,
        10
      );
      return row ? [row] : [];
    }
    if (test(/^gallery$/i)) {
      const images = module.images || module.galleryItems || 0;
      const row = flatRow(module, "domain-gallery", "Gallery", images, 10, 10, "image");
      return row ? [row] : [];
    }
    if (test(/^(loot|trophies)$/i)) {
      const row = flatRow(module, "domain-loot", "Loot", 1, 20, 20);
      return row ? [row] : [];
    }
    if (test(/^(trial features|challenge features)$/i)) {
      const row = flatRow(module, "domain-trial-features", "Trial Features", 1, 10, 10);
      return row ? [row] : [];
    }
    if (test(/^ley line (disorder|anomaly)$/i)) {
      const row = flatRow(module, "domain-ley-line", "Ley Line Disorder", 1, 10, 10);
      return row ? [row] : [];
    }
    if (test(/^(trial description|challenge description)$/i)) {
      const row = flatRow(module, "domain-trial-description", "Trial Description", 1, 10, 10);
      return row ? [row] : [];
    }
    // Special and Quest domains do not have a Trials module; block the shared
    // rule so it cannot score 150 there.
    if (test(/^(trials?|испытания?)$/i)) {
      if (isSpecial || isQuest) return false;
      const rate = DOMAIN_TRIALS[kind] || DOMAIN_TRIALS.will;
      const row = flatRow(
        module,
        "domain-trials",
        "Trials",
        1,
        rate.original,
        rate.localization
      );
      return row ? [row] : [];
    }
    if (test(/^recommended elements?$/i)) {
      if (isSpecial) {
        // 20 per table row, localization is 10 for the whole module.
        const rows = module.dataRows || module.listItems || 0;
        const row = flatRow(
          module,
          "domain-elements",
          "Recommended Elements",
          rows,
          20,
          10,
          "row"
        );
        if (!row) return false;
        row.localization = { min: 10, max: 10 };
        return [row];
      }
      const row = flatRow(module, "domain-elements", "Recommended Elements", 1, 20, 10);
      return row ? [row] : [];
    }
    if (test(/^(monster list|monsters|список монстров)$/i)) {
      if (isQuest) return false;
      const rows = module.dataRows || module.rows || 0;
      const row = flatRow(module, "domain-monsters", "Monster List", rows, 20, 10, "row");
      return row ? [row] : [];
    }
    if (test(/^locations?$/i)) {
      if (isQuest) return false;
      const row = flatRow(module, "domain-location", "Location", 1, 20, 10);
      return row ? [row] : [];
    }
    if (test(/^(trial characters?|пробные персонажи)$/i)) {
      const row = flatRow(module, "domain-trial-characters", "Trial Characters", 1, 20, 10);
      return row ? [row] : [];
    }
    // "Rewards" inside the Properties/Details module: 20 per table row,
    // localization 10 for the whole block.  Every domain with a rewards table
    // is paid (will, mastery, blessing, punishment, special); quest domains
    // use the quest rules instead.
    if (test(/^(properties|details)$/i)) {
      if (isQuest) return null;
      // With inner sections, every heading is scored by its own rule
      // (Trials, Recommended Elements, Monster List, Location, Rewards…),
      // not as one module-wide "Rewards" row.
      if ((module.subsections || []).length) return null;
      const rewardsSubsections = (module.subsections || []).filter((subsection) =>
        /^(rewards?|награды?)$/i.test(
          String(subsection.titleEn || subsection.title || "").trim()
        )
      );
      const rows = rewardsSubsections.length
        ? rewardsSubsections.reduce(
            (sum, subsection) => sum + (subsection.dataRows || 0),
            0
          )
        : module.dataRows || 0;
      if (!rows) return false;
      const row = flatRow(
        module,
        "domain-property-rewards",
        "Rewards (Properties)",
        rows,
        20,
        10,
        "row"
      );
      if (!row) return false;
      return [row];
    }
    return null;
  }

  // Editor mode for Domains.  The Domain sheet is not part of the generic
  // 2.2 content table, so the view-side domainRows() was never used when a
  // writer edited a domain module.  Score only the added units here.
  function editorDomainRows(module, kind, base, moduleDelta) {
    const rows = [];
    const title = String(module.titleEn || module.title || "").trim();

    // Properties/Details of a domain: the "Rewards" table is paid 20 per row
    // (localization 10 for the block).  Only rows inside that table count, not
    // the other tables the writer may have pasted at the same time.
    if (/^(properties|details)$/i.test(title)) {
      // Inner sections are scored one by one in the subsection loop.
      if ((module.subsections || []).length) return rows;
      const rewardsSubsection = (module.subsections || []).find((subsection) =>
        /^(rewards?|награды?)$/i.test(
          String(subsection.titleEn || subsection.title || "").trim()
        )
      );
      let addedRows = 0;
      if (rewardsSubsection) {
        const baseContent =
          (base.subsections[rewardsSubsection.key] &&
            base.subsections[rewardsSubsection.key].content) ||
          emptyContent();
        const subsectionDelta = diffUnits(
          baseContent,
          rewardsSubsection.content || emptyContent(),
          "custom"
        );
        // Table headers are not paid; addedDataRows already excludes a row
        // only when it really looks like a header.
        addedRows =
          subsectionDelta.addedDataRows != null
            ? subsectionDelta.addedDataRows
            : Math.max(
                0,
                (subsectionDelta.addedRows || 0) -
                  (subsectionDelta.addedTables || 0)
              );
      } else {
        addedRows =
          moduleDelta.addedDataRows != null
            ? moduleDelta.addedDataRows
            : Math.max(
                0,
                (moduleDelta.addedRows || 0) - (moduleDelta.addedTables || 0)
              );
      }
      if (!addedRows) return rows;
      const rule = {
        id: "domain-property-rewards",
        sections: ["Rewards"],
        reward: { variants: [{ unit: "row", min: 20, max: 20 }] },
        localization: { variants: [{ unit: "row", min: 10, max: 10 }] }
      };
      rows.push({
        rule,
        key: `edit|${module.key}|domain-property-rewards`,
        quantity: addedRows,
        reward: { min: addedRows * 20, max: addedRows * 20 },
        localization: { min: addedRows * 10, max: addedRows * 10 },
        delta: moduleDelta
      });
      return rows;
    }

    const fixed = domainRows(module, kind);
    if (Array.isArray(fixed) && fixed.length) {
      for (const row of fixed) {
        const units = editorAddedUnits(row.rule, moduleDelta);
        if (!units) continue;
        const key = `edit|${module.key}|${row.key}`;
        rows.push({
          ...row,
          key,
          quantity: units,
          reward: amountFor(row.rule, units, false, key),
          localization: localizationAmountFor(row.rule, units, key, module),
          delta: moduleDelta
        });
      }
    }
    return rows;
  }

  // Fallback for a subsection that has no dedicated handler: use the 2.2
  // rules exactly as the generic module loop does.
  function genericSubsectionRows(subsection, candidates, allModules) {
    const rules = findRulesForModule(subsection, candidates, allModules || []);
    const rows = [];
    for (const rule of rules) {
      const key = `${subsection.key}|${rule.id}`;
      const media = isMediaRule(rule) ? mediaAmounts(subsection) : null;
      if (isMediaRule(rule) && !media) continue;
      const quantity = media
        ? media.quantity
        : state.qty[key] != null
          ? state.qty[key]
          : suggestQuantity(rule, subsection, null);
      rows.push({
        rule,
        key,
        quantity,
        reward: media ? media.reward : amountFor(rule, quantity, false, key),
        localization: media
          ? media.localization
          : localizationAmountFor(rule, quantity, key, subsection)
      });
    }
    return rows;
  }

  function questRows(module, menu, candidates, allModules) {
    if (!isPropertiesModule(module)) return null;
    const rows = [];
    for (const subsection of module.subsections || []) {
      const title = normalise(subsection.titleEn || subsection.title || "");
      const raw = normalise(subsection.title || "");
      let row = null;
      if (/dialogue|диалог/.test(title) || /диалог/.test(raw)) {
        continue;
      }
      if (/information.*quest|quest info|информаци.*задани/.test(title) || /информаци.*задани/.test(raw)) {
        row = flatRow(module, `quest-properties-${subsection.key}`, "Properties", 1, 50, 30);
      } else if (/starting location|начальная точка/.test(title) || /начальная точка/.test(raw)) {
        row = flatRow(module, `quest-start-${subsection.key}`, "Starting Location", 1, 20, 10);
      } else if (/quest objectives|цели задания/.test(title) || /цели задания/.test(raw)) {
        row = flatRow(module, `quest-objectives-${subsection.key}`, "Quest objectives", 1, 50, 50);
      } else if (/reward/.test(title) || /награ/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = flatRow(
          module,
          `quest-rewards-${subsection.key}`,
          "Rewards (for quest chapters)",
          quantity,
          10,
          5,
          "quest"
        );
      } else if (/achievement|достижени/.test(title) || /достижени/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = flatRow(
          module,
          `quest-achievements-${subsection.key}`,
          "Achievements",
          quantity,
          10,
          5,
          "achievement"
        );
      } else if (/(related|связанн)/.test(title) || /связанн/.test(raw)) {
        row = flatRow(
          module,
          `quest-related-${subsection.key}`,
          subsection.titleEn || "Related",
          1,
          20,
          10
        );
      } else if (menu === "Travelers' Tales" && /diary|дневник/.test(title)) {
        row = flatRow(module, `diary-${subsection.key}`, "Diary entry", 1, 10, 10);
      }
      if (row) {
        rows.push(row);
        continue;
      }
      rows.push(...genericSubsectionRows(subsection, candidates, allModules));
    }
    return rows;
  }

  function offeringRows(module, candidates, allModules) {
    if (!isPropertiesModule(module)) return null;
    const rows = [];
    for (const subsection of module.subsections || []) {
      const title = normalise(subsection.titleEn || subsection.title || "");
      const raw = normalise(subsection.title || "");
      let row = null;
      if (/offering|подношени/.test(title) || /подношени/.test(raw)) {
        const dataRows = subsection.dataRows || 0;
        const columns = subsection.maxColumns || 0;
        let orig = 100;
        let loc = 70;
        if (dataRows > 15 || (columns > 3 && dataRows > 10)) {
          orig = 200;
          loc = 140;
        } else if (dataRows >= 10) {
          orig = 150;
          loc = 100;
        }
        row = flatRow(module, `offering-${subsection.key}`, "Offering", 1, orig, loc);
      } else if (/world quest|задания мира/.test(title) || /задания мира/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = flatRow(
          module,
          `world-quests-${subsection.key}`,
          "World Quests",
          quantity,
          10,
          5,
          "quest"
        );
      } else if (/chronicle|хроник/.test(title) || /хроник/.test(raw)) {
        row = flatRow(module, `chronicles-${subsection.key}`, "Chronicles", 1, 20, 10);
      }
      if (row) {
        rows.push(row);
        continue;
      }
      rows.push(...genericSubsectionRows(subsection, candidates, allModules));
    }
    return rows;
  }

  function dressingRows(module, menu, candidates, allModules) {
    if (module.isDescription) return [flatRow(module, "dressing-description", "Description", 1, 100, 100)].filter(Boolean);
    if (isDescriptionModule(module)) {
      return [flatRow(module, "dressing-description", "Description", 1, 100, 100)];
    }
    if (
      (menu === "Costumes" || menu === "Character Outfits") &&
      isPropertiesModule(module)
    ) {
      const tables = countTables(module.element || module.content);
      if (tables) {
        return [flatRow(module, "costume-shop", "Shop", tables, 20, 10, "table")].filter(Boolean);
      }
    }
    return null;
  }

  function echoRows(module) {
    if (!isPropertiesModule(module)) return null;
    return [flatRow(module, "echo-challenge", "Challenge Information", 1, 50, 50)];
  }

  function recommendedCharactersRows(module) {
    const entries = ((module.content && module.content.entries) || []).filter(
      (entry) => entry && entry.name
    );
    const quantity = module.dataRows || entries.length || module.listItems || 0;
    return quantity
      ? [
          flatRow(
            module,
            "recommended-characters",
            "Recommended Characters",
            quantity,
            50,
            40,
            "character"
          )
        ]
      : null;
  }

  function resourcesRows(module, candidates, allModules) {
    if (!isPropertiesModule(module)) return null;
    const rows = [];
    for (const subsection of module.subsections || []) {
      if (!subsection.textLength && !subsection.tables) continue;
      const title = normalise(subsection.titleEn || subsection.title || "");
      const raw = normalise(subsection.title || "");
      let row = null;
      if (/events|событи/.test(title) || /событи/.test(raw)) {
        row = flatRow(module, `resource-event-${subsection.key}`, "Events", 1, 100, 70);
      } else if (/cooking|alchemy|forging|приготовлени|алхими|ковк/.test(title) || /приготовлени|алхими|ковк/.test(raw)) {
        row = flatRow(module, `resource-craft-${subsection.key}`, "Cooking/Alchemy/Forging", 1, 50, 40);
      } else if (/tutorials|обучени/.test(title) || /обучени/.test(raw)) {
        // Tutorials are counted per table row: 10 points each (interface
        // screenshot with 4 rows = 40).  Localization stays 10 per section.
        const tutorialRows = subsection.dataRows || 0;
        row = flatRow(
          module,
          `resource-tutorial-${subsection.key}`,
          "Tutorials",
          tutorialRows || 1,
          10,
          10,
          tutorialRows ? "row" : "flat"
        );
        if (row && tutorialRows) row.localization = { min: 10, max: 10 };
      } else if (
        /source|ascension|acension|location|shop|related items|animations|ost|tutorials|получени|возвышени|местоположени|магазин|обмен|связанные предметы|анимаци|обучени/.test(
          title
        ) ||
        /получени|возвышени|местоположени|магазин|обмен|связанные предметы|анимаци|обучени/.test(raw)
      ) {
        row = flatRow(
          module,
          `resource-property-${subsection.key}`,
          subsection.titleEn || "Properties",
          1,
          20,
          10
        );
      }
      if (row) {
        rows.push(row);
        continue;
      }
      rows.push(...genericSubsectionRows(subsection, candidates, allModules));
    }
    return rows;
  }

  function isOverviewModule(module, menu) {
    if (menu !== "Nations" && menu !== "Definitions") return false;
    if (!isPropertiesModule(module)) return false;
    const subsections = module.subsections || [];
    const hasRelations = subsections.some((subsection) =>
      /relationships|related items|связи|связанные предметы/i.test(
        subsection.titleEn || subsection.title || ""
      )
    );
    if (hasRelations) return false;
    return (
      subsections.length >= 5 ||
      (module.sections || 0) >= 5 ||
      (module.textLength || 0) > 5000
    );
  }

  function overviewRow(module) {
    const big =
      (module.subsections || []).length >= 10 ||
      (module.headingCount || 0) >= 10 ||
      (module.sections || 0) >= 10 ||
      (module.listItems || 0) > 60 ||
      (module.textLength || 0) > 8000;
    return flatRow(module, "overview", "Overview", 1, big ? 200 : 100, big ? 140 : 70);
  }

  // Teyvat Dictionary → Definitions → Locations (filter "Название места"):
  // the Overview/Details module is paid 20 per functional row (10 for
  // localization).
  // Other definitions keep the 100–200 size-based rate.
  const PLACE_NAME_FILTERS = new Set([
    "название места",
    "place name",
    "place names",
    "location",
    "locations"
  ]);

  function pageHasPlaceNameFilter(page) {
    const filters = page && page.filter_values;
    if (!filters) return false;
    for (const group of Object.values(filters)) {
      for (const type of (group && group.value_types) || []) {
        if (!type) continue;
        if (String(type.mi18n_key || "") === "filter_3022") return true;
        if (PLACE_NAME_FILTERS.has(String(type.value || "").trim().toLowerCase())) {
          return true;
        }
      }
    }
    return false;
  }

  function documentShowsPlaceNameFilter(doc) {
    if (!doc) return false;
    for (const node of doc.querySelectorAll(
      ".detail-header-common-tag .c-entry-tag-item, .c-entry-tag-item, [class*='entry-tag-item']"
    )) {
      if (PLACE_NAME_FILTERS.has((node.textContent || "").trim().toLowerCase())) {
        return true;
      }
    }
    return false;
  }

  function domShowsPlaceNameFilter() {
    if (documentShowsPlaceNameFilter(document)) return true;
    // The editor does not render the article tags; its "Preview" iframe does.
    // Read the same-origin preview document when it is open.
    for (const frame of document.querySelectorAll("iframe")) {
      try {
        if (documentShowsPlaceNameFilter(frame.contentDocument)) return true;
      } catch (_) {
        /* cross-origin or not loaded yet */
      }
    }
    return false;
  }

  function pageHasOtherFilter(page) {
    const filters = page && page.filter_values;
    if (!filters) return false;
    for (const group of Object.values(filters)) {
      for (const type of (group && group.value_types) || []) {
        if (!type) continue;
        const key = String(type.mi18n_key || "").trim();
        const value = String(type.value || "").trim();
        if (!key && !value) continue;
        if (key === "filter_3022") continue;
        if (PLACE_NAME_FILTERS.has(value.toLowerCase())) continue;
        return true;
      }
    }
    return false;
  }

  function placeNameFilterState() {
    const pages = [];
    if (state.auditData && state.auditData.newPage) pages.push(state.auditData.newPage);
    if (state.entryData && state.entryData.page) pages.push(state.entryData.page);
    if (state.entryEnglish && state.entryEnglish.page) pages.push(state.entryEnglish.page);
    let known = false;
    let other = false;
    for (const page of pages) {
      if (!page || !page.filter_values) continue;
      known = true;
      if (pageHasPlaceNameFilter(page)) return "yes";
      if (pageHasOtherFilter(page)) other = true;
    }
    // The article header is authoritative: the API often returns empty filters
    // for the English version of a place article, while the page still shows
    // the "Locations" tag.
    if (domShowsPlaceNameFilter()) return "yes";
    // A known non-place filter never uses the place rate.  In the editor the
    // empty published filters are not proof (the draft filter is hidden), so
    // there the structure decides.
    if (known && other) return "no";
    // In the audit and the editor the filters can be empty while the article is
    // still a place (the English audit page only has the tag inside its entry
    // iframe, which may not be ready yet), so the structure decides there.
    if (known && !isEditorPage() && !auditIdFromUrl()) return "no";
    return "unknown";
  }

  function isLocationDefinitionArticle() {
    return placeNameFilterState() === "yes";
  }

  function isDefinitionsMenu(menu) {
    const text = String(menu || "").trim();
    if (/^(definitions|teyvats dictionary)$/i.test(text)) return true;
    return candidatesFor(text).some(
      (candidate) =>
        candidate.category === "teyvat dictionary" &&
        candidate.subcategory === "definitions"
    );
  }

  // The Overview unit is a functional table row, not a whole table: a table
  // may hold a words-only title row plus several rows with entries.
  function overviewPlateCount(module) {
    if (module.linkedRows != null) return Number(module.linkedRows) || 0;
    // Older stored baselines only have the table count.
    const direct = Number(module.linkedTables);
    if (Number.isFinite(direct) && direct > 0) return direct;
    return (module.subsections || []).reduce(
      (sum, item) =>
        sum +
        (item.linkedRows != null
          ? Number(item.linkedRows) || 0
          : Number(item.linkedTables) || 0),
      0
    );
  }

  function overviewHeadingCount(module) {
    return (
      (module.subsections || []).length ||
      Number(module.headingCount) ||
      (module.headings || []).length ||
      Number(module.sections) ||
      0
    );
  }

  function moduleHasRelationsSection(module) {
    return (module.subsections || []).some((subsection) =>
      /relationships|related items|связи|связанные предметы/i.test(
        subsection.titleEn || subsection.title || ""
      )
    );
  }

  // A place definition's Overview is a list of functional tables (one per
  // section).  This structure, not the localised module name, identifies the
  // section.  Heading-only helper tables and editor placeholders are not
  // counted, so they cannot make the module look like prose.
  function isTableBasedOverview(module) {
    const plates = overviewPlateCount(module);
    if (plates < 3) return false;
    return !moduleHasRelationsSection(module);
  }

  function isOverviewLikeModule(module, menu) {
    if (!isDefinitionsMenu(menu)) return false;
    if (moduleHasRelationsSection(module)) return false;
    const title = String(module.titleEn || module.title || "").trim();
    if (
      /^(media|video collection|gallery|attributes|timeline|additional information|related items|related quests|related npcs|related regions|related affiliations|relationships)\b/i.test(
        title
      )
    ) {
      return false;
    }
    // Media entries with an image (image + link/date + description) form
    // their own rule; do not mistake such a module for a table-based Overview.
    // A place Overview may still count link-only fragments, so mediaLink alone
    // is not a reason to reject it.
    if ((Number(module.mediaRich) || 0) > 0) {
      return false;
    }
    // A known place-name definition: any table in the module is an Overview
    // plate, including a small module that the structural threshold misses.
    if (isLocationDefinitionArticle() && overviewPlateCount(module) > 0) return true;
    if (isTableBasedOverview(module)) return true;
    if (/^(properties|details|overview)$/i.test(title)) return true;
    if (isPropertiesModule(module)) return true;
    // Large prose Overview with an unknown localised title.
    return overviewHeadingCount(module) >= 5 || (Number(module.textLength) || 0) > 5000;
  }

  function usesLocationOverviewRate(module, menu) {
    if (menu != null && !isDefinitionsMenu(menu)) return false;
    const filter = placeNameFilterState();
    if (filter === "no") return false;
    if (isTableBasedOverview(module)) return true;
    return filter === "yes" && overviewPlateCount(module) > 0;
  }

  function overviewRuleForSize(module) {
    const big =
      overviewHeadingCount(module) >= 10 ||
      overviewPlateCount(module) >= 10 ||
      (Number(module.textLength) || 0) > 8000;
    const original = big ? 200 : 100;
    const localization = big ? 140 : 70;
    return {
      id: "2.2-r104",
      sections: ["Overview"],
      reward: {
        raw: String(original),
        variants: [{ unit: "flat", min: original, max: original, note: "" }],
        tiers: [],
        thresholds: []
      },
      localization: {
        raw: String(localization),
        variants: [{ unit: "flat", min: localization, max: localization, note: "" }],
        tiers: [],
        thresholds: []
      }
    };
  }

  function locationOverviewRule() {
    return {
      id: "2.2-r104-location",
      sections: ["Overview"],
      reward: {
        raw: "20 per functional row",
        variants: [{ unit: "tableRow", min: 20, max: 20, note: "" }],
        tiers: [],
        thresholds: []
      },
      localization: {
        raw: "10 per functional row",
        variants: [{ unit: "tableRow", min: 10, max: 10, note: "" }],
        tiers: [],
        thresholds: []
      }
    };
  }

  function locationOverviewRow(module) {
    const plates = Math.max(1, overviewPlateCount(module));
    return flatRow(module, "overview", "Overview", plates, 20, 10, "tableRow");
  }

  function overviewRowFor(module, menu) {
    return usesLocationOverviewRate(module, menu)
      ? locationOverviewRow(module)
      : overviewRow(module);
  }

  function computeAnalysis() {
    const analysis = state.analysis;
    if (!analysis) return null;
    const mode = MODES[state.mode] || MODES.first;
    const candidates = candidatesFor(analysis.menu);
    const checklistRows = checklistFor(analysis.entryId);
    const checklist = checklistScope(checklistRows);
    const checklistOnly = Boolean(checklist && checklist.kind === "game_mechanics");
    const modules = [];
    let contentMin = 0;
    let contentMax = 0;
    let localizationMin = 0;
    let localizationMax = 0;
    const warnings = [];
    const tableWarnings = currentTableColumnWarnings();
    if (tableWarnings.length) {
      warnings.push(tableColumnsWarningText(tableWarnings));
    }
    const quoteWarning = typographicQuoteWarning(
      [
        ...(analysis.modules || []).map((module) =>
          module.content && module.content.text ? module.content.text : ""
        ),
        (document.querySelector(".detail-header-common-describe") || {}).innerText || ""
      ].join("\n")
    );
    if (quoteWarning) warnings.push(quoteWarning);

    if (!candidates.length) {
      warnings.push(
        analysis.menu
          ? `${t(
              "warn.noRates",
              "Для этой категории в правилах 2.2 нет ставок."
            )} (${analysis.menu})`
          : t(
              "warn.noCategory",
              "Категория статьи не определена — выберите её вручную."
            )
      );
    }

    // Game Mechanics: the check list is the whole article reward.  The value
    // is duplicated into both variants (original and localization).
    if (checklistOnly) {
      const total = roundReward(checklistOnlyTotal(checklist));
      const label = `${checklist.sheet} — вся статья`;
      const rule = {
        id: `checklist-${checklist.sheet}`,
        sections: [label],
        reward: { variants: [{ unit: "flat", min: total, max: total }] },
        localization: { variants: [{ unit: "flat", min: total, max: total }] }
      };
      const module = {
        key: `checklist-${checklist.sheet}`,
        id: "",
        virtual: true,
        title: label,
        titleEn: checklist.sheet,
        subsections: []
      };
      modules.push({
        module,
        included: true,
        rows: [
          {
            rule,
            key: `checklist-${checklist.sheet}`,
            quantity: 1,
            reward: { min: total, max: total },
            localization: { min: total, max: total }
          }
        ],
        min: total,
        max: total,
        locMin: total,
        locMax: total,
        checklist: true
      });
      return {
        analysis,
        mode,
        candidates,
        modules,
        contentMin: total,
        contentMax: total,
        localizationMin: total,
        localizationMax: total,
        mixedMin: total,
        mixedMax: total,
        anyTranslation: false,
        totalMin: total,
        totalMax: total,
        originalMin: total,
        originalMax: total,
        checklist,
        checklistOnly: false,
        wholeArticle: true,
        warnings
      };
    }

    const specialLore = isSpecialLoreAuthor();
    const domainKind =
      analysis.menu === "Domain" ? domainKindForAnalysis(analysis) : "";
    let loreModule =
      analysis.menu === "Character Archive"
        ? null
        : analysis.modules.find((module) => isLoreModuleTitle(module)) || null;
    // For nations the lore text lives in the Archon Quests module; the empty
    // "Lore" placeholder is not the actual text.
    if (!loreModule || countLoreWords(loreModule) === 0) {
      const archon = analysis.modules.find((module) =>
        /^archon quests$/i.test(String(module.titleEn || "").trim())
      );
      if (archon) loreModule = archon;
    }

    for (const module of analysis.modules) {
      if (isQuestMenu(analysis.menu) && isDialogueModule(module)) continue;
      const included = state.include[module.key] !== false;
      const rules =
        mode.useRules && !module.emptyEditor
          ? findRulesForModule(module, candidates, analysis.modules)
          : [];
      const rows = [];
      let moduleMin = 0;
      let moduleMax = 0;
      let moduleLocMin = 0;
      let moduleLocMax = 0;
      let challengeAdded = false;
      const isLoreModule = Boolean(
        (checklist &&
          checklist.kind === "lore" &&
          isLoreModuleTitle(module)) ||
          (specialLore && module === loreModule)
      );
      const hasContent = moduleHasContent(module);
      const staffZero =
        state.staffZero[module.key] === true ||
        state.notificationModules[module.key] === true;
      const ascendReuse = state.ascendReuse[module.key] === true;

      if (included && hasContent && !staffZero) {
        if (!mode.useRules) {
          moduleMin = state.mode === "unpublished" ? 100 : 10;
          moduleMax = moduleMin;
          moduleLocMin = moduleMin;
          moduleLocMax = moduleMin;
        } else {
          let special = null;
          if (isMediaModule(module)) {
            const media = mediaModuleAmounts(module);
            special = media
              ? [
                  {
                    rule: mediaModuleRule(),
                    key: `${module.key}|media-module`,
                    quantity: media.quantity,
                    reward: media.reward,
                    localization: media.localization
                  }
                ]
              : false;
          } else if (isQuestMenu(analysis.menu)) {
            special = questRows(module, analysis.menu, candidates, analysis.modules);
            if (
              !special &&
              /^gallery$/i.test(String(module.titleEn || module.title || "").trim())
            ) {
              special = [
                flatRow(
                  module,
                  "quest-gallery",
                  "Gallery",
                  module.galleryItems || 1,
                  10,
                  10,
                  "image"
                )
              ];
            }
          } else if (analysis.menu === "Offering System") {
            special = offeringRows(module, candidates, analysis.modules);
          } else if (analysis.menu === "Echo") {
            special = echoRows(module);
          } else if (analysis.menu === "Domain") {
            special = domainRows(module, domainKind);
          } else if (analysis.menu === "Teyvat's Resources") {
            special = resourcesRows(module, candidates, analysis.modules);
          } else if (
            (analysis.menu === "Weapons" || analysis.menu === "Artifacts") &&
            /рекомендац|recommend/i.test(module.titleEn || module.title || "")
          ) {
            special = recommendedCharactersRows(module);
          } else if (isDressingMenu(analysis.menu)) {
            special = dressingRows(module, analysis.menu, candidates, analysis.modules);
          } else if (isTimelineModule(module)) {
            special = [flatRow(module, "timeline", "Timeline", 1, 100, 60)].filter(Boolean);
          } else if (
            analysis.menu === "Character Archive" &&
            isCharacterLoreModule(module)
          ) {
            special = characterLoreRows(module);
          } else if (
            analysis.menu === "Character Archive" &&
            /^voice-over$/i.test(String(module.titleEn || "").trim())
          ) {
            special = [flatRow(module, "voice-over-full", "Voice-Over", 1, 300, 300)];
          } else if (analysis.menu === "Firearm") {
            special = firearmRows(module);
          } else if (
            isOverviewModule(module, analysis.menu) ||
            isOverviewLikeModule(module, analysis.menu)
          ) {
            special = [overviewRowFor(module, analysis.menu)].filter(Boolean);
          }

          if (special === false) {
            // The menu-specific scorer handled this module and decided it is
            // not rewarded for this domain subtype (e.g. Trials in a Quest
            // Domain).  Do not fall back to the generic rules.
          } else if (special && special.length) {
            for (const row of special) {
              moduleMin += row.reward.min;
              moduleMax += row.reward.max;
              moduleLocMin += row.localization.min;
              moduleLocMax += row.localization.max;
              rows.push(row);
            }
          } else if (isLoreModule) {
            // Covered by the Lore check-list block below.
          } else {
            // A module can contain several reward sections (Relationships,
            // Related Quests, Related Items…).  Prefer those over the generic
            // module-level rate so each section is counted separately.
            const subsectionRows = [];
            for (const subsection of module.subsections || []) {
              let subRules = findRulesForModule(subsection, candidates, analysis.modules);
              if (isRecommendationsModule(module)) {
                subRules = subRules.filter(
                  (rule) =>
                    !ruleHasSection(rule, "Icon & Description") &&
                    !ruleHasSection(rule, "Attributes")
                );
              }
              // "Properties-Guest Challenge" contains the generic word
              // "Properties"; do not also match "Properties-Dynamic Skin" for
              // the same challenge subsection.
              if (analysis.menu === "Character Cards") {
                const challengeTitle =
                  /Character Invitation Challenge|Properties-Guest Challenge/i.test(
                    subsection.titleEn || subsection.title || ""
                  );
                if (challengeTitle) {
                  subRules = subRules.filter((rule) => !ruleHasSection(rule, "Dynamic Skin"));
                }
              }

              // Known members of an affiliation are relationships.
              if (
                analysis.menu === "Affiliations" &&
                /known|известные/i.test(subsection.titleEn || subsection.title || "")
              ) {
                const quantity = subsection.dataRows || subsection.rows || 0;
                const row = flatRow(
                  module,
                  `affiliation-members-${subsection.key}`,
                  "Relationships",
                  quantity,
                  30,
                  20,
                  "relationship"
                );
                if (row) {
                  moduleMin += row.reward.min;
                  moduleMax += row.reward.max;
                  moduleLocMin += row.localization.min;
                  moduleLocMax += row.localization.max;
                  subsectionRows.push({ ...row, subsection });
                }
                continue;
              }

              for (const rule of subRules) {
                if (analysis.menu === "Character Cards" && isChallengeRule(rule)) {
                  if (challengeAdded) continue;
                  challengeAdded = true;
                  const key = `${module.key}|cc-challenges`;
                  const combo = {
                    id: "cc-challenges",
                    sections: ["Friendly Fracas + Serious Showdown"],
                    reward: { variants: [{ unit: "flat", min: 150, max: 150 }] },
                    localization: { variants: [{ unit: "flat", min: 100, max: 100 }] }
                  };
                  const reward = { min: 150, max: 150 };
                  const localization = { min: 100, max: 100 };
                  moduleMin += reward.min;
                  moduleMax += reward.max;
                  moduleLocMin += localization.min;
                  moduleLocMax += localization.max;
                  subsectionRows.push({
                    rule: combo,
                    key,
                    quantity: 1,
                    reward,
                    localization,
                    subsection
                  });
                  continue;
                }
                const key = `${subsection.key}|${rule.id}`;
                const media = isMediaRule(rule) ? mediaAmounts(subsection) : null;
                const recommendation = media ? null : recommendationAmounts(rule, module);
                let quantity = media
                  ? media.quantity
                  : recommendation
                    ? recommendation.quantity
                    : state.qty[key] != null
                      ? state.qty[key]
                      : suggestQuantity(rule, subsection, null);
                let reward = media
                  ? media.reward
                  : recommendation
                    ? recommendation.reward
                    : amountFor(rule, quantity, false, key);
                let localization = media
                  ? media.localization
                  : recommendation
                    ? recommendation.localization
                    : localizationAmountFor(rule, quantity, key, module);
                if (isOverviewRule(rule)) {
                  const overview = overviewRowFor(module, analysis.menu);
                  if (overview) {
                    quantity = overview.quantity;
                    reward = overview.reward;
                    localization = overview.localization;
                  }
                }
                if (analysis.menu === "Books" && ruleHasSection(rule, "Text")) {
                  quantity = 1;
                  reward = amountFor(rule, 1, false, key);
                  localization = localizationAmountFor(rule, 1, key, module);
                }
                moduleMin += reward.min;
                moduleMax += reward.max;
                moduleLocMin += localization.min;
                moduleLocMax += localization.max;
                subsectionRows.push({ rule, key, quantity, reward, localization, subsection });
              }
            }

            if (subsectionRows.length) {
              rows.push(...subsectionRows);
            } else {
              for (const rule of rules) {
                if (analysis.menu === "Character Cards" && isChallengeRule(rule)) {
                  if (challengeAdded) continue;
                  challengeAdded = true;
                  const key = `${module.key}|cc-challenges`;
                  const combo = {
                    id: "cc-challenges",
                    sections: ["Friendly Fracas + Serious Showdown"],
                    reward: { variants: [{ unit: "flat", min: 150, max: 150 }] },
                    localization: { variants: [{ unit: "flat", min: 100, max: 100 }] }
                  };
                  const reward = { min: 150, max: 150 };
                  const localization = { min: 100, max: 100 };
                  moduleMin += reward.min;
                  moduleMax += reward.max;
                  moduleLocMin += localization.min;
                  moduleLocMax += localization.max;
                  rows.push({ rule: combo, key, quantity: 1, reward, localization });
                  continue;
                }
                const key = `${module.key}|${rule.id}`;
                const recommendation = recommendationAmounts(rule, module);
                const media = recommendation
                  ? null
                  : isMediaRule(rule)
                    ? mediaAmounts(module)
                    : null;
                let quantity = recommendation
                  ? recommendation.quantity
                  : media
                    ? media.quantity
                    : state.qty[key] != null
                      ? state.qty[key]
                      : suggestQuantity(rule, module, null);
                let reward = recommendation
                  ? recommendation.reward
                  : media
                    ? media.reward
                    : amountFor(rule, quantity, false, key);
                let localization = recommendation
                  ? recommendation.localization
                  : media
                    ? media.localization
                    : localizationAmountFor(rule, quantity, key, module);
                if (isOverviewRule(rule)) {
                  const overview = overviewRowFor(module, analysis.menu);
                  if (overview) {
                    quantity = overview.quantity;
                    reward = overview.reward;
                    localization = overview.localization;
                  }
                }
                if (analysis.menu === "Books" && ruleHasSection(rule, "Text")) {
                  quantity = 1;
                  reward = amountFor(rule, 1, false, key);
                  localization = localizationAmountFor(rule, 1, key, module);
                }
                moduleMin += reward.min;
                moduleMax += reward.max;
                moduleLocMin += localization.min;
                moduleLocMax += localization.max;
                rows.push({ rule, key, quantity, reward, localization });
              }
            }

            if (!rows.length) {
              const manual = Math.max(0, Number(state.manual[module.key]) || 0);
              if (manual) {
                moduleMin += manual;
                moduleMax += manual;
                moduleLocMin += manual;
                moduleLocMax += manual;
              }
            }
          }
        }
      }

      // Base content is worth points in every article, even when the rule
      // sheet has no entry for the category: Abstract 10, Attributes 10,
      // Gallery 10 per image.
      if (included && !staffZero && hasContent && !rows.length) {
        const title = String(module.titleEn || module.title || "").trim();
        let label = "";
        let quantity = 1;
        let unit = "flat";
        if (
          module.abstract ||
          String(module.id) === "0" ||
          /^(icons?\s*(&|and)\s*description|abstract)$/i.test(title)
        ) {
          label = "Icons & Description";
        } else if (isAttributesModule(module)) {
          label = "Attributes";
        } else if (/^gallery$/i.test(title)) {
          label = "Gallery";
          quantity = module.images || module.galleryItems || 0;
          unit = "image";
        }
        const row = label
          ? flatRow(module, "base-10", label, quantity, 10, 10, unit)
          : null;
        if (row) {
          moduleMin += row.reward.min;
          moduleMax += row.reward.max;
          moduleLocMin += row.localization.min;
          moduleLocMax += row.localization.max;
          rows.push(row);
        }
      }

      // Ascend with "use existing content in another language" is a
      // localization reward, not an original one.
      if (ascendReuse && isAscendModule(module)) {
        for (const row of rows) {
          row.reward = { min: row.localization.min, max: row.localization.max };
        }
        moduleMin = moduleLocMin;
        moduleMax = moduleLocMax;
      }

      contentMin += moduleMin;
      contentMax += moduleMax;
      localizationMin += moduleLocMin;
      localizationMax += moduleLocMax;
      modules.push({
        module,
        included,
        rows,
        manual: Math.max(0, Number(state.manual[module.key]) || 0),
        min: moduleMin,
        max: moduleMax,
        locMin: moduleLocMin,
        locMax: moduleLocMax,
        checklistLore: isLoreModule
      });
    }

    // Quests: the check list applies to the Dialogues section only.  The rest
    // of the article is counted module by module.  Dialogue value is the same
    // for the original and the localization.
    if (checklist && checklist.kind === "quest") {
      const dialogue = roundReward(checklistTotal(checklistRows, "dialogue"));
      if (dialogue > 0) {
        // Replace the rule-based dialogue reward with the check-list value;
        // adding it on top would count dialogues twice.
        const dialogueModules = modules.filter(isDialogueComputed);
        if (dialogueModules.length) {
          const weights = dialogueModules.map((row) => Math.max(1, row.max || 0));
          const weightSum = weights.reduce((sum, value) => sum + value, 0);
          let remaining = dialogue;
          dialogueModules.forEach((row, index) => {
            const value =
              index === dialogueModules.length - 1
                ? remaining
                : Math.round((dialogue * weights[index]) / weightSum);
            remaining -= value;
            contentMin -= row.min;
            contentMax -= row.max;
            localizationMin -= row.locMin;
            localizationMax -= row.locMax;
            row.rows = [
              {
                rule: {
                  id: `checklist-dialogue-${index}`,
                  sections: [t("checklist.dialogue", "Dialogue (check list)")],
                  reward: { variants: [{ unit: "flat", min: value, max: value }] },
                  localization: {
                    variants: [{ unit: "flat", min: value, max: value }]
                  }
                },
                key: "checklist-dialogue",
                quantity: 1,
                reward: { min: value, max: value },
                localization: { min: value, max: value }
              }
            ];
            row.min = value;
            row.max = value;
            row.locMin = value;
            row.locMax = value;
            row.checklist = true;
            contentMin += value;
            contentMax += value;
            localizationMin += value;
            localizationMax += value;
          });
        } else {
          const rule = {
            id: "checklist-dialogue",
            sections: [t("checklist.dialogue", "Dialogue (check list)")],
            reward: { variants: [{ unit: "flat", min: dialogue, max: dialogue }] },
            localization: { variants: [{ unit: "flat", min: dialogue, max: dialogue }] }
          };
          const module = {
            key: "checklist-dialogue",
            id: "",
            virtual: true,
            title: "Диалоги (чек-лист)",
            titleEn: "Dialogue",
            subsections: []
          };
          modules.push({
            module,
            included: true,
            rows: [
              {
                rule,
                key: "checklist-dialogue",
                quantity: 1,
                reward: { min: dialogue, max: dialogue },
                localization: { min: dialogue, max: dialogue }
              }
            ],
            min: dialogue,
            max: dialogue,
            locMin: dialogue,
            locMax: dialogue,
            checklist: true
          });
          contentMin += dialogue;
          contentMax += dialogue;
          localizationMin += dialogue;
          localizationMax += dialogue;
        }
      }
    }

    // Sections paid as lore by the "Lore" sheet: Events (Definitions),
    // Archon Quests (Definitions/Country), Areas (Definitions), Buildings
    // (Groups) and the Lore module itself.
    if (checklist && checklist.kind === "lore") {
      const loreRows = checklistRows.filter((row) => !row.kind || row.kind === "lore");
      if (loreRows.length) {
        const loreLabel = t("checklist.lore", "Lore (check list)");
        let applied = 0;
        for (const item of modules) {
          if (item.module.virtual || !item.included || !moduleHasContent(item.module)) {
            continue;
          }
          const kind = moduleLoreKind(item, analysis.menu);
          if (!kind) continue;
          const value = roundReward(loreRowValue(loreRows, kind));
          if (!value) continue;
          contentMin -= item.min;
          contentMax -= item.max;
          localizationMin -= item.locMin;
          localizationMax -= item.locMax;
          item.rows = [
            {
              rule: {
                id: `checklist-lore-${kind}`,
                sections: [loreLabel],
                reward: { variants: [{ unit: "flat", min: value, max: value }] },
                localization: {
                  variants: [{ unit: "flat", min: value, max: value }]
                }
              },
              key: "checklist-lore",
              quantity: 1,
              reward: { min: value, max: value },
              localization: { min: value, max: value }
            }
          ];
          item.min = value;
          item.max = value;
          item.locMin = value;
          item.locMax = value;
          item.checklist = true;
          contentMin += value;
          contentMax += value;
          localizationMin += value;
          localizationMax += value;
          applied += 1;
        }
        // A large text block with images is often lore even when no rule
        // matched it; ask the writer to check the Lore sheet.
        if (
          modules.some(
            (item) =>
              !item.module.virtual &&
              item.module.textLength > 1500 &&
              (item.module.images || 0) >= 3 &&
              !(item.rows || []).length
          )
        ) {
          warnings.push(
            t(
              "warn.loreHeuristic",
              "A large text block with images may be lore. Check its reward in the Lore sheet."
            )
          );
        }
        if (!applied) {
          const total = roundReward(loreRowValue(loreRows, "lore"));
          if (total > 0) {
            const rule = {
              id: "checklist-lore",
              sections: [loreLabel],
              reward: { variants: [{ unit: "flat", min: total, max: total }] },
              localization: { variants: [{ unit: "flat", min: total, max: total }] }
            };
            modules.push({
              module: {
                key: "checklist-lore",
                id: "",
                virtual: true,
                title: loreLabel,
                titleEn: "Lore",
                subsections: []
              },
              included: true,
              rows: [
                {
                  rule,
                  key: "checklist-lore",
                  quantity: 1,
                  reward: { min: total, max: total },
                  localization: { min: total, max: total }
                }
              ],
              min: total,
              max: total,
              locMin: total,
              locMax: total,
              checklist: true
            });
            contentMin += total;
            contentMax += total;
            localizationMin += total;
            localizationMax += total;
          }
        }
      }
    }

    // The lore author 237301566 writes lore before it appears in the check
    // list, so their lore is paid by words: words × 0.8 for the original and
    // words × 0.8 × 0.7 for the localization.
    if (specialLore && loreModule) {
      const words = countLoreWords(loreModule);
      if (words > 0) {
        const original = roundReward(words * 0.8);
        const localization = roundReward(words * 0.8 * 0.7);
        const rule = {
          id: "special-lore-words",
          sections: [`Лор (${words} слов × 0,8)`],
          reward: { variants: [{ unit: "flat", min: original, max: original }] },
          localization: { variants: [{ unit: "flat", min: localization, max: localization }] }
        };
        const module = {
          key: "special-lore-words",
          id: "",
          virtual: true,
          title: "Лор (по словам автора)",
          titleEn: "Lore",
          subsections: []
        };
        modules.push({
          module,
          included: true,
          rows: [
            {
              rule,
              key: "special-lore-words",
              quantity: 1,
              reward: { min: original, max: original },
              localization: { min: localization, max: localization }
            }
          ],
          min: original,
          max: original,
          locMin: localization,
          locMax: localization,
          checklist: true
        });
        contentMin += original;
        contentMax += original;
        localizationMin += localization;
        localizationMax += localization;
      }
    }

    // Per-module translation checkbox: modules marked as localization contribute
    // their localization value, the rest keep the original one.  The result is
    // one "Сумма", not a third exclusive variant.
    let mixedMin = 0;
    let mixedMax = 0;
    let anyTranslation = false;
    for (const item of modules) {
      if (!item.included) continue;
      const translation = state.translation[item.module.key] === true;
      if (translation) anyTranslation = true;
      mixedMin += translation ? item.locMin : item.min;
      mixedMax += translation ? item.locMax : item.max;
    }

    return {
      analysis,
      mode,
      candidates,
      modules,
      contentMin,
      contentMax,
      localizationMin: roundReward(localizationMin),
      localizationMax: roundReward(localizationMax),
      mixedMin: roundReward(mixedMin),
      mixedMax: roundReward(mixedMax),
      anyTranslation,
      totalMin: roundReward(contentMin),
      totalMax: roundReward(contentMax),
      originalMin: roundReward(contentMin),
      originalMax: roundReward(contentMax),
      checklist,
      checklistOnly: false,
      warnings
    };
  }

  // ------------------------------------------------------------------ //
  // Rendering
  // ------------------------------------------------------------------ //

  function styles() {
    return `
      .hwgc-rw { display:flex; flex-direction:column; flex:1; min-height:0; color:#e9eef8; }
      .hwgc-rw-head { padding:4px 10px 0; }
      .hwgc-rw-title { font-size:12px; font-weight:800; letter-spacing:.2px; }
      .hwgc-rw-sub { font-size:9px; color:#91a0ba; margin-top:1px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-bar { display:flex; gap:4px; flex-wrap:wrap; align-items:center; padding:3px 12px 4px; }
      .hwgc-rw-mode { appearance:none; border:1px solid rgba(255,255,255,.12); cursor:pointer; padding:3px 6px; border-radius:6px; color:#a9b7cc; background:rgba(255,255,255,.04); font-size:9.5px; }
      .hwgc-rw-mode.active { color:#1a2130; background:#6d82ed; border-color:#6d82ed; font-weight:700; }
      .hwgc-rw-select { appearance:none; max-width:150px; padding:3px 6px; border-radius:6px; color:#e9eef8; background:#1b2539; border:1px solid rgba(255,255,255,.12); font-size:10px; }
      .hwgc-rw-toggle { display:inline-flex; align-items:center; gap:4px; color:#aab7cc; font-size:10px; cursor:pointer; user-select:none; }
      .hwgc-rw-toggle[hidden] { display:none; }
      .hwgc-rw-toggle input { accent-color:#6d82ed; }
      .hwgc-rw-summary { display:grid; grid-template-columns:repeat(auto-fit, minmax(90px, 1fr)); gap:2px 8px; margin:0 10px 4px; padding:5px 8px; border-radius:8px; background:linear-gradient(135deg,rgba(109,130,237,.16),rgba(109,130,237,.04)); border:1px solid rgba(109,130,237,.28); }
      @media (max-width: 360px) { .hwgc-rw-summary { grid-template-columns:1fr; } }
      .hwgc-rw-total { font-size:16px; font-weight:800; color:#c7a9ff; line-height:1.1; }
      .hwgc-rw-total.sum { color:#e9eef8; }
      .hwgc-rw-total.loc { color:#9fe0b4; }
      .hwgc-rw-total small { font-size:9px; font-weight:500; color:#aab7cc; margin-left:3px; }
      .hwgc-rw-break { display:flex; flex-wrap:wrap; gap:3px 8px; margin-top:3px; font-size:9px; color:#aab7cc; grid-column:1 / -1; }
      .hwgc-rw-break b { color:#e9eef8; font-weight:700; }
      .hwgc-rw-banner { margin:0 12px 5px; padding:5px 8px; border-radius:7px; color:#c3d1ff; background:rgba(125,147,245,.12); border:1px solid rgba(125,147,245,.26); font-size:10px; }
      .hwgc-rw-banner .hwgc-rw-warning-danger { margin:2px -2px; padding:4px 6px; border-radius:6px; color:#ffdede; background:rgba(232,72,72,.28); border:1px solid rgba(255,96,96,.62); }
      .hwgc-rw-banner[hidden] { display:none; }
      .hwgc-rw-list { flex:1; min-height:80px; overflow-y:auto; padding:0 10px 8px; overscroll-behavior:contain; }
      .hwgc-rw-list::-webkit-scrollbar { width:8px; }
      .hwgc-rw-list::-webkit-scrollbar-thumb { background:rgba(255,255,255,.16); border-radius:8px; }
      .hwgc-rw-mod { margin-bottom:5px; border-radius:8px; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); overflow:hidden; }
      .hwgc-rw-mod.off { opacity:.55; }
      .hwgc-rw-mod.virtual { border-style:dashed; }
      .hwgc-rw-mod.virtual .hwgc-rw-counts { color:#c7a9ff; }
      .hwgc-rw-mod-head { display:flex; align-items:center; gap:6px; padding:4px 7px; background:rgba(255,255,255,.035); border-bottom:1px solid rgba(255,255,255,.06); }
      .hwgc-rw-mod-title { font-size:11.5px; font-weight:700; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-mod-id { display:none; font-size:9px; color:#7886a0; margin-left:auto; white-space:nowrap; }
      .hwgc-rw-cap { font-size:9px; padding:1px 5px; border-radius:4px; color:#b9c8ff; background:rgba(109,130,237,.12); border:1px solid rgba(109,130,237,.25); white-space:nowrap; }
      .hwgc-rw-counts { padding:3px 8px; font-size:9px; color:#7f8ca3; border-bottom:1px solid rgba(255,255,255,.05); white-space:normal; overflow-wrap:anywhere; }
      .hwgc-rw-empty { padding:18px 14px; text-align:center; color:#8e9bb2; font-size:10.5px; }
      .hwgc-rw-empty strong { display:block; color:#dbe4f2; font-size:13px; margin-bottom:4px; }
      .hwgc-rw-big { font-size:22px; color:#6fcf97; margin-bottom:3px; }
      .hwgc-rw-subhead { padding:4px 8px 2px; font-size:9.5px; font-weight:700; letter-spacing:.2px; color:#c7a9ff; background:rgba(199,169,255,.05); border-top:1px solid rgba(255,255,255,.05); }
      .hwgc-rw-rule { display:flex; align-items:center; gap:5px; padding:3px 7px; border-bottom:1px solid rgba(255,255,255,.045); }
      .hwgc-rw-rule:last-child { border-bottom:0; }
      .hwgc-rw-rule-main { flex:1; min-width:0; }
      .hwgc-rw-rule-name { display:block; font-size:11px; color:#dbe4f2; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-rate { display:block; font-size:9.5px; color:#8391a8; margin-top:0; }
      .hwgc-rw-tier { display:inline-block; margin-left:4px; color:#b9c8ff; }
      .hwgc-rw-qty { width:50px; padding:3px 4px; border-radius:5px; color:#e9eef8; background:#1b2539; border:1px solid rgba(255,255,255,.13); font-size:10px; text-align:right; }
.hwgc-rw-qty-static { min-width:22px; text-align:right; color:#c7d3ea; font-size:10px; font-variant-numeric:tabular-nums; }
      .hwgc-rw-points { width:80px; text-align:right; font-size:11px; font-weight:700; color:#c7a9ff; white-space:nowrap; }
      .hwgc-rw-points.loc { color:#9fe0b4; }
      .hwgc-rw-translation { font-size:9px; }
      .hwgc-rw-translation input { width:12px; height:12px; margin:0 3px 0 0; vertical-align:-2px; accent-color:#6d82ed; }
      .hwgc-rw-loc { font-size:9px; color:#9fe0b4; white-space:nowrap; }
      .hwgc-rw-empty-row { padding:6px 8px; font-size:10px; color:#8e9bb2; }
      .hwgc-rw-flags { display:flex; flex-wrap:wrap; gap:8px; padding:8px 10px 6px; }
      .hwgc-rw-flags .hwgc-rw-toggle { font-size:9px; color:#9fb0c8; }
      .hwgc-rw-manual { display:flex; align-items:center; gap:5px; padding:4px 8px; font-size:9.5px; color:#aab7cc; }
      .hwgc-rw-manual input { width:58px; }

      .hwgc-rw-foot { display:flex; gap:6px; align-items:center; justify-content:flex-end; padding:4px 12px; border-top:1px solid rgba(255,255,255,.07); }
      .hwgc-rw-foot .hwgc-rw-toggle { flex:1; }
      .hwgc-rw-btn { appearance:none; border:0; cursor:pointer; padding:4px 7px; border-radius:6px; color:#1a2130; background:linear-gradient(135deg,#9db4ff,#6d82ed); font-weight:700; font-size:10px; }
      .hwgc-rw-btn.secondary { color:#cfd8e8; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1); font-weight:500; }
      .hwgc-rw-btn:hover { filter:brightness(1.06); }
      .hwgc-rw-note { font-size:9px; color:#7f8ca3; padding:0 12px 4px; }
      .hwgc-rw-note summary { cursor:pointer; color:#8e9bb2; font-size:9px; padding:2px 0; text-transform:capitalize; }
      .hwgc-rw-note-text { padding:2px 0 2px; line-height:1.4; }
      .hwgc-rw-warn { color:#7d93f5; }
      .hwgc-rw-kv { padding:2px 0; }
      .hwgc-rw-kv b { color:#dbe4f2; }
      .hwgc-rw-mod.audit { border-color:rgba(255,255,255,.1); }
      .hwgc-rw-audit-type { font-size:8.5px; text-transform:uppercase; letter-spacing:.3px; padding:1px 5px; border-radius:4px; color:#c7a9ff; background:rgba(199,169,255,.12); border:1px solid rgba(199,169,255,.25); white-space:nowrap; }
      .hwgc-rw-audit-samples { padding:3px 8px 5px; font-size:9.5px; color:#93a1b8; }
      .hwgc-rw-audit-samples summary { cursor:pointer; color:#7f8ca3; }
      .hwgc-rw-audit-samples div { margin-top:2px; white-space:normal; overflow-wrap:anywhere; line-height:1.4; }
      .hwgc-rw-audit-sections { padding:2px 8px 4px; border-top:1px solid rgba(255,255,255,.045); }
      .hwgc-rw-audit-section { display:flex; align-items:flex-start; gap:6px; padding:2px 0; font-size:9.5px; color:#b9c6da; }
      .hwgc-rw-audit-section > span:first-child { min-width:90px; color:#dbe4f2; white-space:normal; overflow-wrap:anywhere; }
      .hwgc-rw-audit-section .hwgc-rw-rate { flex:1; white-space:normal; overflow-wrap:anywhere; line-height:1.4; }
      .hwgc-rw-audit-section b { color:#c7a9ff; }
.hwgc-rw-audit-section .hwgc-rw-loc { margin-left:auto; }
      .hwgc-rw-audit-controls { display:flex; align-items:center; gap:5px; padding:5px 8px; border-top:1px solid rgba(255,255,255,.05); }
      .hwgc-rw-audit-controls .hwgc-rw-select { flex:1; max-width:none; }
      .hwgc-rw-audit-controls .hwgc-rw-qty { width:64px; }
    `;
  }

  function markup() {
    return `
      <style>${styles()}</style>
      <div class="hwgc-rw">
        <div class="hwgc-rw-head">
          <div class="hwgc-rw-title">${escapeHtml(t("reward.title", "Оценка награды"))}</div>
          <div class="hwgc-rw-sub" data-rw="sub">${escapeHtml(t("sub.reward", "Правила 2.2 · баллы"))}</div>
        </div>
        <div class="hwgc-rw-bar" data-rw="modes"></div>
        <div class="hwgc-rw-bar">
          <select class="hwgc-rw-select" data-rw="menu" title="${escapeHtml(t("reward.menu", "Категория статьи"))}"></select>
          <label class="hwgc-rw-toggle"><input type="checkbox" data-rw="loc"> ${escapeHtml(t("res.localization", "Локализация"))}</label>
          <button class="hwgc-rw-btn secondary" data-rw-action="refresh" title="${escapeHtml(t("btn.refresh", "Обновить"))}">↻</button>
          <button class="hwgc-rw-btn secondary" data-rw-action="reset" title="${escapeHtml(t("btn.reset", "Сброс"))}">⟲</button>
          <button class="hwgc-rw-btn secondary" data-rw-action="baseline" title="${escapeHtml(t("btn.baseline", "Зафиксировать базу"))}" hidden>${escapeHtml(t("btn.baseline", "База"))}</button>
        </div>
        <div class="hwgc-rw-summary" data-rw="summary"></div>
        <div class="hwgc-rw-banner" data-rw="banner" hidden></div>
        <div class="hwgc-rw-list" data-rw="list"></div>
        <details class="hwgc-rw-note" data-rw="note">
          <summary>${escapeHtml(t("rules.label", "правила"))}</summary>
          <div class="hwgc-rw-note-text" data-rw="note-text"></div>
        </details>
      </div>
    `;
  }

  function modeBar() {
    return Object.entries(MODES)
      .map(
        ([key, mode]) =>
          `<button class="hwgc-rw-mode${state.mode === key ? " active" : ""}" data-rw-mode="${key}" title="${escapeAttr(mode.label)}">${escapeHtml(mode.short)}</button>`
      )
      .join("");
  }

  function capFor(module, modeKey) {
    if (!module.cap) return null;
    return Number(module.cap[modeKey] || 0);
  }

  function rateLabel(rule, key) {
    const payload = rule.reward;
    if (!payload) return "";
    const tiers = payload.tiers || [];
    if (tiers.length) {
      const thresholds = payload.thresholds || [];
      const parts = tiers.map((tier, index) => {
        const threshold = thresholds[index];
        if (!threshold) return fmt(tier);
        const range = threshold.max == null ? `${threshold.min}+` : `${threshold.min}–${threshold.max}`;
        return `${fmt(tier)} (${range})`;
      });
      return parts.join(" / ") + (payload.note ? ` · ${payload.note}` : "");
    }
    const variants = payload.variants || [];
    if (!variants.length) return payload.raw || "";
    const selected = state.variant[key] || 0;
    const variant = variants[selected] || variants[0];
    const amount = variant.min === variant.max ? fmt(variant.min) : fmtRange(variant.min, variant.max);
    const unit = unitLabel(variant.unit);
    return `${amount} / ${unit}${variant.note ? ` · ${variant.note}` : ""}`;
  }

  function selectedVariantControl(rule, key) {
    const variants = (rule.reward && rule.reward.variants) || [];
    if (variants.length < 2) return "";
    const selected = state.variant[key] || 0;
    return `<select class="hwgc-rw-select" data-rw-kind="variant" data-rw-key="${escapeAttr(key)}" data-rw-rule="${escapeAttr(rule.id)}" title="Вариант награды">${variants
      .map(
        (variant, index) =>
          `<option value="${index}"${index === selected ? " selected" : ""}>${escapeHtml(unitLabel(variant.unit))}</option>`
      )
      .join("")}</select>`;
  }

  function tierControl(rule, key, quantity) {
    const payload = rule.reward;
    const tiers = (payload && payload.tiers) || [];
    const thresholds = (payload && payload.thresholds) || [];
    if (!tiers.length) return "";
    if (thresholds.length) {
      const index = tierIndexFor(rule, quantity);
      const threshold = thresholds[index];
      const range = threshold ? (threshold.max == null ? `${threshold.min}+` : `${threshold.min}–${threshold.max}`) : "";
      return `<span class="hwgc-rw-tier">→ ${fmt(tiers[index])}${range ? ` (${range})` : ""}</span>`;
    }
    const selected = state.tier[rule.id] || 0;
    return `<select class="hwgc-rw-select" data-rw-kind="tier" data-rw-key="${escapeAttr(key)}" data-rw-rule="${escapeAttr(rule.id)}" title="Вариант награды">${tiers
      .map(
        (tier, index) =>
          `<option value="${index}"${index === selected ? " selected" : ""}>${fmt(tier)}</option>`
      )
      .join("")}</select>`;
  }

  function ruleRow(module, rule, computed) {
    const key = `${module.key}|${rule.id}`;
    const quantity = computed.quantity;
    const payload = rule.reward;
    const tiers = (payload && payload.tiers) || [];
    const hasThresholds = ((payload && payload.thresholds) || []).length > 0;
    const translated = state.translation[module && module.key] === true;
    // A module marked as a translation is paid by its localization value
    // automatically; the writer never edits the reward by hand.
    const points =
      translated && computed.localization ? computed.localization : computed.reward;
    const loc = computed.localization || { min: 0, max: 0 };
    const locText =
      !translated && (loc.min || loc.max)
        ? `<span class="hwgc-rw-loc" data-rw-loc="${escapeAttr(key)}" title="${escapeAttr(t("res.localization", "Локализация"))}">${fmtRange(
            loc.min,
            loc.max
          )} loc</span>`
        : "";
    // Quantity is calculated by the extension; the writer cannot change it.
    const control =
      quantity > 0
        ? `<span class="hwgc-rw-qty-static" title="${escapeAttr(
            t("qty.calculated", "Количество рассчитано автоматически")
          )}">${fmt(quantity)}</span>`
        : "";

    return `
      <div class="hwgc-rw-rule" data-rw-row="${escapeAttr(key)}">
        <div class="hwgc-rw-rule-main">
          <span class="hwgc-rw-rule-name">${escapeHtml((rule.sections || []).join(" / ") || rule.heading || rule.id)}</span>
          <span class="hwgc-rw-rate" data-rw-rate="${escapeAttr(key)}">${escapeHtml(rateLabel(rule, key))}${tierControl(rule, key, quantity)}</span>
        </div>
        ${selectedVariantControl(rule, key)}
        ${control}
        <span class="hwgc-rw-points${translated ? " loc" : ""}" data-rw-points="${escapeAttr(key)}">${fmtRange(points.min, points.max)}</span>
        ${locText}
      </div>`;
  }

  function moduleCard(moduleComputed) {
    const module = moduleComputed.module;
    const mode = MODES[state.mode] || MODES.first;
    const included = moduleComputed.included;
    const rows = moduleComputed.rows;
    const counts = module.virtual
      ? [
          t("module.virtualDb", "модуль есть в базе HoYoWiki"),
          t("module.virtualMissing", "не найден в текущем представлении")
        ]
      : [
          `${t("counts.sections", "секций")} ${module.sections}`,
          `${t("counts.images", "изображений")} ${module.images}`,
          `${t("counts.videos", "видео")} ${module.videos}`,
          `${t("counts.tables", "таблиц")} ${module.tables}`
        ];
    if (!module.virtual) {
      if (module.rows) counts.push(`${t("counts.rows", "строк")} ${module.rows}`);
      if (module.mentionRows != null) {
        counts.push(`${t("counts.mentions", "упоминаний")} ${module.mentionRows}`);
      }
      if (module.additionalEntries != null) {
        counts.push(`${t("counts.additional", "доп. записей")} ${module.additionalEntries}`);
      }
      if (module.mediaRich != null || module.mediaLink != null) {
        counts.push(
          `${t("counts.media", "медиа")} ${(module.mediaRich || 0) + (module.mediaLink || 0)}`
        );
      }
      if (module.links) counts.push(`${t("counts.links", "ссылок")} ${module.links}`);
      if (module.gifs) counts.push(`${t("counts.gifs", "gif")} ${module.gifs}`);
      if (module.subsections && module.subsections.length) {
        counts.push(
          `${t("counts.subsections", "внутренних разделов")} ${module.subsections.length}`
        );
      }
    }

    const staffZero =
      state.staffZero[module.key] === true ||
      state.notificationModules[module.key] === true;
    const ascendReuse = state.ascendReuse[module.key] === true;
    let body = "";
    if (staffZero) {
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t("staff.zero", "Контент загружен из уведомления — 0 баллов.")
      )}</div>`;
    } else if (!mode.useRules) {
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t("fixed.rate", "Фиксированная ставка режима")
      )}: <b>${fmt(moduleComputed.min)}</b> · ${escapeHtml(
        t("module.label", "модуль")
      )} ${escapeHtml(
        included ? t("module.included", "учтён") : t("module.excluded", "отключён")
      )}</div>`;
    } else if (rows.length) {
      let lastSubsection = null;
      body = rows
        .map((row) => {
          let subhead = "";
          if (row.subsection && row.subsection.key !== lastSubsection) {
            lastSubsection = row.subsection.key;
            subhead = `<div class="hwgc-rw-subhead">${escapeHtml(row.subsection.title)}</div>`;
          }
          return subhead + ruleRow(module, row.rule, row);
        })
        .join("");
    } else {
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t(
          "reward.noRule",
          "Нет правила 2.2 для этого модуля. При необходимости добавьте баллы вручную."
        )
      )}</div>`;
    }

    const manual = "";

    return `
      <article class="hwgc-rw-mod${included ? "" : " off"}${module.virtual ? " virtual" : ""}" data-rw-module="${escapeAttr(module.key)}">
        <div class="hwgc-rw-mod-head">
          <label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="include" data-rw-key="${escapeAttr(module.key)}"${included ? " checked" : ""}></label>
          <span class="hwgc-rw-mod-title">${escapeHtml(module.title)}</span>
        </div>
        <div class="hwgc-rw-flags">
          <label class="hwgc-rw-toggle hwgc-rw-translation" title="${escapeAttr(t("toggle.translationHint", "Использован перевод: награда модуля считается локализационной"))}"><input type="checkbox" data-rw-kind="translation" data-rw-key="${escapeAttr(module.key)}"${state.translation[module.key] === true ? " checked" : ""}> ${escapeHtml(t("toggle.translationShort", "перевод"))}</label>
          ${
            isAscendModule(module)
              ? `<label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="ascend-reuse" data-rw-key="${escapeAttr(module.key)}"${ascendReuse ? " checked" : ""}> ${escapeHtml(t("toggle.ascend", "контент с другого языка"))}</label>`
              : ""
          }
          ${
            isLoreModuleTitle(module) ||
            (state.analysis &&
              state.analysis.menu === "Nations" &&
              /^archon quests$/i.test(String(module.titleEn || "").trim()))
              ? `<label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="special-lore"${isSpecialLoreAuthor() ? " checked" : ""}> ${escapeHtml(t("toggle.lore", "лор ID 237301566 (по словам)"))}</label>`
              : ""
          }
        </div>
        <div class="hwgc-rw-counts">${counts.join(" · ")}</div>
        ${body}
        ${manual}
      </article>`;
  }

  function editorDeltaSummary(delta) {
    const parts = [];
    if (delta.images.added.length) {
      parts.push(`+${delta.images.added.length} ${t("delta.images", "изобр.")}`);
    }
    if (delta.entries.added.length) {
      parts.push(`+${delta.entries.added.length} ${t("delta.entries", "записей")}`);
    }
    if (delta.addedRows) parts.push(`+${delta.addedRows} ${t("delta.rows", "строк")}`);
    if (delta.addedTables) {
      parts.push(`+${delta.addedTables} ${t("delta.tables", "таблиц")}`);
    }
    if (delta.headings.added.length) {
      parts.push(`+${delta.headings.added.length} ${t("counts.sections", "разделов")}`);
    }
    if (delta.addedTextChars) {
      parts.push(`+${delta.addedTextChars} ${t("delta.chars", "симв.")}`);
    }
    return parts.join(" · ") || t("delta.none", "без добавлений");
  }

  function editorModuleCard(moduleComputed) {
    const module = moduleComputed.module;
    const translation = state.translation[module.key] === true;
    let lastSubsection = null;
    const rows = moduleComputed.rows
      .map((row) => {
        let subhead = "";
        if (row.subsection && row.subsection.key !== lastSubsection) {
          lastSubsection = row.subsection.key;
          subhead = `<div class="hwgc-rw-subhead">${escapeHtml(row.subsection.title)}</div>`;
        }
        return subhead + ruleRow(module, row.rule, row);
      })
      .join("");
    return `
      <article class="hwgc-rw-mod" data-rw-module="${escapeAttr(module.key)}">
        <div class="hwgc-rw-mod-head">
          <span class="hwgc-rw-mod-title">${escapeHtml(module.title)}</span>
        </div>
        <div class="hwgc-rw-flags">
          <label class="hwgc-rw-toggle hwgc-rw-translation" title="${escapeAttr(t("toggle.translationHint", "Использован перевод: награда модуля считается локализационной"))}"><input type="checkbox" data-rw-kind="translation" data-rw-key="${escapeAttr(module.key)}"${translation ? " checked" : ""}> ${escapeHtml(t("toggle.translationShort", "перевод"))}</label>
        </div>
        <div class="hwgc-rw-counts">${escapeHtml(editorDeltaSummary(moduleComputed.delta))}</div>
        ${rows}
      </article>`;
  }

  function renderEditorDelta() {
    const host = state.host;
    if (!host) return;
    const computed = computeEditorDelta();
    const summary = host.querySelector("[data-rw='summary']");
    const banner = host.querySelector("[data-rw='banner']");
    const list = host.querySelector("[data-rw='list']");
    const sub = host.querySelector("[data-rw='sub']");
    const note = host.querySelector("[data-rw='note-text']");
    const modes = host.querySelector("[data-rw='modes']");
    const menu = host.querySelector("[data-rw='menu']");
    const locLabel = host.querySelector("[data-rw='loc']")?.closest("label");
    const baselineButton = host.querySelector("[data-rw-action='baseline']");
    const status = state.shadow?.querySelector("[data-role='status']");

    if (modes) {
      modes.innerHTML = `
        <button class="hwgc-rw-mode active" data-rw-action="editor-delta">${escapeHtml(
          t("editor.current", "Текущая правка")
        )}</button>
        <button class="hwgc-rw-mode" data-rw-action="editor-total">${escapeHtml(
          t("editor.whole", "Вся статья")
        )}</button>`;
    }
    if (menu) menu.hidden = true;
    if (locLabel) locLabel.hidden = true;
    state.loc = true;
    if (baselineButton) baselineButton.hidden = false;
    if (status) status.textContent = t("editor.status", "Редактор · награда за правку");

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(
        t("editor.collecting", "Собираю базовое состояние статьи…")
      )}</div>`;
      list.innerHTML = "";
      return;
    }

    const uiLang = (window.__HWGC_I18N__ && window.__HWGC_I18N__.lang) || "en-us";
    const baselineText = new Date(computed.baselineAt).toLocaleString(uiLang);
    sub.textContent = [
      computed.analysis.title || `entry ${computed.analysis.entryId}`,
      computed.analysis.menu || "",
      t("editor.current", "редактор · текущая правка"),
      `${t("editor.baseline", "база")} ${baselineText}`
    ]
      .filter(Boolean)
      .join(" · ");

    const summaryTotal = computed.anyTranslation
      ? `<div class="hwgc-rw-total sum">${fmtRange(
          computed.mixedMin,
          computed.mixedMax
        )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small></div>`
      : "";
    summary.innerHTML = `
      ${summaryTotal}
      <div class="hwgc-rw-total orig">${fmtRange(
        computed.totalMin,
        computed.totalMax
      )}<small>${escapeHtml(t("res.original", "Оригинал"))}</small></div>
      <div class="hwgc-rw-total loc">${fmtRange(
        computed.localizationMin,
        computed.localizationMax
      )}<small>${escapeHtml(t("res.localization", "Локализация"))}</small></div>
      <div class="hwgc-rw-break">
        <span>${escapeHtml(t("editor.modules", "Модулей с добавлениями"))}: <b>${computed.modules.length}</b></span>
        <span>${escapeHtml(t("editor.baseline", "База"))}: <b>${escapeHtml(
          baselineText
        )}</b></span>
      </div>`;

    // The site's "Самооценка редактора" dialog scores the current submission.
    // Compare it with the reward for the current edit: computeEditorDelta
    // stores the edit total in totalMin, not originalMin.
    const editReward = Number(computed.totalMin) || 0;
    state.lastEditReward = editReward;
    state.siteExpected = editReward;
    const warnings = [...computed.warnings];
    banner.hidden = !warnings.length;
    banner.innerHTML = warnings.map((warning) => warningLineHtml(warning)).join("");
    updateSiteWarning();

    list.innerHTML = computed.modules.length
      ? computed.modules.map(editorModuleCard).join("")
      : `<div class="hwgc-rw-empty">
           <div class="hwgc-rw-big">0</div>
           <strong>${escapeHtml(t("editor.empty", "Пока ничего не добавлено"))}</strong>
           ${escapeHtml(
             t(
               "editor.emptyHint",
               "Награда за текущую правку — 0 баллов. Начните добавлять контент; полную оценку статьи можно посмотреть кнопкой «Вся статья»."
             )
           )}
         </div>`;

    note.textContent = t(
      "editor.note",
      "Считается только то, что появилось после фиксации базы. Кнопка «База» заново фиксирует текущее состояние и обнуляет награду за правку."
    );
  }

  function computeExpected() {
    const qty = state.qty;
    const manual = state.manual;
    state.qty = Object.create(null);
    state.manual = Object.create(null);
    try {
      return computeAnalysis();
    } finally {
      state.qty = qty;
      state.manual = manual;
    }
  }

  // The site has its own "Самооценка редактора" dialog where the editor or
  // moderator types the final reward.  Read its total so the panel can warn
  // as soon as the chosen reward becomes much higher than the calculated one.
  // The site has its own score dialog: "Самооценка редактора" in the writer's
  // editor and "Оценка повторной проверки" in the moderator's audit.  HoYoWiki
  // renders it as `.ed-scores-pop`, whose class names contain neither "dialog"
  // nor "modal", so the popup must be matched explicitly.
  const SITE_SCORE_LABELS =
    /Самооценка редактора|Оценка повторной проверки|Итоговый результат|Мой результат|итоговый балл|self[- ]?assessment|re-?check score|audit score|my result|final result|total score/i;
  const SITE_TOTAL_LABELS = [
    /Итоговый результат\s*:?\s*([\d][\d\s.,]*)/i,
    /Итоговый балл\s*:?\s*([\d][\d\s.,]*)/i,
    /Оценка повторной проверки\s*:?\s*([\d][\d\s.,]*)/i,
    /Оценка проверки\s*:?\s*([\d][\d\s.,]*)/i,
    /Final result\s*:?\s*([\d][\d\s.,]*)/i,
    /Re-?check score\s*:?\s*([\d][\d\s.,]*)/i,
    /Audit score\s*:?\s*([\d][\d\s.,]*)/i,
    /Total score\s*:?\s*([\d][\d\s.,]*)/i,
    /Total result\s*:?\s*([\d][\d\s.,]*)/i,
    /My result\s*:?\s*([\d][\d\s.,]*)/i,
    /Мой результат\s*:?\s*([\d][\d\s.,]*)/i
  ];

  function siteDialogs() {
    const nodes = new Set([
      ...document.querySelectorAll(".ed-scores-pop"),
      ...document.querySelectorAll(
        "[class*='dialog'], [class*='modal'], [role='dialog'], [class*='assessment']"
      )
    ]);
    // The writer's popup does not always use the same class names as the
    // audit one.  Find its container from the score slider: the topmost
    // ancestor that still contains a score label is the dialog.
    for (const input of document.querySelectorAll(
      "input.ed-number-input-inner, .ed-number-input input"
    )) {
      let node = input;
      let best = null;
      for (let depth = 0; depth < 12 && node && node !== document.body; depth += 1) {
        if (SITE_SCORE_LABELS.test(node.innerText || "")) best = node;
        node = node.parentElement;
      }
      if (best) nodes.add(best);
    }
    return [...nodes];
  }

  function siteDialogVisible(element) {
    if (!element || !element.isConnected) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 10) return false;
    const style = getComputedStyle(element);
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      style.opacity !== "0"
    );
  }

  function siteAssessmentTotal() {
    for (const dialog of siteDialogs()) {
      if (!siteDialogVisible(dialog)) continue;
      const text = dialog.innerText || "";
      if (!SITE_SCORE_LABELS.test(text)) continue;
      for (const pattern of SITE_TOTAL_LABELS) {
        const regex = new RegExp(pattern.source, "gi");
        let match;
        let found = false;
        let value = 0;
        // The dialog title repeats the label ("Оценка повторной проверки") and
        // has no number after it; the real total is further down.  Keep the
        // last number for the label; an explicit 0 is a real value.
        while ((match = regex.exec(text))) {
          const digits = Number(String(match[1]).replace(/[^\d]/g, ""));
          if (!Number.isFinite(digits)) continue;
          found = true;
          if (digits > 0) value = digits;
        }
        if (found) return value;
      }
      // The writer's dialog can keep the total only in the slider input, so
      // read the number fields as a last resort.
      let inputValue = 0;
      for (const input of dialog.querySelectorAll("input")) {
        const value = Number(String(input.value || "").replace(/[^\d]/g, ""));
        if (Number.isFinite(value) && value > inputValue) inputValue = value;
      }
      if (inputValue) return inputValue;
    }
    return 0;
  }

  // Cheap change detector for the live check: the dialog text changes when the
  // slider moves, and number inputs change without text mutations.
  function siteAssessmentSignature() {
    const parts = [];
    for (const dialog of siteDialogs()) {
      if (!siteDialogVisible(dialog)) continue;
      const text = dialog.innerText || "";
      if (!SITE_SCORE_LABELS.test(text)) continue;
      parts.push(text.replace(/\s+/g, " ").slice(0, 400));
      for (const input of dialog.querySelectorAll("input")) {
        parts.push(String(input.value));
      }
    }
    return parts.join("|");
  }

  function siteDialogIsOpen() {
    for (const dialog of siteDialogs()) {
      if (!siteDialogVisible(dialog)) continue;
      if (SITE_SCORE_LABELS.test(dialog.innerText || "")) return true;
    }
    return false;
  }

  function siteAboveWarning(expected) {
    const site = siteAssessmentTotal();
    if (!site) return "";
    const exp = Math.max(0, Number(expected) || 0);
    // A positive score with nothing to pay for is also "above the expected".
    if (exp > 0 && site <= exp * 1.1 + 0.001) return "";
    return String(
      t(
        "warn.siteAbove",
        "На сайте выбрана награда {site}, это выше ожидаемой награды. Проверьте, не завышена ли оценка."
      )
    ).replace("{site}", fmt(site));
  }

  // Patch only the site warning inside the banner, so the panel is not rebuilt
  // while the writer drags the slider in the site dialog.
  function updateSiteWarning() {
    if (!state.active || !state.mounted || !state.host) return;
    const banner = state.host.querySelector("[data-rw='banner']");
    if (!banner) return;
    const expected =
      isEditorPage() && state.editorView === "delta"
        ? Number(state.lastEditReward) || 0
        : Number(state.siteExpected) || 0;
    const warning = siteDialogIsOpen() ? siteAboveWarning(expected) : "";
    // The docked side panel mirrors the page panel, so a change must be pushed
    // to it.  Compare against the last value, not the DOM: each re-render
    // rebuilds the banner, and notifying from the DOM would loop forever.
    const changed = warning !== state.siteWarningText;
    state.siteWarningText = warning;
    let node = banner.querySelector("[data-rw-site-warning]");
    if (!warning) {
      if (node) node.remove();
      if (!banner.querySelector(".hwgc-rw-warning")) banner.hidden = true;
      if (changed) notifyPanelUpdated();
      return;
    }
    if (!node) {
      node = document.createElement("div");
      node.setAttribute("data-rw-site-warning", "1");
      banner.appendChild(node);
    }
    node.className = "hwgc-rw-warning hwgc-rw-warning-site hwgc-rw-warning-danger";
    if (node.dataset.text !== warning) {
      node.textContent = `• ${warning}`;
      node.dataset.text = warning;
    }
    banner.hidden = false;
    if (changed) notifyPanelUpdated();
  }

  function notifyPanelUpdated() {
    state.rewardRevision += 1;
    try {
      chrome.runtime
        .sendMessage({ type: "HWGC_REWARD_UPDATED" })
        .catch(() => {});
    } catch (_) {
      /* extension context invalidated */
    }
  }

  function scheduleSiteWarningCheck() {
    clearTimeout(state.siteCheckTimer);
    state.siteCheckTimer = setTimeout(
      guard("site-warning", () => {
        if (!state.active || !state.mounted) return;
        state.siteSignature = siteAssessmentSignature();
        updateSiteWarning();
      }),
      120
    );
  }

  function warningList(computed) {
    const warnings = [...computed.warnings];
    if (!computed.analysis.entryId) {
      warnings.push(
        t(
          "warn.notArticle",
          "Это не страница статьи HoYoWiki (entry/…). Откройте статью и обновите расчёт."
        )
      );
    }
    if (computed.analysis.fallback) {
      warnings.push(
        t(
          "warn.fallback",
          "Стандартная структура модулей не найдена — показана общая оценка по странице."
        )
      );
    }
    if (computed.analysis.edit) {
      warnings.push(
        t(
          "warn.edit",
          "Режим редактирования: количества берутся из редактора, проверьте спорные разделы вручную."
        )
      );
    }
    if (!computed.wholeArticle) {
      const expected = computeExpected();
      if (
        expected &&
        expected.originalMin > 0 &&
        computed.originalMin > expected.originalMin * 1.1 + 0.001
      ) {
        warnings.push(
          t(
            "warn.above",
            "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную."
          )
        );
      }
    }
    return warnings;
  }

  function renderSummary(computed) {
    const host = state.host;
    if (!host) return;
    const summary = host.querySelector("[data-rw='summary']");
    const banner = host.querySelector("[data-rw='banner']");
    const list = host.querySelector("[data-rw='list']");
    const sub = host.querySelector("[data-rw='sub']");
    const note = host.querySelector("[data-rw='note-text']");
    const menuSelect = host.querySelector("[data-rw='menu']");

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(t("reward.noData", "Нет данных для расчёта."))}</div>`;
      list.innerHTML = "";
      return;
    }

    const { analysis } = computed;
    sub.textContent = [
      analysis.title || `entry ${analysis.entryId || "?"}`,
      analysis.menu || t("category.none", "категория не определена"),
      analysis.edit ? t("view.edit", "редактирование") : t("view.view", "просмотр"),
      `${t("rules.label", "правила")} ${state.data.version}`
    ].join(" · ");

    const menuOptions = new Set(Object.keys(state.data.menus));
    if (analysis.menu) menuOptions.add(analysis.menu);
    menuSelect.innerHTML = [
      `<option value=""${analysis.menu ? "" : " selected"}>${escapeHtml(
        t("category.placeholder", "— выберите категорию —")
      )}</option>`,
      ...[...menuOptions]
        .sort((a, b) => a.localeCompare(b, "ru"))
        .map(
          (menu) =>
            `<option value="${escapeAttr(menu)}"${menu === analysis.menu ? " selected" : ""}>${escapeHtml(menu)}</option>`
        )
    ].join("");

    if (computed.checklistOnly) {
      summary.innerHTML = `
        <div class="hwgc-rw-total loc">${fmtRange(
          computed.localizationMin,
          computed.localizationMax
        )}<small>${escapeHtml(t("res.localization", "локализация"))}</small></div>
        <div class="hwgc-rw-break">
          <span>${escapeHtml(t("checklist.full", "Полная награда статьи из чек-листа"))}</span>
          <span>${escapeHtml(
            t("checklist.noOriginal", "Оригинал для этих статей не рассчитывается")
          )}</span>
          <span>${escapeHtml(t("res.modules", "Модулей"))}: <b>${computed.modules.filter((row) => row.included).length}</b></span>
        </div>`;
    } else {
      // The original and the full localization totals are always visible.
      // When modules are marked as localization, the mixed "Сумма" is shown in
      // addition, but it never replaces the localization total.
      summary.innerHTML = `
        ${
          computed.anyTranslation
            ? `<div class="hwgc-rw-total sum">${fmtRange(
                computed.mixedMin,
                computed.mixedMax
              )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small></div>`
            : ""
        }
        <div class="hwgc-rw-total orig">${fmtRange(
          computed.originalMin,
          computed.originalMax
        )}<small>${escapeHtml(t("res.original", "оригинал"))}</small></div>
        <div class="hwgc-rw-total loc">${fmtRange(
          computed.localizationMin,
          computed.localizationMax
        )}<small>${escapeHtml(t("res.localization", "локализация"))}</small></div>`;
    }

    const warnings = warningList(computed);
    state.siteExpected = Number(computed.originalMin) || 0;
    banner.hidden = !warnings.length;
    banner.innerHTML = warnings.map((warning) => warningLineHtml(warning)).join("");
    updateSiteWarning();

    list.innerHTML = computed.modules.length
      ? computed.modules.map(moduleCard).join("")
      : `<div class="hwgc-rw-empty-row">${escapeHtml(
          t(
            "reward.noModules",
            "Модули статьи не найдены. Откройте статью HoYoWiki (entry/…) и нажмите «Обновить»."
          )
        )}</div>`;

    const updated =
      state.data.checklistMeta && state.data.checklistMeta.generated_at
        ? new Date(state.data.checklistMeta.generated_at).toLocaleDateString()
        : "";
    note.textContent = [
      t(
        "res.note",
        "Оригинал и локализация — взаимоисключающие варианты, их нельзя суммировать. Если отдельной ставки локализации нет, она равна оригинальной. Награда округляется до 10; потолки HoYoWiki не применяются."
      ),
      updated ? `${t("res.checklist", "чек-лист")}: ${updated}` : ""
    ]
      .filter(Boolean)
      .join(" · ");
  }

  function render() {
    if (!state.host) return;
    const menu = state.host.querySelector("[data-rw='menu']");
    if (menu) menu.hidden = false;
    const locLabel = state.host.querySelector("[data-rw='loc']")?.closest("label");
    if (locLabel) locLabel.hidden = true;
    state.loc = true;
    const baselineButton = state.host.querySelector("[data-rw-action='baseline']");
    if (baselineButton) baselineButton.hidden = true;
    const editor = isEditorPage();
    const status = state.shadow?.querySelector("[data-role='status']");
    if (status) {
      status.textContent = editor
        ? t("status.editor", "Редактор · вся статья")
        : t("status.reward", "Rewards 2.2 · чек-лист");
    }
    const modes = state.host.querySelector("[data-rw='modes']");
    modes.innerHTML =
      (editor
        ? `<button class="hwgc-rw-mode" data-rw-action="editor-delta">${escapeHtml(
            t("editor.current", "Текущая правка")
          )}</button>`
        : "") + modeBar();
    const computed = computeAnalysis();
    renderSummary(computed);
    if (editor && computed) {
      const sub = state.host.querySelector("[data-rw='sub']");
      if (sub) {
        sub.textContent = [
          computed.analysis.title || `entry ${computed.analysis.entryId}`,
          computed.analysis.menu || "",
          t("status.editor", "Редактор · вся статья"),
          `${t("rules.label", "правила")} ${state.data.version}`
        ]
          .filter(Boolean)
          .join(" · ");
      }
    }
  }

  function refreshEditorComputed() {
    const computed = computeEditorDelta();
    if (!computed || !state.host) return computed;
    const summary = state.host.querySelector("[data-rw='summary']");
    if (summary) {
      const orig = summary.querySelector(".hwgc-rw-total.orig");
      if (orig) {
        orig.innerHTML = `${fmtRange(
          computed.totalMin,
          computed.totalMax
        )}<small>${escapeHtml(t("res.original", "Оригинал"))}</small>`;
      }
      const loc = summary.querySelector(".hwgc-rw-total.loc");
      if (loc) {
        loc.innerHTML = `${fmtRange(
          computed.localizationMin,
          computed.localizationMax
        )}<small>${escapeHtml(t("res.localization", "Локализация"))}</small>`;
      }
      const sum = summary.querySelector(".hwgc-rw-total.sum");
      if (sum) {
        sum.innerHTML = `${fmtRange(
          computed.mixedMin,
          computed.mixedMax
        )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small>`;
      }
    }
    const list = state.host.querySelector("[data-rw='list']");
    for (const moduleComputed of computed.modules) {
      const translated = state.translation[moduleComputed.module.key] === true;
      for (const row of moduleComputed.rows) {
        const points = list?.querySelector(`[data-rw-points="${CSS.escape(row.key)}"]`);
        if (!points) continue;
        const value =
          translated && row.localization ? row.localization : row.reward;
        points.textContent = fmtRange(value.min, value.max);
        points.classList.toggle("loc", translated);
      }
    }
    const banner = state.host.querySelector("[data-rw='banner']");
    if (banner) {
      banner.hidden = !computed.warnings.length;
      banner.innerHTML = computed.warnings
        .map((warning) => warningLineHtml(warning))
        .join("");
    }
    return computed;
  }

  function refreshComputed() {
    const computed = computeAnalysis();
    if (!computed || !state.host) return computed;
    // Update the totals and each row without rebuilding the inputs.
    const summary = state.host.querySelector("[data-rw='summary']");
    const list = state.host.querySelector("[data-rw='list']");
    if (!summary || !list) return computed;

    // Re-render only values, keeping focus on the active input.
    const origTotal = summary.querySelector(".hwgc-rw-total.orig");
    if (origTotal) {
      origTotal.innerHTML = `${fmtRange(
        computed.originalMin,
        computed.originalMax
      )}<small>${escapeHtml(t("res.original", "оригинал"))}</small>`;
    }
    const locTotal = summary.querySelector(".hwgc-rw-total.loc");
    if (locTotal) {
      locTotal.innerHTML = `${fmtRange(
        computed.localizationMin,
        computed.localizationMax
      )}<small>${escapeHtml(t("res.localization", "локализация"))}</small>`;
    }
    const sumTotal = summary.querySelector(".hwgc-rw-total.sum");
    if (sumTotal) {
      sumTotal.innerHTML = `${fmtRange(
        computed.mixedMin,
        computed.mixedMax
      )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small>`;
    }
    const banner = state.host.querySelector("[data-rw='banner']");
    if (banner) {
      const warnings = warningList(computed);
      banner.hidden = !warnings.length;
      banner.innerHTML = warnings.map((warning) => warningLineHtml(warning)).join("");
    }

    for (const moduleComputed of computed.modules) {
      const translated = state.translation[moduleComputed.module.key] === true;
      for (const row of moduleComputed.rows) {
        const points = list.querySelector(`[data-rw-points="${CSS.escape(row.key)}"]`);
        if (points) {
          const value =
            translated && row.localization ? row.localization : row.reward;
          points.textContent = fmtRange(value.min, value.max);
          points.classList.toggle("loc", translated);
        }
        const rate = list.querySelector(`[data-rw-rate="${CSS.escape(row.key)}"]`);
        if (rate) {
          rate.innerHTML = `${escapeHtml(rateLabel(row.rule, row.key))}${tierControl(row.rule, row.key, row.quantity)}`;
        }
        const loc = list.querySelector(`[data-rw-loc="${CSS.escape(row.key)}"]`);
        if (loc) {
          loc.textContent =
            row.localization.min || row.localization.max
              ? `${fmtRange(row.localization.min, row.localization.max)} loc`
              : "";
        }
      }
    }

    return computed;
  }

  // ------------------------------------------------------------------ //
  // Events
  // ------------------------------------------------------------------ //

  function onInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;

    const auditType = target.getAttribute("data-rw-audit-type");
    if (auditType) {
      state.auditTypes[auditType] = target.value;
      delete state.auditScores[auditType];
      renderAudit();
      return;
    }

    const kind = target.getAttribute("data-rw-kind");
    const key = target.getAttribute("data-rw-key") || "";
    if (!kind) return;

    if (kind === "qty") {
      state.qty[key] = clampQuantity(target.value);
    } else if (kind === "manual") {
      state.manual[key] = Math.max(0, Number(target.value) || 0);
    } else if (kind === "include") {
      state.include[key] = target.checked;
      return;
    } else if (kind === "variant") {
      state.variant[key] = Number(target.value) || 0;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    } else if (kind === "tier") {
      state.tier[target.getAttribute("data-rw-rule") || ""] = Number(target.value) || 0;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (isEditorPage() && state.editorView === "delta") {
      refreshEditorComputed();
      return;
    }
    refreshComputed();
  }

  function onChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;
    const kind = target.getAttribute("data-rw-kind");
    const key = target.getAttribute("data-rw-key") || "";
    if (kind === "ascend-reuse") {
      state.ascendReuse[key] = target.checked;
      render();
      return;
    }
    if (kind === "staff-zero") {
      state.staffZero[key] = target.checked;
      render();
      return;
    }
    if (kind === "translation") {
      state.translation[key] = target.checked;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (kind === "special-lore") {
      state.specialLore = target.checked;
      render();
      return;
    }
    if (kind === "include") {
      onInput(event);
      render();
    } else if (target.matches("[data-rw='loc']")) {
      state.loc = target.checked;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
    } else if (target.matches("[data-rw='menu']")) {
      state.menuOverride = target.value;
      state.analysis = analysePage();
      render();
    }
  }

  async function onClick(event) {
    const mode = event.target.closest("[data-rw-mode]");
    if (mode) {
      state.mode = mode.getAttribute("data-rw-mode") || "first";
      render();
      return;
    }
    const action = event.target.closest("[data-rw-action]");
    if (action) {
      const name = action.getAttribute("data-rw-action");
      if (name === "refresh" || name === "audit-refresh") {
        refreshView(true);
        if (name === "audit-refresh") {
          const status = state.shadow?.querySelector("[data-role='status']");
          if (status) status.textContent = `⟳ ${t("status.updated", "Обновлено")}`;
          setTimeout(
            guard("audit-refresh-status", () => {
              if (state.active) renderAudit();
            }),
            1200
          );
        }
      } else if (name === "editor-total") {
        state.editorView = "total";
        state.analysis = analysePage();
        render();
        loadEntryData(entryIdFromUrl())
          .then(() => {
            if (!state.active || state.editorView !== "total") return;
            state.analysis = analysePage();
            render();
          })
          .catch((error) => console.debug("HWGC editor total", error));
      } else if (name === "editor-delta") {
        state.editorView = "delta";
        state.analysis = analysePage();
        await ensureEditorBaseline(state.analysis);
        renderEditorDelta();
      } else if (name === "baseline") {
        state.analysis = analysePage();
        snapshotEditorBaseline(state.analysis);
        state.editorView = "delta";
        renderEditorDelta();
      } else if (name === "reset") {
        if (state.audit) {
          state.auditTypes = Object.create(null);
          state.auditScores = Object.create(null);
          renderAudit();
        } else if (isEditorPage() && state.editorView === "delta") {
          state.qty = Object.create(null);
          state.variant = Object.create(null);
          state.tier = Object.create(null);
          state.analysis = analysePage();
          renderEditorDelta();
        } else {
          resetQuantities();
          state.analysis = analysePage();
          render();
        }
      }
      return;
    }
  }

  async function copyAuditReport() {
    const computed = computeAuditRows();
    if (!computed) return;
    const lines = [];
    lines.push("HoYoWiki — аудит и оценка награды");
    lines.push(`Статья: ${computed.entryName || "?"} (entry ${computed.entryId})`);
    lines.push(`Язык аудита: ${state.audit ? state.audit.lang : ""}`);
    lines.push(`Версии: ${computed.oldPage.version || "0"} → ${computed.newPage.version || "?"}`);
    lines.push(`URL: ${location.href}`);
    lines.push(`Дата: ${new Date().toLocaleString("ru-RU")}`);
    lines.push("");
    lines.push(`Итого предложено: ${fmt(computed.total)} баллов`);
    lines.push("");
    for (const row of computed.rows) {
      if (row.type === "Non" && !row.score) continue;
      const bounds = moduleScoreConfig(row.config, row.type);
      lines.push(
        `${row.name || `Модуль ${row.id}`} (#${row.id}): ${AUDIT_TYPES[row.type] || row.type} — ${fmt(row.score)}${bounds ? ` (лимит ${bounds.min}–${bounds.max})` : ""}`
      );
      lines.push(`  ${auditDeltaText(row.delta)}`);
      const samples = auditSampleList(row.delta);
      for (const sample of samples.slice(0, 3)) lines.push(`  + ${sample}`);
    }
    if (computed.warnings.length) {
      lines.push("");
      lines.push("Предупреждения:");
      for (const warning of computed.warnings) lines.push(`  • ${warning}`);
    }
    lines.push("");
    lines.push("Оценка предложена расширением по разнице версий; итог утверждает модератор.");
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const button = state.host.querySelector("[data-rw-action='copy']");
      if (button) {
        const original = button.textContent;
        button.textContent = t("btn.copied", "Скопировано");
        setTimeout(() => {
          button.textContent = original;
        }, 1400);
      }
    } catch (_) {
      /* clipboard may be blocked */
    }
  }

  async function copyEditorDeltaReport() {
    const computed = computeEditorDelta();
    if (!computed) return;
    const lines = [];
    lines.push("HoYoWiki — награда за текущую правку");
    lines.push(`Статья: ${computed.analysis.title || "?"} (entry ${computed.analysis.entryId})`);
    lines.push(`Категория: ${computed.analysis.menu || "не определена"}`);
    lines.push(`База: ${new Date(computed.baselineAt).toLocaleString("ru-RU")}`);
    lines.push(`URL: ${location.href}`);
    lines.push("");
    lines.push(`Итого за правку: ${fmtRange(computed.totalMin, computed.totalMax)} баллов`);
    lines.push("");
    for (const moduleComputed of computed.modules) {
      lines.push(`${moduleComputed.module.title}: ${fmtRange(moduleComputed.min, moduleComputed.max)}`);
      lines.push(`  ${editorDeltaSummary(moduleComputed.delta)}`);
      for (const row of moduleComputed.rows) {
        lines.push(
          `  ${row.subsection ? `${row.subsection.title} / ` : ""}${(row.rule.sections || []).join(" / ")}: ${fmt(row.quantity)} × ${rateLabel(row.rule, row.key)} = ${fmtRange(row.reward.min, row.reward.max)}`
        );
      }
    }
    if (computed.warnings.length) {
      lines.push("");
      lines.push("Предупреждения:");
      for (const warning of computed.warnings) lines.push(`  • ${warning}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const button = state.host.querySelector("[data-rw-action='copy']");
      if (button) {
        const original = button.textContent;
        button.textContent = t("btn.copied", "Скопировано");
        setTimeout(() => {
          button.textContent = original;
        }, 1400);
      }
    } catch (_) {
      /* clipboard may be blocked */
    }
  }

  async function copyReport() {
    if (state.audit) {
      await copyAuditReport();
      return;
    }
    if (isEditorPage() && state.editorView === "delta") {
      await copyEditorDeltaReport();
      return;
    }
    const computed = computeAnalysis();
    if (!computed) return;
    const { analysis } = computed;
    const lines = [];
    lines.push("HoYoWiki — оценка награды");
    lines.push(`Статья: ${analysis.title || "?"}${analysis.entryId ? ` (entry ${analysis.entryId})` : ""}`);
    lines.push(`Категория: ${analysis.menu || "не определена"}`);
    lines.push(`Режим: ${MODES[state.mode].label}`);
    lines.push(`URL: ${analysis.url}`);
    lines.push(`Дата: ${new Date().toLocaleString("ru-RU")}`);
    lines.push("");
    if (computed.checklistOnly) {
      lines.push(`Локализация (полная награда из чек-листа): ${fmtRange(computed.localizationMin, computed.localizationMax)}`);
    } else {
      lines.push(`Оригинал: ${fmtRange(computed.originalMin, computed.originalMax)}`);
      lines.push(`Локализация: ${fmtRange(computed.localizationMin, computed.localizationMax)}`);
      lines.push("Оригинал и локализация — взаимоисключающие варианты, не сумма.");
    }
    lines.push("");
    for (const moduleComputed of computed.modules) {
      if (!moduleComputed.included) continue;
      lines.push(`${moduleComputed.module.title}${moduleComputed.module.id ? ` (модуль ${moduleComputed.module.id})` : ""}: ${fmtRange(moduleComputed.min, moduleComputed.max)}`);
      for (const row of moduleComputed.rows) {
        lines.push(
          `  ${(row.rule.sections || []).join(" / ")}: ${fmt(row.quantity)} × ${rateLabel(row.rule, row.key)} = ${fmtRange(row.reward.min, row.reward.max)} (loc ${fmtRange(row.localization.min, row.localization.max)})`
        );
      }
      if (!moduleComputed.rows.length && moduleComputed.manual) {
        lines.push(`  вручную: ${fmt(moduleComputed.manual)}`);
      }
    }
    if (computed.warnings.length) {
      lines.push("");
      lines.push("Предупреждения:");
      for (const warning of computed.warnings) lines.push(`  • ${warning}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const button = state.host.querySelector("[data-rw-action='copy']");
      if (button) {
        const original = button.textContent;
        button.textContent = t("btn.copied", "Скопировано");
        setTimeout(() => {
          button.textContent = original;
        }, 1400);
      }
    } catch (_) {
      /* clipboard may be blocked */
    }
  }

  // ------------------------------------------------------------------ //
  // Mount / lifecycle
  // ------------------------------------------------------------------ //

  function scheduleRefresh() {
    clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(guard("refresh", async () => {
      if (!state.active || !state.mounted) return;
      // Audit data comes from the API and does not change while the moderator
      // edits scores; re-rendering would only steal focus from the inputs.
      if (state.audit) return;
      // The site's score dialog is an overlay, not article content.  Analysing
      // the page while it is open can count its text as an edit and produce a
      // phantom reward, so let the dedicated live check handle it.
      if (siteDialogIsOpen()) return;
      await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
      state.analysis = analysePage();
      if (isEditorPage() && state.editorView === "delta") {
        await ensureEditorBaseline(state.analysis);
        renderEditorDelta();
      } else {
        render();
      }
      state.rewardRevision += 1;
      chrome.runtime
        .sendMessage({ type: "HWGC_REWARD_UPDATED" })
        .catch(() => {});
    }), 700);
  }

  function refreshEditorAfterConfirm() {
    try {
      if (!isEditorPage() || !state.active || !state.mounted) return;
      state.analysis = analysePage();
      if (state.editorView === "delta") {
        ensureEditorBaseline(state.analysis)
          .then(() => {
            if (!state.active) return;
            renderEditorDelta();
            state.rewardRevision += 1;
            chrome.runtime
              .sendMessage({ type: "HWGC_REWARD_UPDATED" })
              .catch(() => {});
          })
          .catch((error) => console.debug("HWGC editor refresh", error));
      } else {
        render();
        state.rewardRevision += 1;
        chrome.runtime
          .sendMessage({ type: "HWGC_REWARD_UPDATED" })
          .catch(() => {});
      }
    } catch (error) {
      console.debug("HWGC editor refresh", error);
    }
  }

  // Localised labels differ on all 15 wiki languages, so match the common
  // words for "notification" and "load" instead of Russian only.
  const NOTIFICATION_PANEL_TEXT =
    /уведомлен|notification|benachrichtigung|notificaci|notifica|通知|お知らせ|알림|notificação|การแจ้งเตือน|thông báo|bildirim|ilmoitus/i;
  const LOAD_ACTION_LABEL =
    /^(загрузить|load|charger|laden|cargar|carica|caricare|加载|載入|불러오기|โหลด|tải|yükle|завантажити|indir)(\s|$)/i;

  function notificationPanelOpen(button) {
    let node = button;
    for (let depth = 0; depth < 8 && node; depth += 1) {
      if (node === document.body || node === document.documentElement) break;
      const text = node.innerText || "";
      if (text.length <= 3000 && NOTIFICATION_PANEL_TEXT.test(text)) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  function snapshotNotificationBaseline() {
    state.analysis = analysePage();
    state.notificationBaseline = {
      modules: Object.fromEntries(
        (state.analysis.modules || []).map((module) => [
          module.key,
          {
            content: module.content || emptyContent(),
            subsections: Object.fromEntries(
              (module.subsections || []).map((subsection) => [
                subsection.key,
                { content: subsection.content || emptyContent() }
              ])
            )
          }
        ])
      )
    };
  }

  // Content loaded from the staff notification is not the writer's work: mark
  // every module that changed after «Загрузить» so its reward becomes 0.
  function markNotificationModules() {
    const base = state.notificationBaseline;
    if (!base) return;
    const analysis = analysePage();
    const marked = { ...state.notificationModules };
    for (const module of analysis.modules || []) {
      const before = base.modules[module.key];
      let changed = !before;
      if (before) {
        changed = hasAnyDelta(
          diffUnits(before.content, module.content || emptyContent(), editorKind(module))
        );
        if (!changed) {
          for (const subsection of module.subsections || []) {
            const baseSubsection = before.subsections[subsection.key];
            if (
              !baseSubsection ||
              hasAnyDelta(
                diffUnits(
                  baseSubsection.content || emptyContent(),
                  subsection.content || emptyContent(),
                  "custom"
                )
              )
            ) {
              changed = true;
              break;
            }
          }
        }
      }
      if (changed) marked[module.key] = true;
    }
    state.notificationModules = marked;
    state.analysis = analysis;
    if (state.editorBaseline && state.editorBaseline.entryId === analysis.entryId) {
      state.editorBaseline.notification = { ...marked };
      saveEditorBaseline(state.editorBaseline);
    }
    if (state.active) {
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
    }
  }

  function handleNotificationLoadClick(target) {
    let button = target.closest("button, [role='button'], [class*='btn'], .et-button");
    if (!button) {
      const own = (target.innerText || target.textContent || "").replace(/\s+/g, " ").trim();
      if (!/^(загрузить|load)(\s|$)/i.test(own)) return false;
      button = target;
    }
    const label = (button.innerText || button.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!/^(загрузить|load)(\s|$)/i.test(label)) return false;
    if (!notificationPanelOpen(button)) return false;
    snapshotNotificationBaseline();
    setTimeout(guard("notification", markNotificationModules), 500);
    setTimeout(guard("notification", markNotificationModules), 1200);
    setTimeout(guard("notification", markNotificationModules), 2600);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 400);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 1200);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 2400);
    return true;
  }

  function draftImportPromptOpen() {
    const dialog = document.querySelector(
      "[class*='dialog'], [class*='modal'], [role='dialog'], [class*='popup']"
    );
    const text = `${dialog ? dialog.innerText || "" : ""} ${
      document.body ? document.body.innerText || "" : ""
    }`;
    return /не прошла проверку|импортировать повторно|did not pass|import again|re-import|nicht bestanden|no pasó|n'a pas passé|non ha superato|未通过|통과하지|ไม่ผ่าน|không vượt qua|geçmedi|не пройшла/i.test(
      text
    );
  }

  // "Внимание! Поданная статья не прошла проверку. Импортировать повторно
  // для редактирования?" — pressing «Использовать» loads the rejected version.
  // Remember the editor before the import, then score what the import changed.
  function handleDraftImportClick(target) {
    let button = target.closest("button, [role='button'], [class*='btn'], .et-button");
    if (!button) {
      // Some dialogs use a plain div for the action.
      const own = (target.innerText || target.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (
        !/^(использовать|use|import|import again|verwenden|usar|utiliser|utilizza|使用|사용|ใช้|dùng|kullan|застосувати)$/i.test(
          own
        )
      ) {
        return false;
      }
      button = target;
    }
    const label = (button.innerText || button.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
    if (
      !/^(использовать|use|import|import again|verwenden|usar|utiliser|utilizza|使用|사용|ใช้|dùng|kullan|застосувати)$/i.test(
        label
      )
    ) {
      return false;
    }
    if (!draftImportPromptOpen()) return false;
    state.draftMode = true;
    state.analysis = analysePage();
    if (state.analysis.modules && state.analysis.modules.length) {
      snapshotEditorBaseline(state.analysis);
    }
    // Mark the current state as the pre-import version.  Every module loaded
    // by the draft is compared with it, not with the published API — even when
    // the module did not exist before the import.
    state.draftPreImport = true;
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 400);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 1200);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 2400);
    return true;
  }

  function onEditorConfirmClick(event) {
    if (!isEditorPage()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    // The site's own score dialog has a "Подтвердить" button too; it must not
    // confirm the writer's module.
    if (target.closest(".ed-scores-pop, [class*='scores-pop']")) return;
    if (handleNotificationLoadClick(target)) return;
    if (handleDraftImportClick(target)) return;
    // The pencil starts an edit session: remember the module as it is now.
    const editButton = target.closest(".ed-module-btn-edit");
    if (editButton) {
      const moduleElement = editButton.closest(".ed-module");
      if (moduleElement) captureEditorEdit(moduleElement);
      return;
    }
    // Module and section ("child block") buttons live inside an .ed-module.
    const button = target.closest(".ed-module .et-button");
    if (!button) return;
    const label = (button.innerText || "").replace(/\s+/g, " ").trim();
    const isConfirm =
      button.getAttribute("level") === "1" ||
      /Подтвердить|Confirm|Apply|Применить|Готово/i.test(label);
    const isCancel =
      button.getAttribute("level") === "3" || /Отменить|Cancel/i.test(label);
    if (!isConfirm && !isCancel) return;
    const child = button.closest(".ed-module-header-child");
    const moduleElement = child || button.closest(".ed-module");
    if (!moduleElement) return;
    if (isConfirm) {
      markEditorConfirmed(moduleElement);
      // The editor commits the module after the click handler; check twice so
      // both immediate and API-backed updates are picked up.
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 200);
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 900);
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 1600);
    } else {
      const module = editorModuleForElement(moduleElement);
      if (module) delete state.editorEdits[module.key];
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 300);
    }
  }

  function resetQuantities() {
    state.qty = Object.create(null);
    state.variant = Object.create(null);
    state.tier = Object.create(null);
    state.include = Object.create(null);
    state.manual = Object.create(null);
    state.ascendReuse = Object.create(null);
    state.staffZero = Object.create(null);
    state.translation = Object.create(null);
    state.specialLore = null;
    state.menuOverride = "";
    state.audit = null;
    state.auditData = null;
    state.auditRows = [];
    state.auditTypes = Object.create(null);
    state.auditScores = Object.create(null);
    state.auditOpen = Object.create(null);
  }

  function watch() {
    if (state.observer) return;
    state.observer = new MutationObserver(
      guard("page-observer", (mutations) => {
        if (!state.active) return;
        const relevant = mutations.some((mutation) => {
          const target = mutation.target;
          return !(target && target.nodeType === 1 && target.closest && target.closest("#hwgc-root"));
        });
        if (relevant) scheduleRefresh();
      })
    );
    state.observer.observe(document.documentElement, { childList: true, subtree: true });
    // Column dragging changes <col style="width:…"> without adding nodes.
    // Re-render so the table-column warning appears immediately.
    if (!state.tableObserver) {
      let tableTimer = null;
      state.tableObserver = new MutationObserver(
        guard("table-observer", (mutations) => {
          if (!state.active) return;
          const changed = mutations.some((mutation) => {
            const target = mutation.target;
            if (!(target instanceof Element)) return false;
            if (target.closest && target.closest("#hwgc-root")) return false;
            const tag = target.tagName;
            return (
              tag === "COL" ||
              tag === "COLGROUP" ||
              tag === "TABLE" ||
              tag === "TD" ||
              tag === "TH" ||
              (target.closest && Boolean(target.closest("table")))
            );
          });
          if (!changed) return;
          clearTimeout(tableTimer);
          tableTimer = setTimeout(
            guard("table-columns", () => {
              if (!state.active || !state.mounted || state.audit) return;
              if (siteDialogIsOpen()) return;
              state.analysis = analysePage();
              if (isEditorPage() && state.editorView === "delta") {
                renderEditorDelta();
              } else {
                render();
              }
              state.rewardRevision += 1;
              chrome.runtime
                .sendMessage({ type: "HWGC_REWARD_UPDATED" })
                .catch(() => {});
            }),
            250
          );
        })
      );
      state.tableObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["style"],
        subtree: true
      });
    }
    document.addEventListener("click", guard("editor-click", onEditorConfirmClick), true);
    // The site's "Самооценка редактора" dialog opens after "Подать на проверку".
    // Its slider changes a value, not the DOM structure, so the panel must be
    // told to re-read it: otherwise the over-score warning appears only on the
    // next full refresh.
    document.addEventListener("input", scheduleSiteWarningCheck, true);
    document.addEventListener("change", scheduleSiteWarningCheck, true);
    document.addEventListener("click", scheduleSiteWarningCheck, true);
    document.addEventListener("keyup", scheduleSiteWarningCheck, true);
    if (!state.siteObserver) {
      state.siteObserver = new MutationObserver(
        guard("site-observer", (mutations) => {
          if (!state.active) return;
          const relevant = mutations.some((mutation) => {
            const target = mutation.target;
            return !(
              target &&
              target.nodeType === 1 &&
              target.closest &&
              target.closest("#hwgc-root")
            );
          });
          if (relevant) scheduleSiteWarningCheck();
        })
      );
      state.siteObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["style", "class", "aria-valuenow", "value"]
      });
    }
    setInterval(
      guard("tick", () => {
        // Safety net for sliders that only repaint (no DOM mutation/event).
        const siteSignature = siteAssessmentSignature();
        if (siteSignature !== state.siteSignature) {
          state.siteSignature = siteSignature;
          updateSiteWarning();
        }
        const pageKey = rewardPageKey();
        if (pageKey === state.lastPageKey) return;
        state.lastPageKey = pageKey;
        const entry = entryIdFromUrl();
        if (entry !== state.lastEntryId) {
          state.lastEntryId = entry;
          state.editorBaseline = null;
          state.editorSettled = false;
          state.editorEdits = Object.create(null);
          state.editorConfirmed = Object.create(null);
          state.confirmedRewards = Object.create(null);
          state.notificationModules = Object.create(null);
          state.notificationBaseline = null;
          state.draftMode = false;
          state.editorView = "delta";
          state.siteWarningText = "";
        }
        resetQuantities();
        if (state.active) onShow();
      }),
      900
    );
  }

  function mount() {
    const shadow = document.querySelector("#hwgc-root")?.shadowRoot;
    const host = shadow && shadow.querySelector("[data-role='reward-view']");
    if (!shadow || !host) return false;
    if (host.dataset.mounted === "1") return true;

    host.dataset.mounted = "1";
    host.innerHTML = markup();
    state.shadow = shadow;
    state.host = host;
    state.mounted = true;

    host.addEventListener("input", guard("panel-input", onInput));
    host.addEventListener("change", guard("panel-change", onChange));
    host.addEventListener("click", guard("panel-click", onClick));
    watch();
    return true;
  }

  async function refreshChecklistIfNeeded() {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "REFRESH_CHECKLIST",
        maxAgeMs: 6 * 60 * 60 * 1000
      });
      if (!response || !response.ok || response.cached) return;
      const stored = await chrome.storage.local.get([
        "translationChecklist",
        "translationChecklistMeta"
      ]);
      if (!stored.translationChecklist || !state.data) return;
      state.data.checklist = stored.translationChecklist.by_entry || {};
      state.data.checklistMeta = stored.translationChecklistMeta || null;
      if (state.active && !state.audit) {
        state.analysis = analysePage();
        if (isEditorPage() && state.editorView === "delta") {
          await ensureEditorBaseline(state.analysis);
          renderEditorDelta();
        } else {
          render();
        }
      }
    } catch (_) {
      /* background may be unavailable */
    }
  }

  async function onShow() {
    if (!mount()) return;
    state.active = true;
    const pageKey = rewardPageKey();
    if (state.lastPageKey !== pageKey) {
      const entry = entryIdFromUrl();
      if (entry !== state.lastEntryId) {
        state.lastEntryId = entry;
        state.editorBaseline = null;
        state.editorSettled = false;
        state.editorEdits = Object.create(null);
        state.editorConfirmed = Object.create(null);
    state.confirmedRewards = Object.create(null);
        state.notificationModules = Object.create(null);
        state.notificationBaseline = null;
        state.draftMode = false;
        state.editorView = "delta";
        state.siteWarningText = "";
      }
      state.lastPageKey = pageKey;
      resetQuantities();
    }
    if (!state.data) {
      state.host.querySelector("[data-rw='list']").innerHTML =
        `<div class="hwgc-rw-empty-row">${escapeHtml(
          t(
            "reward.loading",
            "Загружаю правила 2.2, чек-лист и данные статьи…"
          )
        )}</div>`;
      try {
        await ensureData();
        refreshChecklistIfNeeded();
      } catch (error) {
        state.host.querySelector("[data-rw='banner']").hidden = false;
        state.host.querySelector("[data-rw='banner']").textContent = `${t(
          "error.loadData",
          "Не удалось загрузить данные"
        )}: ${error.message}`;
        return;
      }
    }

    const audit = detectAudit();
    if (audit) {
      state.audit = audit;
      if (
        !state.auditData ||
        state.auditData.auditId !== audit.auditId ||
        state.auditData.lang !== audit.lang
      ) {
        state.host.querySelector("[data-rw='summary']").innerHTML =
          `<div class="hwgc-rw-note">Загружаю старую и новую версии статьи…</div>`;
        state.host.querySelector("[data-rw='list']").innerHTML = "";
        try {
          await loadAuditData(audit);
          await loadAuthorIds();
        } catch (error) {
          state.host.querySelector("[data-rw='banner']").hidden = false;
          state.host.querySelector("[data-rw='banner']").innerHTML =
            `<div>• ${escapeHtml(
              t("error.loadData", "Не удалось загрузить данные")
            )}: ${escapeHtml(error.message)}</div>`;
          state.host.querySelector("[data-rw='list']").innerHTML =
            `<div class="hwgc-rw-empty-row">${escapeHtml(
              t("error.loadData", "Не удалось загрузить данные")
            )}</div>`;
          return;
        }
      }
      renderAudit();
      return;
    }

    state.audit = null;
    if (isEditorPage()) {
      // While the site's own score dialog is open, keep the frozen analysis:
      // its text must not be counted as writer edits.
      if (siteDialogIsOpen() && state.analysis) {
        if (state.editorView === "delta") renderEditorDelta();
        else render();
        return;
      }
      state.analysis = analysePage();
      await ensureEditorBaseline(state.analysis);
      if (state.editorView === "delta") {
        renderEditorDelta();
        // The delta is DOM-based; enrich with API data in the background so
        // the panel opens immediately.
        loadEntryData(entryIdFromUrl())
          .then((data) => {
            if (!data || !state.active) return;
            state.analysis = analysePage();
            ensureEditorBaseline(state.analysis)
              .then(() => {
                if (!state.active) return;
                if (state.editorView === "delta") renderEditorDelta();
                else render();
              })
              .catch((error) => console.debug("HWGC editor baseline", error));
          })
          .catch((error) => console.debug("HWGC editor data", error));
        return;
      }
    }
    await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
    state.analysis = analysePage();
    render();
  }

  async function refreshView(force = false) {
    if (state.audit) {
      if (force) {
        state.host.querySelector("[data-rw='summary']").innerHTML =
          `<div class="hwgc-rw-note">Загружаю старую и новую версии статьи…</div>`;
        state.host.querySelector("[data-rw='list']").innerHTML = "";
        try {
          await loadAuditData(state.audit);
          await loadAuthorIds();
        } catch (error) {
          state.host.querySelector("[data-rw='banner']").hidden = false;
          state.host.querySelector("[data-rw='banner']").innerHTML =
            `<div>• ${escapeHtml(
              t("error.loadData", "Не удалось загрузить данные")
            )}: ${escapeHtml(error.message)}</div>`;
          return;
        }
      }
      renderAudit();
      return;
    }
    await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
    state.analysis = analysePage();
    if (isEditorPage() && state.editorView === "delta") {
      await ensureEditorBaseline(state.analysis);
      renderEditorDelta();
      return;
    }
    render();
  }

  function onHide() {
    state.active = false;
  }

  window.__HWGC_REWARD__ = {
    mount,
    onShow: guard("show", onShow),
    onHide: guard("hide", onHide),
    revision: () => state.rewardRevision,
    refresh: guard("view", () => {
      if (!state.active) return;
      return refreshView(false);
    })
  };

  // Remember the current article so SPA transitions within the same entry do
  // not reset the reward or discard the baseline.
  state.lastPageKey = rewardPageKey();
  state.lastEntryId = entryIdFromUrl();

  // On an editor page, remember the initial article as the baseline before
  // the panel is opened.  The editor loads asynchronously, so wait for modules.
  if (isEditorPage()) {
    const timer = setInterval(async () => {
      if (state.editorBaseline) {
        clearInterval(timer);
        return;
      }
      if (!document.querySelector(".ed-module")) return;
      try {
        await ensureData();
        await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
        state.analysis = analysePage();
        await ensureEditorBaseline(state.analysis);
        clearInterval(timer);
      } catch (_) {
        /* try again on the next tick */
      }
    }, 800);
    setTimeout(() => clearInterval(timer), 20000);
  }

  // If the panel is already present, mount immediately; content.js also calls
  // mount() after it creates the panel.
  if (document.querySelector("#hwgc-root")?.shadowRoot) mount();
})();
