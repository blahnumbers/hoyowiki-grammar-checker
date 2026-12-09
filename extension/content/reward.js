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

  // The scoring core (scoring/core.js): the rules and the scorer.  It reads
  // the interface strings and, outside a scoring run, the live state
  // through these two.
  HWGC_CORE.configure({
    t: (key, fallback) => t(key, fallback),
    liveEnv: () => liveScoringEnv
  });
  const {
    CHARACTER_LORE_FAMILY,
    DOMAIN,
    RESOURCE_FAMILY,
    SECTION_CHOICE_MERGE,
    addedLoreWords,
    apiModuleElement,
    ascendReuseEnabled,
    buildSubsections,
    cachedDiffUnits,
    candidatesFor,
    collectSectionFlags,
    contentHasData,
    countMentionRowsInElement,
    decidedRow,
    diffUnits,
    editorKind,
    emptyContent,
    emptyScoringBase,
    englishSectionName,
    hasAnyDelta,
    isAscendModule,
    isFreeFormModule,
    linkedRowCount,
    linkedTableCount,
    mediaEntriesInElement,
    moduleHasContent,
    moduleLoreKind,
    normalise,
    parseComponentData,
    recommendationKeys,
    relationshipRowsInElement,
    roundReward,
    rowSectionKey,
    ruleMatchesMenu,
    scoreArticle,
    sectionFragment,
    sectionTableFor,
    setItemRows,
    splitAtHeadings,
    tableDataRows,
    tierIndexFor,
    translateMenu,
    translateModule,
  } = HWGC_CORE;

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

  // ------------------------------------------------------------------ //
  // Section headings the rules do not recognise
  //
  // A heading under no recognised section that holds content (a localized
  // name SECTION_EN does not know, a free-form title) is flagged in the
  // panel with a picker of the sections this category pays.  The choice is
  // local to this browser and saved per article language, category and
  // heading text, so the same heading is recognised in every article.  It is
  // a fallback for recognition failures, not a way to score: moderators send
  // an article back when a recognised heading should have been used
  // (owner, 2026-12-05).
  // ------------------------------------------------------------------ //

  const SECTION_CHOICES_KEY = "hwgcSectionChoices";
  const SECTION_CHOICE_NONE = "none";

  async function loadSectionChoices() {
    try {
      const stored = await chrome.storage.local.get(SECTION_CHOICES_KEY);
      const value = stored && stored[SECTION_CHOICES_KEY];
      state.sectionChoices = Object.assign(
        Object.create(null),
        value && typeof value === "object" ? value : {}
      );
    } catch (_) {
      /* storage can be unavailable on some pages */
    }
  }

  async function saveSectionChoice(key, value) {
    if (!key) return;
    if (value) state.sectionChoices[key] = value;
    else delete state.sectionChoices[key];
    try {
      await chrome.storage.local.set({ [SECTION_CHOICES_KEY]: { ...state.sectionChoices } });
    } catch (_) {
      /* the choice still applies to this page */
    }
  }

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
    auditTranslations: { ids: new Set(), titles: new Set() },
    auditTypes: Object.create(null),
    auditScores: Object.create(null),
    auditOpen: Object.create(null),
    rewardRevision: 0,
    editorBaseline: null,
    // Modules open for editing (pencil clicked, not yet confirmed or
    // cancelled).  Their score is frozen at the last confirmation: writers
    // paste large chunks and edit them in place, and a live score would be
    // misleading (owner, 2026-12-05).
    rewardMode: "view",
    scoreHistory: [],
    historyIndex: -1,
    diffCache: new Map(),
    sectionChoices: Object.create(null),
    sectionFlags: null,
    englishCache: new Map(),
    englishRetryTimer: null,
    englishRetryCount: 0,
    ruleHints: Object.create(null),
    lateRetryTimer: null,
    lateRetryCount: 0,
    editorView: "delta",
    mode: "first",
    loc: false,
    menuOverride: "",
    variant: Object.create(null),
    tier: Object.create(null),
    include: Object.create(null),
    ascendReuse: Object.create(null),
    // The scoring run in progress (scoreArticle, pageScoringEnv).
    scoringEnv: null,
    translation: Object.create(null),
    specialLore: null,
    specialLoreAuto: null,
    currentUid: "",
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

  function plainText(value) {
    return String(value == null ? "" : value)
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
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

  // "Story" titles: the Description module (a story component) in some
  // languages, the free-form lore module in others (10920 vi: "Câu Chuyện"
  // is both).
  const STORY_TITLES = new Set(["câu chuyện", "histoire", "história", "historia", "kisah"]);

  /**
   * English name of a page module, the key of its rules.  The module's own
   * title decides; the English page of the same entry names only titles the
   * tables do not know (englishName, by module id).
   */
  function moduleEnglishTitle(title, component, englishName) {
    const text = String(title || "").trim();
    if (component === "customize" && STORY_TITLES.has(text.toLowerCase())) return "Lore";
    const known = translateModule(text);
    if (known && known !== text) return known;
    return englishSectionName(englishName || text);
  }

  // The English page's name/markup for a localized module, by module id.
  // Never by position: language teams fill different modules, so the n-th
  // module of one language is another module in English (10920 vi: the
  // recommendations at the position of English Voice-Over).  Compare the
  // canonical titles so "Mentions" never borrows another module's name.
  function englishReferenceForModule(module, reference) {
    if (!reference || !module) return { name: "", markup: "" };
    const id = String(module.id || "");
    const name = (id && reference.names && reference.names[id]) || "";
    const markup = (id && reference.html && reference.html[id]) || "";
    const canonical = normalise(englishSectionName(module.titleEn || module.title || ""));
    if (name && normalise(englishSectionName(name)) === canonical) return { name, markup };
    // A title with a known translation that does not match the English
    // module is another module: 11163 keeps "Media" under the id of its
    // recommendations.  Only unknown titles borrow the English name.
    const title = String(module.title || "").trim();
    if (title && translateModule(title) !== title) return { name: "", markup: "" };
    return { name, markup };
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

    // The check list is the live Google Sheet, downloaded by the background
    // script and kept in storage (refreshed every 6 hours).  There is no
    // bundled copy: its amounts must be the ones currently in use.  With
    // nothing stored yet (first run), ask for a download and wait for it.
    const storedChecklist = async () => {
      try {
        const stored = await chrome.storage.local.get([
          "translationChecklist",
          "translationChecklistMeta"
        ]);
        const meta = stored.translationChecklistMeta || null;
        const list = stored.translationChecklist;
        const usable = list && list.by_entry && Object.keys(list.by_entry).length;
        return { checklist: usable ? list : null, meta };
      } catch (_) {
        return { checklist: null, meta: null }; // storage can be unavailable
      }
    };
    let { checklist, meta: checklistMeta } = await storedChecklist();
    if (!checklist) {
      await Promise.race([
        chrome.runtime.sendMessage({ type: "REFRESH_CHECKLIST", maxAgeMs: 0 }).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 20000))
      ]);
      ({ checklist, meta: checklistMeta } = await storedChecklist());
    }
    if (!checklist) checklist = { by_entry: {} };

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
    await loadSectionChoices();
    return state.data;
  }

  function checklistFor(entryId) {
    if (!entryId || !state.data || !state.data.checklist) return null;
    return state.data.checklist[String(entryId)] || null;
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

  function rewardModeLabel(mode) {
    const labels = {
      view: t("mode.view", "Просмотр"),
      "edit-new": t("mode.editNew", "Новый черновик"),
      "edit-existing": t("mode.editExisting", "Правка статьи"),
      audit: t("mode.audit", "Аудит"),
      "no-article": t("mode.noArticle", "Статья не открыта")
    };
    return labels[mode] || mode;
  }

  function detectRewardMode() {
    if (auditIdFromUrl() || state.audit) return "audit";
    if (!isEditorPage()) {
      if (!entryIdFromUrl()) return "no-article";
      return "view";
    }
    if (
      state.entryData &&
      state.entryData.page &&
      publishedPageHasContent(state.entryData.page)
    ) {
      return "edit-existing";
    }
    return "edit-new";
  }

  // ------------------------------------------------------------------ //
  // Wiki API: module data that is not visible in the DOM
  // "Дополнительно" opens in a popup, gallery/video items are lazy-loaded,
  // and the editor hides several modules.  The public entry API is the
  // reliable source for those counts.
  // ------------------------------------------------------------------ //

  function pageLang() {
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get("lang") || params.get("audit_lang") || "";
    if (fromUrl) return fromUrl;
    // The wiki keeps the selected language in a cookie; <html lang> and the
    // interface language are fallbacks.  Without this an English article
    // without ?lang=... was treated as Russian and paid at the RU lore rate.
    const cookie = String(document.cookie || "").match(
      /(?:^|;\s*)mi18nLang=([^;]+)/i
    );
    if (cookie) return decodeURIComponent(cookie[1]);
    const htmlLang = document.documentElement && document.documentElement.lang;
    if (htmlLang) return htmlLang;
    const uiLang = window.__HWGC_I18N__ && window.__HWGC_I18N__.lang;
    if (uiLang) return uiLang;
    return "ru-ru";
  }

  function countMentionRowsInDoc(doc) {
    return countMentionRowsInElement(doc);
  }

  const CHARACTER_LORE_OPTIONS = [
    ["relationships", "Relationships"],
    ["quests", "Quest descriptions"]
  ];

  function recommendationKeysFromHtml(html) {
    if (!html || !/custom-entry|<h[1-4]/i.test(html)) return null;
    return recommendationKeys(new DOMParser().parseFromString(html, "text/html").body);
  }

  // Module names and the menu from the English version of the same entry.
  // Rule sheets are English, so this makes the matching independent of the
  // language the article is displayed in.
  // A slow or rate-limited English API call must not silently downgrade the
  // score: retry it and re-render once the structure arrives.
  function scheduleEnglishRetry(entryId) {
    if (!entryId || state.englishRetryTimer) return;
    if ((state.englishRetryCount || 0) >= 4) return;
    state.englishRetryCount = (state.englishRetryCount || 0) + 1;
    state.englishRetryTimer = setTimeout(() => {
      state.englishRetryTimer = null;
      if (!state.active || !state.mounted || state.audit) return;
      ensureEnglishReference(entryId, pageLang())
        .then(() => {
          if (!state.entryEnglish || state.entryEnglishKey !== entryId) return;
          if (!state.active || !state.mounted || state.audit) return;
          state.analysis = analysePage();
          if (isEditorPage() && state.editorView === "delta") {
            renderEditorDelta();
          } else {
            render();
          }
          state.rewardRevision += 1;
        })
        .catch(() => {});
    }, 1500);
  }

  async function ensureEnglishReference(entryId, lang) {
    if (!entryId) return;
    if (/^en(?:-|$)/i.test(String(lang || ""))) return;
    if (state.entryEnglish && state.entryEnglishKey === entryId) return;
    const cached = state.englishCache.get(entryId);
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
      state.entryEnglish = cached.reference;
      state.entryEnglishKey = entryId;
      return;
    }
    try {
      const data = await fetchApi(
        `entry_page_v2?entry_page_id=${entryId}&lang=en-us`,
        "en-us"
      );
      const page = data && data.page;
      if (!page) return;
      const names = {};
      const html = {};
      (page.modules || []).forEach((module) => {
        const id = String(module.id || "");
        names[id] = module.name || "";
        let markup = "";
        for (const component of module.components || []) {
          if (component.component_id !== "customize") continue;
          const payload = parseComponentData(component);
          if (payload && typeof payload.data === "string") markup += payload.data;
        }
        if (markup) html[id] = markup;
      });
      state.entryEnglish = {
        page,
        names,
        html,
        menu: page.menu_name || ""
      };
      state.entryEnglishKey = entryId;
      state.englishCache.set(entryId, {
        at: Date.now(),
        reference: state.entryEnglish
      });
      if (state.englishCache.size > 12) {
        const oldest = [...state.englishCache.entries()].sort(
          (a, b) => a[1].at - b[1].at
        )[0];
        if (oldest) state.englishCache.delete(oldest[0]);
      }
    } catch (_) {
      // The local language is still usable, but its section names may hide
      // rows.  Retry the English reference in the background.
      scheduleEnglishRetry(entryId);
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
      state.entryData = { page };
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

  // ------------------------------------------------------------------ //
  // Table column widths
  // ------------------------------------------------------------------ //
  // HoYoWiki tables use table-layout: fixed.  With merged cells the widths
  // are naturally different, so those tables are ignored.  A table without
  // merges must have equal columns; an explicit <col style="width:…"> from a
  // column drag makes them unequal.
  // Free-form ("customize") sections only: the wiki lays out the tables of
  // its own sections itself (owner, 2026-12-07).  Tables are numbered over
  // the whole page, as the reader counts them.
  function isFreeFormElement(element) {
    return /^\d+_customize$/i.test(element.id || "") ||
      /(?:^|\s)anchor_entry_module_customize_/.test(element.className || "");
  }

  function tableColumnWarnings(roots) {
    const warnings = [];
    let index = 0;
    for (const root of roots || []) {
      const freeForm = isFreeFormElement(root);
      for (const table of root.querySelectorAll("table")) {
        index += 1;
        if (!freeForm || !table.isConnected) continue;
        const signature = tableWidthSignature(table);
        if (unequalTableSignature(signature)) {
          warnings.push({ index, columns: signature.split("|").length });
        }
      }
    }
    return warnings;
  }

  function tableWarningsNow() {
    const items = currentTableColumnWarnings();
    return items.length ? [tableColumnsWarningText(items)] : [];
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

  // Option lists for the unrecognised-heading picker, per category.
  function sectionChoiceOptions(family) {
    if (family === RESOURCE_FAMILY) return RESOURCE_SECTION_OPTIONS;
    if (family === CHARACTER_LORE_FAMILY) return CHARACTER_LORE_OPTIONS;
    return [];
  }

  function sectionFlagsHtml(flags) {
    if (!flags || !flags.length) return "";
    const lines = flags
      .map((flag) => {
        const options = [
          ["", t("section.choose", "— не распознан —")],
          [SECTION_CHOICE_MERGE, t("section.merge", "Часть раздела выше")],
          ...sectionChoiceOptions(flag.family),
          [SECTION_CHOICE_NONE, t("section.none", "Не оплачивается")]
        ];
        const where = flag.module ? ` <small>(${escapeHtml(flag.module)})</small>` : "";
        return `<label class="hwgc-rw-section-flag"><span>«${escapeHtml(flag.title)}»${where}</span>
          <select class="hwgc-rw-select" data-rw-section-choice="${escapeAttr(flag.key)}">${options
            .map(([value, label]) => `<option value="${escapeAttr(value)}">${escapeHtml(label)}</option>`)
            .join("")}</select></label>`;
      })
      .join("");
    return `<div class="hwgc-rw-warning hwgc-rw-section-flags">• ${escapeHtml(
      t(
        "section.unrecognized",
        "Разделы не распознаны и не оценены. Выберите, что это за раздел: выбор сохраняется только в этом браузере и применяется ко всем статьям с таким заголовком."
      )
    )}${lines}</div>`;
  }

  function fillBanner(banner, warnings, computed) {
    const flags = (computed && computed.sectionFlags) || [];
    banner.hidden = !warnings.length && !flags.length;
    banner.innerHTML =
      warnings.map((warning) => warningLineHtml(warning)).join("") + sectionFlagsHtml(flags);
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

  // A table's stored column widths, "w1|w2|…" ("" for a column without
  // one), or "span" when merged cells hide the columns.  The editor stores a
  // dragged width in <colgroup> (live, while dragging) and as colwidth="…"
  // on the cells; the article view renders the same HTML.  Rendered widths
  // are not used: columns sized by their text are rarely equal.
  function tableWidthSignature(table) {
    const cols = [...table.querySelectorAll(":scope > colgroup > col")];
    if (cols.length) {
      if (cols.some((col) => Number(col.getAttribute("span") || 1) > 1)) return "span";
      return cols
        .map((col) => {
          const match = String(col.getAttribute("style") || "").match(/(?:^|;)\s*width\s*:\s*([\d.]+)px/i);
          return match ? String(Math.round(Number(match[1]))) : "";
        })
        .join("|");
    }
    // A table with colspan/rowspan in its first row cannot be mapped to plain
    // columns, so it is ignored.
    const firstRow = table.querySelector("tr");
    if (!firstRow) return "";
    const cells = [...firstRow.children].filter((cell) => cell.tagName === "TD" || cell.tagName === "TH");
    if (!cells.length || cells.some((cell) => cell.colSpan > 1 || cell.rowSpan > 1)) return "span";
    return cells
      .map((cell) => {
        const value = String(cell.getAttribute("colwidth") || "").trim();
        return /^\d+(\.\d+)?$/.test(value) ? String(Math.round(Number(value))) : "";
      })
      .join("|");
  }

  // Audit works with the API HTML.
  function htmlTableSignatures(module) {
    const signatures = [];
    for (const component of (module && module.components) || []) {
      const payload = parseComponentData(component);
      if (!payload || typeof payload.data !== "string" || !payload.data) continue;
      const doc = new DOMParser().parseFromString(payload.data, "text/html");
      const freeForm = component.component_id === "customize";
      for (const table of doc.querySelectorAll("table")) {
        signatures.push(freeForm ? tableWidthSignature(table) : "");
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
        error: true
      };
    }
  }

  // HoYoWiki's own limit for a module (reward_caps.json: per article, else
  // per category and module name), shown as a note on its card.  Returns
  // the matching row.
  function setModuleCap(module, capsEntry, menuCaps) {
    const entryRow =
      capsEntry && capsEntry.modules
        ? capsEntry.modules.find((row) => String(row[0]) === String(module.id))
        : null;
    const menuRow =
      !entryRow && menuCaps.length
        ? menuCaps.find((row) => normalise(row[1]) === normalise(module.title))
        : null;
    const [first, add, error, unpublished] = entryRow
      ? entryRow.slice(2, 6)
      : menuRow
        ? menuRow.slice(3, 7)
        : [];
    module.cap = entryRow || menuRow ? { first, add, error, unpublished } : null;
    return entryRow || menuRow || null;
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
    const store = isEditorPage() ? editorStoreFor(entryId) : null;
    const pageMenu = (store && store.page.menu_name) || "";
    const detectedMenu =
      (capsEntry && capsEntry.menu) ||
      englishMenu ||
      translateMenu(menuFromBreadcrumb()) ||
      (pageMenu && (translateMenu(pageMenu) || pageMenu)) ||
      "";
    const menu = state.menuOverride || detectedMenu;
    const menuCaps = (caps.menu_sections || []).filter((row) => row[0] === menu);
    const edit = isEditMode();
    const setMenu = (modules) => {
      for (const module of modules) {
        module.analysisMenu = menu;
        for (const subsection of module.subsections || []) subsection.analysisMenu = menu;
      }
      return modules;
    };

    // The page is read from the API, as the audit reads a revision: in the
    // editor the draft in the editor's store, else the published page.
    // Without it there is nothing to score: the rendered page is not read.
    const page = store
      ? store.page
      : !isEditorPage() && state.entryData && state.entryDataKey === `${entryId}|${pageLang()}`
        ? state.entryData.page
        : null;
    const english = state.entryEnglish && state.entryEnglishKey === entryId ? state.entryEnglish : null;
    const modules = page ? apiPageModules(page, english) : [];
    for (const module of modules) setModuleCap(module, capsEntry, menuCaps);
    return {
      entryId,
      title: (page && page.name) || (capsEntry && capsEntry.name) || document.title.replace(/\s*[-|].*$/, "") || "",
      menu,
      detectedMenu,
      edit,
      // The article view asked the API and got no page.
      unavailable: !page && !isEditorPage() && Boolean(entryId) && state.entryDataKey === `${entryId}|${pageLang()}`,
      modules: setMenu(modules),
      capsEntry,
      url: location.href
    };
  }

  // ------------------------------------------------------------------ //
  // Editor: reward only for content added after the baseline snapshot
  // ------------------------------------------------------------------ //

  // A schema bump invalidates baselines captured by older versions (they could
  // be taken before the editor finished loading).
  const EDITOR_BASELINE_SCHEMA = 6;

  function editorBaselineKey(entryId) {
    let token = "";
    try {
      token = sessionStorage.getItem("hwgcTabToken") || "";
      if (!token) {
        token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem("hwgcTabToken", token);
      }
    } catch (_) {
      token = "default";
    }
    return `rewardEditorBaseline:${entryId}:${token}`;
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
      return baseline && baseline.entryId === entryId && baseline.schema === EDITOR_BASELINE_SCHEMA ? baseline : null;
    } catch (_) {
      return null;
    }
  }

  // The editor's comparison point (owner, 2026-12-07): the published page,
  // or the draft when the writer pressed «База».  Staff (PGC) content is
  // measured from the state it was pushed in, so only the writer's own
  // changes to it pay.
  //   { entryId, at (0: published), schema, page: API page | null,
  //     staff: { moduleId: API module, "0": { desc } } }
  function snapshotEditorBaseline() {
    const entryId = entryIdFromUrl();
    const store = editorStoreFor(entryId);
    if (!store) return;
    HWGC_CORE.clearDiffCache();
    state.editorBaseline = { entryId, at: Date.now(), schema: EDITOR_BASELINE_SCHEMA, page: store.page, staff: {} };
    saveEditorBaseline(state.editorBaseline);
  }

  // The editor's draft (editor-store.js), when it is this article's.
  function editorStoreFor(entryId) {
    const store = state.editorStore;
    if (!store || !store.page || !entryId) return null;
    return !store.page.id || String(store.page.id) === String(entryId) ? store : null;
  }

  // A module filled with content staff pushed (the editor's notification):
  // not the writer's work, so the whole-article estimate does not pay it.
  function editorStaffModule(module) {
    const store = isEditorPage() ? editorStoreFor(entryIdFromUrl()) : null;
    return Boolean(store && module && (store.staffModules || []).includes(String(module.id)));
  }

  // The published page: null while it loads, an empty page for an article
  // that was never published.
  function publishedPageFor(entryId) {
    if (!entryId || state.entryDataKey !== `${entryId}|${pageLang()}`) return null;
    return (state.entryData && state.entryData.page) || { id: entryId, desc: "", modules: [], version: "0" };
  }

  function publishedPageHasContent(page) {
    if (!page) return false;
    if (String(page.desc || "").replace(/<[^>]*>/g, "").trim()) return true;
    for (const module of page.modules || []) {
      if (contentHasData(extractContent(module))) return true;
    }
    return false;
  }

  async function ensureEditorBaseline() {
    const entryId = entryIdFromUrl();
    if (!isEditorPage() || !entryId) return;
    if (!(state.editorBaseline && state.editorBaseline.entryId === entryId)) {
      const stored = await loadEditorBaseline(entryId);
      state.editorBaseline = stored || { entryId, at: 0, schema: EDITOR_BASELINE_SCHEMA, page: null, staff: {} };
    }
    // Staff content: each module as it first shows as pushed.
    const store = editorStoreFor(entryId);
    if (!store) return;
    const staff = state.editorBaseline.staff;
    let added = false;
    for (const id of store.staffModules || []) {
      if (staff[id]) continue;
      const module =
        id === "0" ? { desc: store.page.desc || "" } : (store.page.modules || []).find((item) => String(item.id) === id);
      if (!module) continue;
      staff[id] = module;
      added = true;
    }
    if (added) saveEditorBaseline(state.editorBaseline);
  }

  // ------------------------------------------------------------------ //
  // Scoring an article: the one orchestration for the article view, the
  // editor and the audit.  A mode only builds the entries (each module and
  // the state it is measured against) and shows the result.
  //
  // entries, in page order: { module, base, hold, floor, unpaid }
  //   module   the module, as it is scored and shown
  //   base     the state it is measured against; emptyScoringBase() for a
  //            first fill
  //   hold     { rows, delta, min, max, locMin, locMax }: shown as it is,
  //            not scored (the editor's module open for editing)
  //   floor    the same shape: the score already paid; never pay less
  //   unpaid   shown, not paid (switched off, staff notice)
  // firstFill: the article had no content before (Game Mechanics: the
  // check list pays the whole article).
  //
  // Returns { modules: items, wholeArticle, warnings, ...articleTotals }.
  // An item: { module, entry, rows, delta, changed, min, max, locMin,
  // locMax, checklist, loreWords }.
  // ------------------------------------------------------------------ //
  // Everything the rules know besides the modules they score: the rate
  // sheet, the English page, the page language, the article's tags, and the
  // choices made in the panel (variants, tiers, translation and Ascend
  // toggles, heading choices).  The page layer gathers it once per scoring
  // run (pageScoringEnv) and passes it to scoreArticle (env); the rules read
  // it through scoringEnv(), never from the page or the panel state.
  // Outside a run (a card drawn on its own) scoringEnv() reads the live
  // state, lazily.
  function pageScoringEnv() {
    return {
      rules: state.data,
      english: state.entryEnglish,
      lang: String(pageLang() || "").toLowerCase(),
      placeName: placeNameFilterState(),
      filterIds: currentRewardFilterIds(),
      variant: state.variant,
      tier: state.tier,
      translation: state.translation,
      ascendReuse: state.ascendReuse,
      sectionChoices: state.sectionChoices
    };
  }

  const liveScoringEnv = {
    get rules() { return state.data; },
    get english() { return state.entryEnglish; },
    get lang() { return String(pageLang() || "").toLowerCase(); },
    get placeName() { return placeNameFilterState(); },
    get filterIds() { return currentRewardFilterIds(); },
    get variant() { return state.variant; },
    get tier() { return state.tier; },
    get translation() { return state.translation; },
    get ascendReuse() { return state.ascendReuse; },
    get sectionChoices() { return state.sectionChoices; }
  };

  // An article's description (Abstract, module 0) as module content.
  function descContent(desc) {
    const html = String(desc || "");
    const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return { ...emptyContent(), text, rawLength: html.length, textLen: text.length };
  }

  // The result carries `sectionFlags`: headings this revision has that the
  // rules did not recognise (see flagUnrecognizedSection).
  function computeEditorDelta() {
    return collectSectionFlags(computeEditorDeltaScored);
  }

  // The editor: the draft in the editor's store over the published page (or
  // the «База» snapshot), scored exactly as the moderator audit scores a
  // revision.  The store changes only when a module is confirmed, so a
  // module open for editing keeps its last confirmed state.
  function computeEditorDeltaScored() {
    const analysis = state.analysis;
    const entryId = analysis && analysis.entryId;
    const store = editorStoreFor(entryId);
    const baseline = state.editorBaseline && state.editorBaseline.entryId === entryId ? state.editorBaseline : null;
    const basePage = baseline && baseline.page ? baseline.page : publishedPageFor(entryId);
    if (!store || !baseline || !basePage) return null;
    const english = state.entryEnglish && state.entryEnglishKey === entryId ? state.entryEnglish : null;
    const byKey = (page) => new Map(apiPageModules(page, english).map((module) => [module.key, module]));
    const baseModules = byKey(basePage);
    const staff = baseline.staff || {};
    const staffModules = byKey({
      desc: staff[0] ? staff[0].desc : "",
      modules: Object.entries(staff).filter(([id]) => id !== "0").map(([, module]) => module)
    });
    const firstFill = !publishedPageHasContent(basePage);
    const entries = analysis.modules.map((module) => {
      const old = staffModules.get(module.key) || baseModules.get(module.key);
      const base = old ? scoringBaseFromApi(old, module) : emptyScoringBase();
      const changed =
        hasAnyDelta(cachedDiffUnits(base.content, module.content || emptyContent(), editorKind(module))) ||
        Boolean(module.signature && module.signature !== base.signature);
      return { module, base, unpaid: !changed && !firstFill };
    });
    const result = scoreArticle({
      env: pageScoringEnv(),
      menu: analysis.menu,
      modules: analysis.modules,
      entries,
      checklist: checklistScope(checklistFor(entryId)),
      specialLore: isSpecialLoreAuthor(),
      firstFill,
      domainType:
        analysis.menu === "Domain"
          ? domainTypeForPage(store.page, basePage, english && english.page)
          : ""
    });
    // Cards for what this edit pays; a changed lore module without a score
    // yet keeps its card for the "paid by words" toggle.
    const modules = result.modules.filter(
      (item) =>
        item.rows.length ||
        item.min ||
        (item.changed && hasAnyDelta(item.delta) && moduleLoreKind({ module: item.module }, analysis.menu))
    );
    return {
      ...result,
      analysis,
      modules,
      // Column widths from the editor itself: the warning shows while a
      // column is dragged, before the module is confirmed.
      warnings: [
        ...tableWarningsNow(),
        ...revisionWarnings(basePage, store.page, { tables: false }),
        ...result.warnings
      ],
      baselineAt: baseline.page ? baseline.at : 0
    };
  }

  // English section names offered as a read-only hint when a module was not
  // recognised.  Selecting one never changes the score.
  function hintSectionsFor(menu) {
    const table = sectionTableFor(menu);
    if (table) {
      return table.SECTIONS.map((section) => section.label).sort((a, b) => a.localeCompare(b));
    }
    const candidates = candidatesFor(menu);
    const out = new Set();
    for (const rule of (state.data && state.data.content) || []) {
      if (!ruleMatchesMenu(rule, candidates)) continue;
      for (const section of rule.sections || []) {
        const text = String(section || "").trim();
        if (text) out.add(text);
      }
    }
    return [...out].sort((left, right) => left.localeCompare(right));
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
    // English names/menu are the canonical structure for the moderator audit
    // too, so Events/Lore/Locations are recognised in every article language.
    await ensureEnglishReference(entryId, audit.lang);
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
      // Pictures: <custom-image url> in the API's markup, <img src> elsewhere.
      images: [...doc.querySelectorAll("img, custom-image")]
        .map((image) => image.getAttribute("src") || image.getAttribute("url"))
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
      relationshipRows: relationshipRowsInElement(doc),
      mentionRows: countMentionRowsInDoc(doc)
    };
  }

  // The API markup's sections (splitAtHeadings) with their units, for the
  // content diff (sectionKey: English title and occurrence).
  function htmlSections(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const split = splitAtHeadings(doc.body);
    const sections = [];
    for (const section of split) {
      if (!section.title) continue;
      const units = htmlUnits(sectionFragment(doc.body, split, section.index).innerHTML);
      sections.push({
        title: section.title,
        titleEn: englishSectionName(section.title),
        occurrence: section.occurrence,
        ...units,
        items: [],
        textLen: units.text.length
      });
    }
    return sections;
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

  // Visible text of a structured list item: every string, nested ones too,
  // except ids, icons, pictures and links.  Some lists store entries as
  // "$[{…}]$" strings (loot: drop_material).
  const LIST_HIDDEN_FIELDS = /^(id|ep_?id|icon|icon_url|img|image|url|talent_img|artifactPos|amount|audios?|menu_?id)$/i;

  function listItemText(item) {
    const parts = [];
    const visit = (value, field) => {
      if (value == null || (field && LIST_HIDDEN_FIELDS.test(field))) return;
      if (typeof value === "string") {
        const embedded = value.match(/^\$(\[.*\])\$$/s);
        if (embedded) {
          try {
            visit(JSON.parse(embedded[1]), "");
            return;
          } catch {}
        }
        if (/^(https?:)?\/\//i.test(value.trim())) return;
        const text = plainText(value);
        if (text) parts.push(text);
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((entry) => visit(entry, ""));
        return;
      }
      if (typeof value === "object") {
        for (const [key, entry] of Object.entries(value)) visit(entry, key);
      }
    };
    visit(item, "");
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  // What identifies a structured list item when two revisions are compared:
  // every field except ids and pictures, keys in a fixed order.  The editor
  // writes a fresh random id ("drop_material95052") on every save, and
  // icons are re-uploaded; neither is a content change (Domain Trophies
  // showed "15→15 (+15)" for an unchanged list).
  const LIST_VOLATILE_FIELDS = /^(id|icon|icon_url|img|image|url|talent_img)$/i;

  // Structured data as content, whatever form it is stored in: the API
  // keeps an item as a "$[{…}]$" string, the editor parses it into an object
  // (or a one-item array), numbers may be strings, ids and pictures change
  // on every save.  Keys sorted; empty values dropped; lists flattened.
  function canonicalData(value) {
    if (typeof value === "string") {
      const embedded = value.match(/^\$(\[.*\])\$$/s);
      if (embedded) {
        try {
          return canonicalData(JSON.parse(embedded[1]));
        } catch {}
      }
      return value;
    }
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    if (Array.isArray(value)) {
      return value.flatMap((entry) => {
        const item = canonicalData(entry);
        return Array.isArray(item) ? item : [item];
      });
    }
    if (value && typeof value === "object") {
      const out = {};
      for (const key of Object.keys(value).sort()) {
        if (LIST_VOLATILE_FIELDS.test(key)) continue;
        const item = canonicalData(value[key]);
        if (item == null || item === "") continue;
        out[key] = item;
      }
      return out;
    }
    return value;
  }

  function listItemIdentity(item) {
    let value = canonicalData(item);
    if (Array.isArray(value) && value.length === 1) value = value[0];
    return typeof value === "string" ? value : JSON.stringify(value);
  }

  // The length of a component's data, independent of how it was serialised.
  function payloadLength(component, payload) {
    if (payload == null) return String(component.data || "").length;
    if (typeof payload === "string") return payload.length;
    const keys = Object.keys(payload);
    if (keys.length === 1 && typeof payload.data === "string") return payload.data.length;
    return JSON.stringify(canonicalData(payload)).length;
  }

  function extractContent(module) {
    const content = emptyContent();
    if (!module) return content;
    // API markup is serialised differently from the editor DOM (entities,
    // attribute order), so its raw length is comparable only with API
    // markup.  See hasAnyDelta.  It is measured on the parsed payload: the
    // published page and the editor's draft serialise the same data
    // differently (escapes, key order).
    content.source = "api";
    const textParts = [];
    for (const component of module.components || []) {
      const payload = parseComponentData(component);
      const dataLength = payloadLength(component, payload);
      content.rawLength += dataLength;
      if (!payload) continue;

      if (component.component_id === "gallery_character") {
        // The main picture is a gallery image too (the article view counts
        // `pic` + the list: 11163 has 1 + 7 = 8).
        if (payload.pic) content.images.push(payload.pic);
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
          // An article card (Персонаж, Связанный предмет) is a "$[{…}]$"
          // string in the API and an object in the editor: compared as
          // content, read as its name (Travelers' Tales showed Attributes
          // changed as soon as the editor opened).
          const values = canonicalData(item.value || []);
          content.items.push({
            key: item.key || "",
            value: JSON.stringify(values)
          });
          const valueText = (Array.isArray(values) ? values : [values])
            .map((value) =>
              typeof value === "string"
                ? value.replace(/<[^>]*>/g, " ")
                : String((value && (value.name || value.title)) || "")
            )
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

      // An artifact set: one object per piece (flower_of_life, …), not a list.
      if (component.component_id === "artifact_list" && !Array.isArray(payload.list)) {
        for (const [key, piece] of Object.entries(payload)) {
          if (!piece || typeof piece !== "object") continue;
          content.items.push({ key, value: JSON.stringify(piece) });
          const text = listItemText(piece);
          if (!text) continue;
          textParts.push(text);
          content.blocks.push(text);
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
        content.recommendations = recommendationKeysFromHtml(payload.data) || content.recommendations;
        content.tables += units.tables;
        content.linkedTables += units.linkedTables || 0;
        content.linkedRows += units.linkedRows || 0;
        content.rows += units.rows;
        content.dataRows += units.dataRows || 0;
        content.relationshipRows += units.relationshipRows || 0;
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
        // Structured lists (ascension, talents, constellations, stories,
        // voice-over, loot…) keep their visible text in nested fields.
        // Without it a filled list looked empty to the audit and paid nothing.
        // Measured without ids and pictures too: the raw length catches
        // formatting changes, but here it changed with every fresh id.
        content.rawLength -= dataLength;
        for (const item of payload.list) {
          const value = listItemIdentity(item);
          content.rawLength += value.length;
          content.items.push({
            key: (item && typeof item === "object" && item.key) || "",
            value
          });
          const text = listItemText(item);
          if (!text) continue;
          textParts.push(text);
          content.blocks.push(text);
        }
      }
    }
    content.imageCount = content.images.length;
    content.videoCount = content.videos.length;
    content.text = textParts.join(" ").replace(/\s+/g, " ").trim();
    content.textLen = content.text.length;
    return content;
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

  function auditModuleName(module, config) {
    return (
      (module && module.name) ||
      (config && config.module_name) ||
      (module && module.id === "0"
        ? "Abstract"
        : t("audit.module", "Модуль"))
    );
  }

  function scoringModuleFromApi(apiModule, { key, id, title, titleEn, content }) {
    const moduleContent = content || (apiModule ? extractContent(apiModule) : emptyContent());
    const subsections = [];
    for (const component of (apiModule && apiModule.components) || []) {
      const payload = parseComponentData(component);
      if (!payload || typeof payload.data !== "string" || !payload.data) continue;
      const doc = new DOMParser().parseFromString(payload.data, "text/html");
      subsections.push(...buildSubsections(doc.body, key));
    }
    const element = apiModuleElement(apiModule);
    const headings = moduleContent.headings || [];
    return {
      key,
      id,
      title,
      titleEn,
      components: (apiModule && apiModule.components) || [],
      element,
      content: moduleContent,
      subsections,
      headings,
      headingCount: headings.length,
      relationshipRows: moduleContent.relationshipRows || 0,
      tables: moduleContent.tables || 0,
      linkedTables: moduleContent.linkedTables || 0,
      linkedRows: moduleContent.linkedRows || 0,
      dataRows: moduleContent.dataRows || 0,
      rows: moduleContent.rows || 0,
      textLength: (moduleContent.text || "").length,
      images: (moduleContent.images || []).length,
      // Animations are paid per GIF (Wildlife, Enemies).
      gifs: (moduleContent.images || []).filter((url) => /\.gif(?:[?#]|$)/i.test(String((url && (url.url || url.src)) || url || ""))).length,
      galleryItems: (moduleContent.items || []).length,
      mediaRich: moduleContent.mediaRich || 0,
      mediaLink: moduleContent.mediaLink || 0,
      videos: moduleContent.videoCount || (moduleContent.videos || []).length,
      mentionRows: moduleContent.mentionRows || 0,
      additionalEntries: moduleContent.additionalEntries || 0,
      recommendations: moduleContent.recommendations || null,
      skills: apiModule && (apiModule.components || []).some((item) => item.component_id === "talent")
        ? (moduleContent.items || []).length
        : 0,
      sections: headings.length,
      signature: "",
      abstract: String(id) === "0"
    };
  }

  // An API page (the published page, or a revision in the audit) as the
  // modules the scorer and the panel read: the description as the Abstract
  // (id 0), then every module, named in English as everywhere else.
  // The Abstract's filters and icon, which live outside its text: a change
  // there is an Abstract change too (owner, 2026-12-05).
  function pageSignature(page) {
    const filters = [];
    for (const [key, group] of Object.entries((page && page.filter_values) || {})) {
      const types = (group && group.value_types) || [];
      const values = types.length
        ? types.map((type) => String((type && (type.id || type.value)) || ""))
        : ((group && group.values) || []).map(String);
      for (const value of values) if (value) filters.push(`${key}=${value}`);
    }
    return JSON.stringify([filters.sort(), String((page && page.icon_url) || "")]);
  }

  function apiPageModules(page, english) {
    const modules = [];
    const desc = descContent(page.desc);
    if (desc.text) {
      modules.push({
        ...scoringModuleFromApi(null, { key: "0", id: "0", title: "Abstract", titleEn: "Icons & Description", content: desc }),
        abstract: true,
        signature: pageSignature(page)
      });
    }
    for (const apiModule of page.modules || []) {
      const id = String(apiModule.id);
      const title = String(apiModule.name || "").trim() || `${t("audit.module", "Модуль")} ${id}`;
      const englishName = english ? englishReferenceForModule({ id, title }, english).name : "";
      const component = ((apiModule.components || [])[0] || {}).component_id || "";
      const module = scoringModuleFromApi(apiModule, {
        key: id,
        id,
        title,
        titleEn: moduleEnglishTitle(title, component, englishName)
      });
      // Free-form markup, which the lore and relationship counters read.
      const html = (apiModule.components || [])
        .filter((item) => item.component_id === "customize")
        .map((item) => (parseComponentData(item) || {}).data)
        .filter((data) => typeof data === "string")
        .join("");
      if (html) module.customHtml = html;
      modules.push(module);
    }
    return modules;
  }

  // The editor's base for `module`: the old revision, section by section.
  function scoringBaseFromApi(oldModule, module) {
    const byKey = new Map((oldModule.subsections || []).map((item) => [item.key, item]));
    return {
      content: oldModule.content,
      subsections: Object.fromEntries(
        (module.subsections || []).map((subsection) => {
          const old = byKey.get(subsection.key);
          return [
            subsection.key,
            {
              content: (old && old.content) || emptyContent(),
              mediaRich: (old && old.mediaRich) || 0,
              mediaLink: (old && old.mediaLink) || 0
            }
          ];
        })
      ),
      signature: oldModule.signature || "",
      element: oldModule.element || null,
      mediaRich: oldModule.mediaRich || 0,
      mediaLink: oldModule.mediaLink || 0
    };
  }

  // The result carries `sectionFlags`: headings this revision has that the
  // rules did not recognise (see flagUnrecognizedSection).
  function computeAuditRows() {
    return collectSectionFlags(computeAuditRowsScored);
  }

  // The audit card's breakdown: the rows the scorer paid, named after their
  // section (or rule), with that section's change.
  function auditBreakdown(editRows, delta, module) {
    if (!editRows || !editRows.length) return [];
    const sections = new Map((delta.sections || []).map((section) => [normalise(section.title || ""), section]));
    const byKey = new Map(((module && module.subsections) || []).map((item) => [item.key, item]));
    // A row's section: its own, or the one its key or gain group names.
    const sectionOf = (row) => {
      if (row.subsection) return row.subsection;
      const key =
        rowSectionKey(row) ||
        String(row.group || "")
          .split("|")
          .find((part) => part.includes("::")) ||
        "";
      if (byKey.has(key)) return byKey.get(key);
      // Last: a changed section whose English name is the rule's (a
      // Teyvat's Resources "Обучение" section paid as Tutorials).
      const singular = (value) => normalise(value || "").replace(/s$/, "");
      const ruleName = singular((row.rule && row.rule.sections && row.rule.sections[0]) || "");
      return (
        (delta.sections || []).find(
          (section) => ruleName && singular(section.titleEn || englishSectionName(section.title || "")) === ruleName
        ) || null
      );
    };
    return editRows.map((row) => {
      const ruleName = (row.rule && row.rule.sections && row.rule.sections[0]) || "";
      const subsection = sectionOf(row);
      const sectionTitle = (subsection && subsection.title) || "";
      const title = sectionTitle && normalise(sectionTitle) !== normalise(ruleName) ? `${sectionTitle} · ${ruleName}` : sectionTitle || ruleName;
      const section = sectionTitle ? sections.get(normalise(sectionTitle)) : null;
      return {
        title,
        delta: section || null,
        score: row.reward.min,
        localization: row.localization.min
      };
    });
  }

  // Warnings about a page revision: table columns changed, typographic
  // quotes in the new text.
  function revisionWarnings(oldPage, newPage, { tables = true } = {}) {
    const warnings = [];
    const oldModules = new Map((oldPage.modules || []).map((module) => [String(module.id), module]));
    for (const newModule of tables ? newPage.modules || [] : []) {
      const items = htmlTableColumnWarnings(newModule, oldModules.get(String(newModule.id)));
      if (!items.length) continue;
      const label = newModule.name ? `${newModule.name}: ` : "";
      warnings.push(label + tableColumnsWarningText(items));
    }
    const quoteWarning = typographicQuoteWarning(
      [newPage.desc || "", ...(newPage.modules || []).map((module) => extractContent(module).text || "")].join("\n")
    );
    if (quoteWarning) warnings.push(quoteWarning);
    return warnings;
  }

  function computeAuditRowsScored() {
    const data = state.auditData;
    if (!data) return null;
    const oldPage = data.oldPage || { modules: [], desc: "", version: "0" };
    const newPage = data.newPage || { modules: [], desc: "", version: "0" };
    const scoreConfig = data.scores || [];
    const entryId = data.entryId || (newPage && newPage.id) || (oldPage && oldPage.id) || "";
    const english =
      state.entryEnglish && state.entryEnglishKey === entryId
        ? state.entryEnglish
        : null;
    const rawMenu = newPage.menu_name || oldPage.menu_name || "";
    const menu =
      (english && english.menu && (translateMenu(english.menu) || english.menu)) ||
      translateMenu(rawMenu) ||
      rawMenu;
    const oldModules = new Map((oldPage.modules || []).map((module) => [String(module.id), module]));
    const newModules = new Map((newPage.modules || []).map((module) => [String(module.id), module]));
    const ids = new Set([
      ...newModules.keys(),
      ...oldModules.keys(),
      ...scoreConfig.map((item) => String(item.module_id))
    ]);

    const warnings = revisionWarnings(oldPage, newPage);
    const firstFill = !oldPage.modules || !oldPage.modules.length || String(oldPage.version) === "0";
    if (!newPage.modules || !newPage.modules.length) {
      warnings.push(t("audit.newMissing", "Новая версия страницы не загрузилась или не содержит модулей."));
    }
    if (firstFill) {
      warnings.push(
        t("audit.oldMissing", "Опубликованная версия пуста: весь контент считается первичным заполнением.")
      );
    }
    // The author's own Abstract score: the published entry may already hold
    // an Abstract change, and then that score stands for it.
    const selfScores =
      (data.audit &&
        data.audit.audit_scores &&
        data.audit.audit_scores.self_score &&
        data.audit.audit_scores.self_score.module_scores) ||
      [];
    const selfAbstract = selfScores.find((item) => String(item.module_id) === "0");
    const selfAbstractScore = selfAbstract ? Number(selfAbstract.score && selfAbstract.score.score) || 0 : 0;

    // The revision is scored as the editor scores an edit: the pending
    // revision over the published one (owner: the audit scores exactly like
    // the editor; HoYoWiki limits do not apply).
    const cards = new Map();
    const entries = [];
    for (const id of ids) {
      const oldModule = oldModules.get(id) || null;
      const newModule = newModules.get(id) || null;
      const config = scoreConfig.find((item) => String(item.module_id) === id) || null;
      const kind = moduleKind(newModule || oldModule || { components: [] });
      const oldContent = firstFill ? emptyContent() : id === "0" ? descContent(oldPage.desc) : extractContent(oldModule);
      const newContent = id === "0" ? descContent(newPage.desc) : extractContent(newModule);
      oldContent.textLen = oldContent.text.length;
      newContent.textLen = newContent.text.length;
      const delta = diffContent(oldContent, newContent, id === "0" ? "list" : kind);
      const shown = newModule || oldModule;
      const name = auditModuleName(shown, config);
      const englishName = english
        ? englishReferenceForModule({ id: String((shown && shown.id) || ""), title: name }, english).name
        : "";
      const component = (((shown && shown.components) || [])[0] || {}).component_id || "";
      const names = { key: `audit-${id}`, id, title: name, titleEn: moduleEnglishTitle(name, component, englishName) };
      const module = scoringModuleFromApi(newModule, { ...names, content: id === "0" ? newContent : null });
      const old = scoringModuleFromApi(firstFill ? null : oldModule, {
        ...names,
        content: id === "0" || firstFill ? oldContent : null
      });
      // A filter or icon change of an existing Abstract; a first fill pays
      // the Abstract for its description, as the article view does.
      if (id === "0" && !firstFill) {
        module.signature = pageSignature(newPage);
        old.signature = pageSignature(oldPage);
      }
      const changed = hasAnyDelta(delta) || (id === "0" && !firstFill && module.signature !== old.signature);
      entries.push({
        module,
        base: scoringBaseFromApi(old, module),
        unpaid: !changed && !firstFill,
        hold:
          id === "0" && !changed && selfAbstractScore > 0
            ? setItemRows({ delta }, [
                decidedRow(module, "base.abstract", "abstract-change", "Icons & Description", 1)
              ])
            : null
      });
      cards.set(module.key, {
        id,
        name,
        nameEn: names.titleEn,
        components: ((shown || {}).components || []).map((item) => item.component_id),
        config,
        delta
      });
    }
    const result = scoreArticle({
      env: pageScoringEnv(),
      menu,
      // All modules of the new revision, for rule matching (a heading that
      // is a module of its own elsewhere on the page is not matched).
      modules: (newPage.modules || []).map((item) => {
        const name = String(item.name || "").trim();
        return { key: `audit-${item.id}`, title: name, titleEn: englishSectionName(name) };
      }),
      entries,
      checklist: checklistScope(checklistFor(data.entryId)),
      specialLore: isSpecialLoreAuthor(),
      firstFill,
      domainType: menu === "Domain" ? domainTypeForPage(newPage, oldPage) : ""
    });

    const special = isSpecialLoreAuthor();
    const rows = result.modules.map((item) => {
      if (item.module.virtual) {
        // Game Mechanics: the check list's whole-article amount.
        const id = "checklist-game-mechanics";
        return {
          id,
          name: item.module.title,
          nameEn: item.module.titleEn,
          components: [],
          config: null,
          delta: diffContent(emptyContent(), emptyContent(), "custom"),
          sectionRows: [],
          type: "AddNewContent",
          suggested: item.min,
          localization: item.locMin,
          specialLoreWords: 0,
          checklist: true,
          score: state.auditScores[id] != null ? Number(state.auditScores[id]) || 0 : item.min
        };
      }
      const card = cards.get(item.module.key);
      const id = card.id;
      const scored = !item.entry.unpaid;
      let type = state.auditTypes[id] || chooseAuditType(card.delta, { firstFill });
      // A module the scorer did not look at (unchanged): the moderator's
      // chosen type suggests HoYoWiki's amount for it.
      const suggested = scored ? item.min : suggestAuditScore(type, card.delta, card.config);
      // Any Abstract change (a new tag too) is an addition.
      if (id === "0" && state.auditTypes[id] == null && (hasAnyDelta(card.delta) || selfAbstractScore > 0)) {
        type = "AddNewContent";
      }
      if (scored && suggested > 0 && type === "Non") type = "AddNewContent";
      const score = state.auditScores[id] != null ? Number(state.auditScores[id]) : suggested;
      return {
        ...card,
        sectionRows: scored ? auditBreakdown(item.rows, card.delta || {}, item.module) : [],
        editRows: scored ? item.rows : null,
        scoringModule: scored ? item.module : null,
        type,
        suggested,
        localization: suggested > 0 ? Math.min(scored ? item.locMin : 0, suggested) : 0,
        specialLoreWords: special ? item.loreWords || 0 : 0,
        score: Math.max(0, Number(score) || 0)
      };
    });
    rows.sort((a, b) => {
      const aNum = Number(a.id);
      const bNum = Number(b.id);
      if (Number.isFinite(aNum) && Number.isFinite(bNum)) return aNum - bNum;
      return String(a.id).localeCompare(String(b.id));
    });

    return {
      rows,
      // Rounded up to a full ten, as in the article view and the editor.
      total: roundReward(rows.reduce((sum, row) => sum + row.score, 0)),
      warnings: [...warnings, ...result.warnings.filter((warning) => !warnings.includes(warning))],
      oldPage,
      newPage,
      entryName: newPage.name || oldPage.name || "",
      entryId: data.entryId
    };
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
    const status = AUDIT_TYPES[row.type] || row.type;
    const samples = auditSampleList(row.delta);
    return `
      <article class="hwgc-rw-mod audit" data-rw-audit="${escapeAttr(row.id)}">
        <div class="hwgc-rw-mod-head">
          <span class="hwgc-rw-audit-type">${escapeHtml(status)}</span>
          <span class="hwgc-rw-mod-title">${escapeHtml(
            row.name || t("audit.module", "Модуль")
          )}</span>
          ${
            state.auditTranslations &&
            (state.auditTranslations.ids.has(String(row.id)) ||
              state.auditTranslations.titles.has(normalise(row.name || "")))
              ? `<span class="hwgc-rw-cap">${escapeHtml(
                  t("toggle.translationShort", "loc")
                )}</span>`
              : ""
          }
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
                    `<div class="hwgc-rw-audit-section" data-rw-score="${escapeAttr(String(Number(section.score) || 0))}" data-rw-loc-score="${escapeAttr(String(Number(section.localization) || 0))}"><span>${escapeHtml(section.title)}</span><span class="hwgc-rw-rate">${section.delta ? escapeHtml(auditDeltaText(section.delta)) : ""}</span>${section.localization ? `<span class="hwgc-rw-loc">${fmt(section.localization)} loc</span>` : ""}<b>${fmt(section.score)}</b></div>`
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
          <span class="hwgc-rw-points" data-rw-score="${escapeAttr(String(Number(row.score) || 0))}" data-rw-loc-score="${escapeAttr(String(Number(row.localization) || 0))}">${fmt(row.score)}</span>
          ${
            row.localization
              ? `<span class="hwgc-rw-loc">${fmt(row.localization)} loc</span>`
              : ""
          }
        </div>
      </article>`;
  }

  function auditLocalizationTotal(computed) {
    return roundReward(computed.rows.reduce((sum, row) => sum + (Number(row.localization) || 0), 0));
  }

  function renderAudit() {
    const host = state.host;
    if (!host) return;
    setArticleChrome(true);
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
      <div class="hwgc-rw-total" data-rw-min="${Number(computed.total) || 0}" data-rw-max="${Number(computed.total) || 0}">${fmt(computed.total)}<small>${
        computed.rows.some((row) => row.localization)
          ? escapeHtml(t("res.original", "оригинал"))
          : escapeHtml(t("audit.points", "баллов"))
      }</small></div>
      ${
        computed.rows.some((row) => row.localization)
          ? `<div class="hwgc-rw-total loc" data-rw-min="${auditLocalizationTotal(computed)}" data-rw-max="${auditLocalizationTotal(computed)}">${fmt(
              auditLocalizationTotal(computed)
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
    fillBanner(banner, warnings, computed);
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

  // Lore by words is paid to one writer, 237301566, who writes lore before
  // the check list has it.  On only when the writer is known (owner,
  // 2026-12-08): in the editor the signed-in account, in the audit the
  // submission's author.  The article view has no author: off, the lore
  // card's switch turns it on by hand.
  async function loadAuthorIds() {
    // Asked once per page: the editor refreshes on every confirmed module.
    if (isEditorPage() && !state.currentUid && !state.currentUidAsked) {
      state.currentUidAsked = true;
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
    // The submission's author: get_audit_content's author_uid (auditor_uid
    // is the moderator).  Never an id inside the pages: an uploaded icon
    // names its uploader (237301566 uploaded a quarter of the icons).
    const record = state.audit && state.auditData && state.auditData.audit;
    const submitter = record && record.author_uid != null ? String(record.author_uid) : "";
    state.specialLoreAuto = isEditorPage()
      ? state.currentUid === SPECIAL_LORE_AUTHOR
      : submitter === SPECIAL_LORE_AUTHOR;
  }

  function isSpecialLoreAuthor() {
    if (state.specialLore != null) return state.specialLore;
    return state.specialLoreAuto === true;
  }

  // Modules that are only known from the wiki database (or a leftover
  // placeholder) must not be displayed as if they exist in the article.
  // A module is present when it has real content or a paid row.
  function moduleIsPresent(module, rows, min) {
    if (!module) return false;
    if (rows && rows.length) return true;
    if (Number(min) > 0) return true;
    return moduleHasContent(module);
  }

  function isAttributesTitle(...titles) {
    return titles.some((title) =>
      /^(attributes|характеристики|атрибуты)$/i.test(String(title || "").trim())
    );
  }

  // Domain type from the page JSON (the Type filter id is the same in every
  // language); the Attributes text is only a fallback for an article that
  // has no published page yet.  Unknown type: "" (Trials show a range).
  function domainTypeForAnalysis(analysis) {
    for (const page of [
      state.entryData && state.entryData.page,
      state.entryEnglish && state.entryEnglish.page
    ]) {
      const type = DOMAIN.typeFromPage(page);
      if (type) return type;
    }
    const text = ((analysis && analysis.modules) || [])
      .filter((module) => isAttributesTitle(module.titleEn, module.title))
      .map((module) => (module.content && module.content.text) || "")
      .join("\n");
    return DOMAIN.typeFromText(text);
  }

  function domainTypeForPage(...pages) {
    for (const page of pages) {
      const type = DOMAIN.typeFromPage(page);
      if (type) return type;
    }
    for (const page of pages) {
      const text = ((page && page.modules) || [])
        .filter((module) => isAttributesTitle(module.name))
        .map((module) => extractContent(module).text || "")
        .join("\n");
      const type = DOMAIN.typeFromText(text);
      if (type) return type;
    }
    return "";
  }

  // The pages whose filters describe the article, newest first: the
  // revision under audit, the editor's draft, the published page, the
  // English one.
  function filterPages() {
    const store = isEditorPage() ? editorStoreFor(entryIdFromUrl()) : null;
    return [
      state.auditData && state.auditData.newPage,
      store && store.page,
      state.entryData && state.entryData.page,
      state.entryEnglish && state.entryEnglish.page
    ].filter(Boolean);
  }

  function currentRewardFilterIds() {
    const pages = filterPages();
    const ids = new Set();
    for (const page of pages) {
      const filters = page && page.filter_values;
      if (!filters) continue;
      for (const group of Object.values(filters)) {
        for (const type of (group && group.value_types) || []) {
          if (type && type.id != null) ids.add(String(type.id));
        }
      }
    }
    return ids;
  }

  // Picker options for an unrecognised heading: the kinds resourcesRows pays.
  const RESOURCE_SECTION_OPTIONS = [
    ["source", "Obtaining"],
    ["methods", "Ways to Obtain"],
    ["other", "Other Ways"],
    ["merchant", "Purchases"],
    ["exchange", "Exchange / Shop"],
    ["usage", "Usage"],
    ["location", "Location"],
    ["related", "Related Items"],
    ["weaponAsc", "Weapon Ascension"],
    ["charAsc", "Character Ascension"],
    ["talentAsc", "Talent Ascension"],
    ["forging", "Crafting / Forging"],
    ["cooking", "Cooking"],
    ["alchemy", "Alchemy"],
    ["transmute", "Transmutation"],
    ["conversion", "Conversion"],
    ["decor", "Furnishing Crafting"],
    ["stardust", "Stardust Exchange"],
    ["starglitter", "Starglitter Exchange"],
    ["genesis", "Genesis Crystal Exchange"],
    ["available", "Available Items"],
    ["tutorial", "Tutorials"],
    ["exploration", "Exploration Potential"],
    ["explorationAbility", "Exploration Ability"],
    ["event", "Event"],
    ["rewards", "Rewards"]
  ];

  // ------------------------------------------------------------------ //
  // Modules scored from their markup: one rule function per kind gives the
  // rows of a module state.  The article view pays the rows of the page; the
  // editor and the audit score the old and the new state with the same
  // function and pay what each row group gained (markupEditRows).  Adding a
  // category here is how its article view, editor and audit stay in step.
  // ------------------------------------------------------------------ //

  // Teyvat Dictionary → Definitions → Locations (filter "Название места"):
  // a module of location tables is the Overview even under another title,
  // and a place Overview is paid as one unit (no Related Items on top).
  // Every Overview pays 20 / 10 per functional row (the 100–200 size tiers
  // are cancelled).  Read from the page by placeNameFilterState(), once per
  // scoring run (pageScoringEnv).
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
    const pages = filterPages();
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

  // The result carries `sectionFlags`: headings this revision has that the
  // rules did not recognise (see flagUnrecognizedSection).
  function computeAnalysis() {
    return collectSectionFlags(computeAnalysisScored);
  }

  function computeAnalysisScored() {
    const analysis = state.analysis;
    if (!analysis) return null;
    const mode = MODES[state.mode] || MODES.first;
    const checklist = checklistScope(checklistFor(analysis.entryId));
    const warnings = [];
    const tableWarnings = currentTableColumnWarnings();
    if (tableWarnings.length) warnings.push(tableColumnsWarningText(tableWarnings));
    // The Abstract is one of the modules.
    const quoteWarning = typographicQuoteWarning(
      (analysis.modules || [])
        .map((module) => (module.content && module.content.text ? module.content.text : ""))
        .join("\n")
    );
    if (quoteWarning) warnings.push(quoteWarning);

    // The article as it is, measured against nothing: a first fill.
    const entries = analysis.modules.map((module) => {
      const included = state.include[module.key] !== false;
      const paid = included && !editorStaffModule(module) && moduleHasContent(module);
      return {
        module,
        base: emptyScoringBase(),
        unpaid: !paid,
        // The error-correction mode pays every module a flat 10.
        hold: paid && !mode.useRules ? setItemRows({ delta: null }, [decidedRow(module, "base.errorMode", "mode-fixed", mode.label, 1)]) : null
      };
    });
    const result = scoreArticle({
      env: pageScoringEnv(),
      menu: analysis.menu,
      modules: analysis.modules,
      entries,
      checklist,
      specialLore: isSpecialLoreAuthor(),
      firstFill: true,
      domainType: analysis.menu === "Domain" ? domainTypeForAnalysis(analysis) : ""
    });
    const modules = result.modules.filter((item) =>
      result.wholeArticle ? item.checklist : moduleIsPresent(item.module, item.rows, item.min)
    );
    for (const item of modules) item.included = state.include[item.module.key] !== false;
    return {
      ...result,
      analysis,
      mode,
      checklist,
      modules,
      warnings: [...warnings, ...result.warnings]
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
      .hwgc-rw-bar[hidden] { display:none; }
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
      .hwgc-rw-banner .hwgc-rw-section-flags { margin:2px -2px; padding:4px 6px; border-radius:6px; color:#ffe7b0; background:rgba(232,170,50,.18); border:1px solid rgba(240,180,60,.5); }
      .hwgc-rw-section-flag { display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; margin-top:4px; }
      .hwgc-rw-section-flag span { flex:1 1 140px; color:#fff3d6; }
      .hwgc-rw-section-flag small { color:#d8c49a; }
      .hwgc-rw-section-flag select { max-width:190px; }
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
      .hwgc-rw-cap { padding:4px 8px; font-size:9px; color:#f0b95b; background:rgba(240,185,91,.08); }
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
      .hwgc-rw-hint { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding:0 8px 8px; font-size:9px; color:#8e9bb2; }
      .hwgc-rw-hint select { max-width:190px; }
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
        <div class="hwgc-rw-bar" data-rw="modes" hidden></div>
        <div class="hwgc-rw-bar" data-rw="controls" hidden>
          <select class="hwgc-rw-select" data-rw="history" title="${escapeHtml(t("history.label", "История оценок"))}" hidden></select>
          <select class="hwgc-rw-select" data-rw="menu" title="${escapeHtml(t("reward.menu", "Категория статьи"))}"></select>
          <label class="hwgc-rw-toggle"><input type="checkbox" data-rw="loc"> ${escapeHtml(t("res.localization", "Локализация"))}</label>
          <button class="hwgc-rw-btn secondary" data-rw-action="refresh" title="${escapeHtml(t("btn.refresh", "Обновить"))}">↻</button>
          <button class="hwgc-rw-btn secondary" data-rw-action="reset" title="${escapeHtml(t("btn.reset", "Сброс"))}">⟲</button>
          <button class="hwgc-rw-btn secondary" data-rw-action="diagnostics" hidden title="${escapeHtml(t("btn.diagnostics", "Скопировать диагностику"))}">ⓘ</button>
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

  function numericDataAttributes(rule, quantity, points, loc) {
    const number = (value) => String(Number(value) || 0);
    const attrs = {
      "data-rw-rule-id": rule && rule.id != null ? String(rule.id) : "",
      "data-rw-qty": number(quantity),
      "data-rw-min": number(points && points.min),
      "data-rw-max": number(points && points.max),
      "data-rw-loc-min": number(loc && loc.min),
      "data-rw-loc-max": number(loc && loc.max)
    };
    return Object.entries(attrs)
      .map(([name, value]) => `${name}="${escapeAttr(value)}"`)
      .join(" ");
  }

  function ruleRow(module, rule, computed) {
    const key = `${module.key}|${rule.id}`;
    const quantity = computed.quantity;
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
    const why = [
      rewardModeLabel(state.rewardMode),
      computed && computed.delta ? t("why.changed", "изменение") : ""
    ]
      .filter(Boolean)
      .join(" · ");

    // Machine-readable values for tests and tooling; the visible text is
    // locale-formatted ("1 050", "3,5", "100–200") and must not be parsed.
    const dataValues = numericDataAttributes(rule, quantity, points, loc);

    return `
      <div class="hwgc-rw-rule" data-rw-row="${escapeAttr(key)}" ${dataValues} title="${escapeAttr(why)}">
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

  // A module's rows, with a subheading where a section of it starts.
  function ruleRowsHtml(module, rows) {
    let lastSubsection = null;
    return rows
      .map((row) => {
        let subhead = "";
        if (row.subsection && row.subsection.key !== lastSubsection) {
          lastSubsection = row.subsection.key;
          subhead = `<div class="hwgc-rw-subhead">${escapeHtml(row.subsection.title)}</div>`;
        }
        return subhead + ruleRow(module, row.rule, row);
      })
      .join("");
  }

  // The totals of the article view and the editor.  The original and the
  // localization are always shown; when modules are marked as a translation,
  // the mixed "Сумма" is shown as well, never instead of the localization.
  function totalsHtml(computed) {
    const total = (kind, min, max, label) =>
      `<div class="hwgc-rw-total ${kind}" data-rw-min="${Number(min) || 0}" data-rw-max="${Number(max) || 0}">${fmtRange(
        min,
        max
      )}<small>${escapeHtml(label)}</small></div>`;
    return [
      computed.anyTranslation ? total("sum", computed.mixedMin, computed.mixedMax, t("res.sum", "Сумма")) : "",
      total("orig", computed.totalMin, computed.totalMax, t("res.original", "оригинал")),
      total("loc", computed.localizationMin, computed.localizationMax, t("res.localization", "локализация"))
    ].join("");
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

    const ascendReuse = ascendReuseEnabled(module);
    let body = "";
    if (editorStaffModule(module)) {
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
      body = ruleRowsHtml(module, rows);
    } else {
      const hint = state.ruleHints[module.key] || "";
      const sections = hintSectionsFor(state.analysis && state.analysis.menu);
      const hintPicker = sections.length
        ? `<div class="hwgc-rw-hint">
            <select data-rw-hint="${escapeAttr(module.key)}" title="${escapeAttr(
              t("hint.note", "Только подсказка, баллы не меняются")
            )}">
              <option value="">${escapeHtml(
                t("hint.choose", "— категория для подсказки —")
              )}</option>
              ${sections
                .map(
                  (section) =>
                    `<option value="${escapeAttr(section)}"${
                      section === hint ? " selected" : ""
                    }>${escapeHtml(section)}</option>`
                )
                .join("")}
            </select>
            <span>${escapeHtml(
              t("hint.note", "Только подсказка, баллы не меняются")
            )}</span>
            ${
              hint
                ? `<b>${escapeHtml(t("hint.selected", "Подсказка"))}: ${escapeHtml(
                    hint
                  )}</b>`
                : ""
            }
          </div>`
        : "";
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t(
          "reward.noRule",
          "Нет правила 2.2 для этого модуля. При необходимости добавьте баллы вручную."
        )
      )}</div>${hintPicker}`;
    }

    const manual = "";
    // Not for free-form sections: the bundled HoYoWiki limits (a stale
    // snapshot) hold 50 for their first fill, which any real section passes
    // (owner, 2026-12-08: false warnings, 9355).
    const cap = isFreeFormModule(module) ? null : capFor(module, state.mode);
    const overflow = cap && moduleComputed.min > cap ? moduleComputed.min - cap : 0;
    const capNote = overflow
      ? `<div class="hwgc-rw-cap">${escapeHtml(
          t(
            "cap.overflow",
            "Лимит сайта: {cap}. Остаток {overflow} перенесите в свободный модуль."
          )
            .replace("{cap}", fmt(cap))
            .replace("{overflow}", fmt(overflow))
        )}</div>`
      : "";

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
            Boolean(
              moduleLoreKind(
                { module },
                state.analysis && state.analysis.menu
              )
            ) ||
            (state.analysis &&
              state.analysis.menu === "Nations" &&
              /^archon quests$/i.test(String(module.titleEn || "").trim()))
              ? `<label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="special-lore"${isSpecialLoreAuthor() ? " checked" : ""}> ${escapeHtml(t("toggle.lore", "Lore by words (ID 237301566)"))}</label>`
              : ""
          }
        </div>
        <div class="hwgc-rw-counts">${counts.join(" · ")}</div>
        ${capNote}
        ${body}
        ${manual}
      </article>`;
  }

  function editorDeltaSummary(delta, module) {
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
    const loreKind = module
      ? moduleLoreKind({ module }, state.analysis && state.analysis.menu)
      : "";
    if (loreKind) {
      // Lore is paid by words, so the character count is not useful here.
      const words = addedLoreWords(delta);
      if (words) parts.push(`+${words} ${t("delta.words", "слов")}`);
    } else if (delta.addedTextChars) {
      parts.push(`+${delta.addedTextChars} ${t("delta.chars", "симв.")}`);
    }
    return parts.join(" · ") || t("delta.none", "без добавлений");
  }

  function editorModuleCard(moduleComputed) {
    const module = moduleComputed.module;
    const translation = state.translation[module.key] === true;
    const rows = ruleRowsHtml(module, moduleComputed.rows);
    return `
      <article class="hwgc-rw-mod" data-rw-module="${escapeAttr(module.key)}">
        <div class="hwgc-rw-mod-head">
          <span class="hwgc-rw-mod-title">${escapeHtml(module.title)}</span>
        </div>
        <div class="hwgc-rw-flags">
          <label class="hwgc-rw-toggle hwgc-rw-translation" title="${escapeAttr(t("toggle.translationHint", "Использован перевод: награда модуля считается локализационной"))}"><input type="checkbox" data-rw-kind="translation" data-rw-key="${escapeAttr(module.key)}"${translation ? " checked" : ""}> ${escapeHtml(t("toggle.translationShort", "перевод"))}</label>
          ${
            moduleLoreKind({ module }, state.analysis && state.analysis.menu)
              ? `<label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="special-lore" data-rw-key="${escapeAttr(
                  module.key
                )}"${isSpecialLoreAuthor() ? " checked" : ""}> ${escapeHtml(
                  t("toggle.lore", "Lore by words (ID 237301566)")
                )}</label>`
              : ""
          }
        </div>
        <div class="hwgc-rw-counts">${escapeHtml(editorDeltaSummary(moduleComputed.delta, moduleComputed.module))}</div>
        ${rows}
      </article>`;
  }

  function renderEditorDelta() {
    const host = state.host;
    if (!host) return;
    setArticleChrome(true);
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
    const baselineText = computed.baselineAt
      ? new Date(computed.baselineAt).toLocaleString(uiLang)
      : t("editor.published", "опубликованная версия");
    sub.textContent = [
      computed.analysis.title || `entry ${computed.analysis.entryId}`,
      computed.analysis.menu || "",
      t("editor.current", "редактор · текущая правка"),
      `${t("editor.baseline", "база")} ${baselineText}`
    ]
      .filter(Boolean)
      .join(" · ");

    summary.innerHTML = `
      ${totalsHtml(computed)}
      <div class="hwgc-rw-break">
        <span>${escapeHtml(t("editor.modules", "Модулей с добавлениями"))}: <b>${computed.modules.length}</b></span>
        <span>${escapeHtml(t("editor.baseline", "База"))}: <b>${escapeHtml(
          baselineText
        )}</b></span>
      </div>`;

    // The site's "Самооценка редактора" dialog scores the current submission:
    // compare it with the reward for the current edit.
    const editReward = Number(computed.totalMin) || 0;
    state.lastEditReward = editReward;
    state.siteExpected = editReward;
    const warnings = [...computed.warnings];
    fillBanner(banner, warnings, computed);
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
    if (computed.analysis.edit) {
      warnings.push(
        t(
          "warn.edit",
          "Режим редактирования: количества берутся из редактора, проверьте спорные разделы вручную."
        )
      );
    }
    if (!computed.wholeArticle) {
      const expected = computeAnalysis();
      if (
        expected &&
        expected.totalMin > 0 &&
        computed.totalMin > expected.totalMin * 1.1 + 0.001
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
    // Diagnostics are a maintainer tool: keep them out of the regular UI.
    const diagnosticsButton = host.querySelector("[data-rw-action='diagnostics']");
    if (diagnosticsButton) diagnosticsButton.hidden = !isSpecialLoreAuthor();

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

    summary.innerHTML = totalsHtml(computed);

    const warnings = warningList(computed);
    state.siteExpected = Number(computed.totalMin) || 0;
    fillBanner(banner, warnings, computed);
    updateSiteWarning();

    // The API page did not arrive: ask again a few times (scheduleLateRetry
    // stops after five) before saying so.
    if (state.analysis && state.analysis.unavailable && !state.lateRetryTimer) scheduleLateRetry();
    const loadingModules =
      (!state.analysis || !(state.analysis.modules || []).length) &&
      state.lateRetryCount < 5;
    const emptyText = loadingModules
      ? t("reward.loading", "Загружаю правила 2.2, чек-лист и данные статьи…")
      : state.analysis && state.analysis.unavailable
        ? `${t("error.loadData", "Не удалось загрузить данные")}. ${t(
            "reward.noModules",
            "Модули статьи не найдены. Откройте статью HoYoWiki (entry/…) и нажмите «Обновить»."
          )}`
        : t(
          "reward.noModules",
          "Модули статьи не найдены. Откройте статью HoYoWiki (entry/…) и нажмите «Обновить»."
        );
    list.innerHTML = computed.modules.length
      ? computed.modules.map(moduleCard).join("")
      : `<div class="hwgc-rw-empty-row">${escapeHtml(emptyText)}</div>`;

    renderHistoryControl();

    const checklistMeta = state.data.checklistMeta || {};
    const updated = !Object.keys(state.data.checklist || {}).length
      ? null
      : checklistMeta.generated_at
        ? new Date(checklistMeta.generated_at).toLocaleDateString()
        : "";
    note.textContent = [
      t(
        "res.note",
        "Оригинал и локализация — взаимоисключающие варианты, их нельзя суммировать. Если отдельной ставки локализации нет, она равна оригинальной. Награда округляется до 10; потолки HoYoWiki не применяются."
      ),
      updated === null
        ? `${t("res.checklistMissing", "check list not loaded")}${checklistMeta.error ? ` (${checklistMeta.error})` : ""}`
        : updated
          ? `${t("res.checklist", "чек-лист")}: ${updated}`
          : ""
    ]
      .filter(Boolean)
      .join(" · ");
  }

  // The toolbar only makes sense for an open article.  Keep it hidden on the
  // home page and other non-article pages so the panel does not offer actions
  // that cannot work yet.
  function setArticleChrome(visible) {
    const host = state.host;
    if (!host) return;
    for (const selector of ["[data-rw='controls']", "[data-rw='modes']"]) {
      const element = host.querySelector(selector);
      if (element) element.hidden = !visible;
    }
  }

  function render() {
    if (!state.host) return;
    if (!entryIdFromUrl() && !auditIdFromUrl()) {
      setArticleChrome(false);
      const summary = state.host.querySelector("[data-rw='summary']");
      const list = state.host.querySelector("[data-rw='list']");
      if (summary) {
        summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(
          t("empty.noArticle", "Статья не открыта. Откройте статью HoYoWiki.")
        )}</div>`;
      }
      if (list) list.innerHTML = "";
      return;
    }
    setArticleChrome(true);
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
    state.rewardMode = detectRewardMode();
    const computed = computeAnalysis();
    renderSummary(computed);
    const sub = state.host.querySelector("[data-rw='sub']");
    if (sub && computed) {
      sub.textContent = [
        computed.analysis.title || `entry ${computed.analysis.entryId}`,
        computed.analysis.menu || "",
        editor ? t("status.editor", "Редактор · вся статья") : "",
        rewardModeLabel(state.rewardMode),
        `${t("rules.label", "правила")} ${state.data.version}`
      ]
        .filter(Boolean)
        .join(" · ");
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
      fillBanner(banner, computed.warnings, computed);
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
        computed.totalMin,
        computed.totalMax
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
      fillBanner(banner, warnings, computed);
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

  function translationStorageKey(entryId) {
    return `hwgcTranslation:${entryId}`;
  }

  // The translation checkbox is local to the panel.  Persist it per article so
  // a moderator opening the same article in the same browser profile can see
  // which modules the writer marked as localization, and include it in the
  // copied report that can be sent to a moderator on another machine.
  async function saveTranslationFlags() {
    const entryId = entryIdFromUrl();
    if (!entryId || !chrome.storage || !chrome.storage.local) return;
    const modules = (state.analysis && state.analysis.modules ? state.analysis.modules : [])
      .filter((module) => state.translation[module.key] === true)
      .map((module) => ({
        id: String(module.id || ""),
        title: module.title || module.titleEn || ""
      }));
    try {
      await chrome.storage.local.set({
        [translationStorageKey(entryId)]: {
          flags: { ...state.translation },
          modules
        }
      });
    } catch (_) {
      /* storage may be unavailable */
    }
  }

  async function loadTranslationFlags(entryId) {
    if (!entryId || !chrome.storage || !chrome.storage.local) return;
    try {
      const key = translationStorageKey(entryId);
      const stored = await chrome.storage.local.get(key);
      const value = stored && stored[key];
      if (!value) return;
      if (value.flags && typeof value.flags === "object") {
        state.translation = { ...value.flags };
      } else if (typeof value === "object") {
        // Older builds stored the flags object directly.
        state.translation = { ...value };
      }
    } catch (_) {
      /* storage may be unavailable */
    }
  }

  async function loadAuditTranslations(entryId) {
    state.auditTranslations = { ids: new Set(), titles: new Set() };
    if (!entryId || !chrome.storage || !chrome.storage.local) return;
    try {
      const key = translationStorageKey(entryId);
      const stored = await chrome.storage.local.get(key);
      const value = stored && stored[key];
      const modules = value && Array.isArray(value.modules) ? value.modules : [];
      for (const module of modules) {
        if (module && module.id) state.auditTranslations.ids.add(String(module.id));
        if (module && module.title) {
          state.auditTranslations.titles.add(normalise(module.title));
        }
      }
    } catch (_) {
      /* storage may be unavailable */
    }
  }

  function scoreSnapshot() {
    return {
      at: Date.now(),
      mode: state.mode,
      loc: state.loc,
      variant: { ...state.variant },
      tier: { ...state.tier },
      include: { ...state.include },
      ascendReuse: { ...state.ascendReuse },
      translation: { ...state.translation },
      specialLore: state.specialLore
    };
  }

  function scoreHistoryKey() {
    return `hwgcScoreHistory:${rewardPageKey()}`;
  }

  function saveScoreHistory() {
    try {
      sessionStorage.setItem(
        scoreHistoryKey(),
        JSON.stringify(state.scoreHistory.slice(-25))
      );
    } catch (_) {
      /* sessionStorage may be unavailable */
    }
  }

  function loadScoreHistory() {
    try {
      const raw = sessionStorage.getItem(scoreHistoryKey());
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.length) return;
      state.scoreHistory = parsed.slice(-25);
      state.historyIndex = state.scoreHistory.length - 1;
    } catch (_) {
      /* ignore a broken snapshot */
    }
  }

  function clearScoreHistory() {
    try {
      sessionStorage.removeItem(scoreHistoryKey());
    } catch (_) {
      /* ignore */
    }
  }

  function pushScoreHistory(label) {
    const now = Date.now();
    const last = state.scoreHistory[state.scoreHistory.length - 1];
    if (last && now - last.at < 1500) return;
    state.scoreHistory.push({ ...scoreSnapshot(), label: label || "" });
    if (state.scoreHistory.length > 25) state.scoreHistory.shift();
    state.historyIndex = state.scoreHistory.length - 1;
    saveScoreHistory();
    renderHistoryControl();
  }

  function applyScoreHistory(index) {
    const snapshot = state.scoreHistory[index];
    if (!snapshot) return;
    state.mode = snapshot.mode || state.mode;
    state.loc = snapshot.loc != null ? snapshot.loc : state.loc;
    state.variant = { ...snapshot.variant };
    state.tier = { ...snapshot.tier };
    state.include = { ...snapshot.include };
    state.ascendReuse = { ...snapshot.ascendReuse };
    state.translation = { ...snapshot.translation };
    state.specialLore = snapshot.specialLore;
    state.historyIndex = index;
  }

  function renderHistoryControl() {
    const select = state.host && state.host.querySelector("[data-rw='history']");
    if (!select) return;
    if (!state.scoreHistory.length) {
      select.hidden = true;
      return;
    }
    select.hidden = false;
    select.innerHTML =
      `<option value="-1">${escapeHtml(
        t("history.current", "Текущая оценка")
      )}</option>` +
      state.scoreHistory
        .map((snapshot, index) => {
          const time = new Date(snapshot.at).toLocaleTimeString();
          return `<option value="${index}">${escapeHtml(
            `${time} · ${snapshot.label || ""}`
          )}</option>`;
        })
        .join("");
    select.value = String(state.historyIndex);
  }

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
    pushScoreHistory(kind);

    if (kind === "include") {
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

  // Re-render whichever view the panel shows (audit, editor delta, article).
  function rerenderView() {
    if (!state.host || !state.active) return;
    if (state.audit) renderAudit();
    else if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
    else render();
  }

  function onChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;
    if (target.matches("[data-rw='history']")) {
      const index = Number(target.value);
      if (index >= 0) applyScoreHistory(index);
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (target.matches("[data-rw-section-choice]")) {
      saveSectionChoice(target.getAttribute("data-rw-section-choice"), target.value).then(rerenderView);
      return;
    }
    if (target.matches("[data-rw-hint]")) {
      state.ruleHints[target.getAttribute("data-rw-hint")] = target.value;
      render();
      return;
    }
    const kind = target.getAttribute("data-rw-kind");
    const key = target.getAttribute("data-rw-key") || "";
    if (kind) pushScoreHistory(kind);
    if (kind === "ascend-reuse") {
      state.ascendReuse[key] = target.checked;
      render();
      return;
    }
    if (kind === "translation") {
      state.translation[key] = target.checked;
      saveTranslationFlags();
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (kind === "special-lore") {
      state.specialLore = target.checked;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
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
      pushScoreHistory(t("history.mode", "смена режима"));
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
        await ensureEditorBaseline();
        renderEditorDelta();
      } else if (name === "baseline") {
        snapshotEditorBaseline();
        state.analysis = analysePage();
        state.editorView = "delta";
        renderEditorDelta();
      } else if (name === "diagnostics") {
        const computed = computeAnalysis();
        const stored = await chrome.storage.local.get({
          glossarySuggestions: []
        });
        const payload = {
          app: "hoyowiki-grammar-checker",
          version:
            (chrome.runtime.getManifest && chrome.runtime.getManifest().version) ||
            "",
          at: new Date().toISOString(),
          url: location.href,
          entryId: entryIdFromUrl(),
          menu: (state.analysis && state.analysis.menu) || "",
          mode: state.rewardMode,
          rules: (state.data && state.data.version) || "",
          structure: state.entryEnglish ? "english-api" : "local",
          modules: (state.analysis && state.analysis.modules
            ? state.analysis.modules.length
            : 0),
          warnings: (computed && computed.warnings) || [],
          hints: state.ruleHints,
          glossarySuggestions: stored.glossarySuggestions || []
        };
        try {
          await navigator.clipboard.writeText(JSON.stringify(payload, null, 1));
          const original = action.textContent;
          action.textContent = "✓";
          setTimeout(() => {
            action.textContent = original;
          }, 1200);
        } catch (_) {
          /* clipboard may be blocked */
        }
      } else if (name === "reset") {
        if (state.audit) {
          state.auditTypes = Object.create(null);
          state.auditScores = Object.create(null);
          renderAudit();
        } else if (isEditorPage() && state.editorView === "delta") {
          state.variant = Object.create(null);
          state.tier = Object.create(null);
          state.scoreHistory = [];
          state.historyIndex = -1;
          clearScoreHistory();
          state.analysis = analysePage();
          renderEditorDelta();
        } else {
          resetQuantities();
          state.scoreHistory = [];
          state.historyIndex = -1;
          clearScoreHistory();
          state.analysis = analysePage();
          render();
        }
      }
      return;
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
        await ensureEditorBaseline();
        renderEditorDelta();
      } else {
        render();
      }
      state.rewardRevision += 1;
      if (!isEditorPage() && entryIdFromUrl()) {
        const rendered = state.host.querySelectorAll(".hwgc-rw-mod").length;
        if (rendered) state.lateRetryCount = 0;
        else scheduleLateRetry();
      }
      chrome.runtime
        .sendMessage({ type: "HWGC_REWARD_UPDATED" })
        .catch(() => {});
    }), 700);
  }

  // A very large article can be analysed before its last modules finish
  // painting, producing an empty list even though the page is fine.  Retry a
  // few times instead of leaving a stale "no modules" panel.
  function scheduleLateRetry() {
    if (state.lateRetryTimer) return;
    state.lateRetryCount = (state.lateRetryCount || 0) + 1;
    if (state.lateRetryCount > 5) return;
    // The API page may have failed once: ask again (a failure is not cached).
    state.lateRetryTimer = setTimeout(guard("late-retry", async () => {
      state.lateRetryTimer = null;
      if (!state.active || !state.mounted || state.audit) return;
      if (siteDialogIsOpen()) return;
      await loadEntryData(entryIdFromUrl());
      if (!state.active || state.audit) return;
      state.analysis = analysePage();
      render();
      state.rewardRevision += 1;
      if (!state.host.querySelectorAll(".hwgc-rw-mod").length) {
        scheduleLateRetry();
      }
    }), 1500);
  }

  function refreshEditor() {
    try {
      if (!isEditorPage() || !state.active || !state.mounted) return;
      state.analysis = analysePage();
      if (state.editorView === "delta") {
        loadEntryData(entryIdFromUrl())
          .then(() => loadAuthorIds())
          .then(() => ensureEditorBaseline())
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

  function resetQuantities() {
    state.variant = Object.create(null);
    state.tier = Object.create(null);
    state.include = Object.create(null);
    state.ascendReuse = Object.create(null);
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

  // The editor's draft as an API page (editor-store.js, which runs in the
  // page's own world and reads the editor's store): { page, initPage, open,
  // staffModules, draftLoaded }.
  function installEditorStoreListener() {
    if (state.editorStoreListener) return;
    state.editorStoreListener = true;
    window.addEventListener("message", (event) => {
      if (event.source !== window || !event.data || event.data.source !== "hwgc-editor-store") return;
      try {
        state.editorStore = { ...JSON.parse(event.data.message), at: Date.now() };
      } catch (_) {
        // A message the extension did not write.
        return;
      }
      ensureEditorBaseline()
        .then(refreshEditor)
        .catch((error) => console.debug("HWGC editor store", error));
    });
    window.postMessage({ source: "hwgc-reward", type: "editor-store-request" }, location.origin);
  }

  function watch() {
    installEditorStoreListener();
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
          state.editorView = "delta";
          HWGC_CORE.clearDiffCache();
          state.ruleHints = Object.create(null);
          state.scoreHistory = [];
          state.historyIndex = -1;
          state.englishRetryCount = 0;
          clearTimeout(state.englishRetryTimer);
          state.englishRetryTimer = null;
          state.lateRetryCount = 0;
          clearTimeout(state.lateRetryTimer);
          state.lateRetryTimer = null;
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
          await ensureEditorBaseline();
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
    // Show the toolbar immediately on article pages; on the home page it stays
    // hidden until an article is opened.
    setArticleChrome(Boolean(entryIdFromUrl() || auditIdFromUrl()));
    const pageKey = rewardPageKey();
    if (state.lastPageKey !== pageKey) {
      const entry = entryIdFromUrl();
      if (entry !== state.lastEntryId) {
        state.lastEntryId = entry;
        state.editorBaseline = null;
        state.editorView = "delta";
        HWGC_CORE.clearDiffCache();
        state.ruleHints = Object.create(null);
        state.scoreHistory = [];
        state.historyIndex = -1;
        state.englishRetryCount = 0;
        clearTimeout(state.englishRetryTimer);
        state.englishRetryTimer = null;
        state.lateRetryCount = 0;
        clearTimeout(state.lateRetryTimer);
        state.lateRetryTimer = null;
        state.siteWarningText = "";
      }
      state.lastPageKey = pageKey;
      resetQuantities();
      loadScoreHistory();
      loadTranslationFlags(entryIdFromUrl());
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
      let loaded = false;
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
          await loadAuditTranslations(
            (state.auditData && state.auditData.entryId) || audit.entryId
          );
          loaded = true;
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
      // The side panel showed the loading note while the data was on its
      // way; tell it the audit is ready (it stayed on "loading" until
      // Refresh).
      if (loaded) notifyPanelUpdated();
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
      if (state.editorView === "delta") {
        await loadEntryData(entryIdFromUrl());
        await loadAuthorIds();
        await ensureEditorBaseline();
        state.analysis = analysePage();
        renderEditorDelta();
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
          renderAudit();
          notifyPanelUpdated();
          return;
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
      await ensureEditorBaseline();
      renderEditorDelta();
      return;
    }
    render();
    const entryId = entryIdFromUrl();
    if (
      !isEditorPage() &&
      entryId &&
      !(state.analysis.modules || []).length
    ) {
      scheduleLateRetry();
    }
    if (
      entryId &&
      !/^en(?:-|$)/i.test(pageLang()) &&
      (!state.entryEnglish || state.entryEnglishKey !== entryId)
    ) {
      scheduleEnglishRetry(entryId);
    }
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

  // Section choices made in another tab or removed in the settings page.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[SECTION_CHOICES_KEY]) return;
      const value = changes[SECTION_CHOICES_KEY].newValue;
      const next = value && typeof value === "object" ? value : {};
      if (JSON.stringify(next) === JSON.stringify({ ...state.sectionChoices })) return;
      state.sectionChoices = Object.assign(Object.create(null), next);
      rerenderView();
    });
  } catch (_) {
    /* storage events are unavailable outside the extension */
  }

  // If the panel is already present, mount immediately; content.js also calls
  // mount() after it creates the panel.
  if (document.querySelector("#hwgc-root")?.shadowRoot) mount();
})();
