(() => {
  if (window.__hwgcRewardLoaded || typeof HWGC_CORE === "undefined") return;
  window.__hwgcRewardLoaded = true;

  HWGC_CORE.configure({
    t: (key, fallback) => t(key, fallback),
    liveEnv: () => liveScoringEnv
  });
  const {
    CHARACTER_LORE_FAMILY,
    RESOURCE_FAMILY,
    SECTION_CHOICE_MERGE,
    addedLoreWords,
    articleAnalysis,
    articleView,
    ascendReuseEnabled,
    auditLocalizationTotal,
    auditView,
    candidatesFor,
    checklistScope,
    documentShowsPlaceNameFilter,
    editorView,
    englishReference,
    extractContent,
    filterIdsOf,
    isAscendModule,
    isFreeFormModule,
    isUnchangedAuditRow,
    menuFromBreadcrumb,
    moduleLoreKind,
    normalise,
    parseComponentData,
    placeNameState,
    publishedPageHasContent,
    rowFigures,
    ruleMatchesMenu,
    rulesData,
    sectionTableFor,
    tierIndexFor,
  } = HWGC_CORE;

  const SPECIAL_LORE_AUTHOR = "237301566";

  const MODES = {
    first: { label: t("mode.first", "Первичное заполнение"), short: t("mode.firstShort", "Первичное"), useRules: true },
    add: { label: t("mode.add", "Добавление контента"), short: t("mode.addShort", "Добавление"), useRules: true },
    error: { label: t("mode.error", "Исправление ошибок"), short: t("mode.errorShort", "Исправление"), useRules: false }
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

  const IDLE_IMAGE = "https://wiki.hoyolab.com/_nuxt/img/mimo-sleep.b230350.png";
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
    }
  }

  async function saveSectionChoice(key, value) {
    if (!key) return;
    if (value) state.sectionChoices[key] = value;
    else delete state.sectionChoices[key];
    try {
      await chrome.storage.local.set({ [SECTION_CHOICES_KEY]: { ...state.sectionChoices } });
    } catch (_) {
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
    rewardMode: "view",
    sectionChoices: Object.create(null),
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
    scoringEnv: null,
    translation: Object.create(null),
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
        return { checklist: null, meta: null };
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

    state.data = rulesData(rules, caps, checklist, checklistMeta);
    await loadSectionChoices();
    return state.data;
  }

  function checklistFor(entryId) {
    if (!entryId || !state.data || !state.data.checklist) return null;
    return state.data.checklist[String(entryId)] || null;
  }

  function entryIdFromUrl() {
    const match = location.pathname.match(/\/(?:entry|editor)\/(\d+)/);
    return match ? match[1] : "";
  }

  function auditIdFromUrl() {
    const match = location.pathname.match(/\/audit\/([0-9a-z]+)/i);
    return match ? match[1] : "";
  }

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

  function pageLang() {
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get("lang") || params.get("audit_lang") || "";
    if (fromUrl) return fromUrl;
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

  const CHARACTER_LORE_OPTIONS = [
    ["relationships", "Relationships"],
    ["quests", "Quest descriptions"]
  ];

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
      state.entryEnglish = englishReference(page);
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
        "Нераспознанные разделы: выберите, что это"
      )
    )}${lines}</div>`;
  }

  function fillBanner(banner, warnings, computed) {
    const flags = (computed && computed.sectionFlags) || [];
    if (state.data && !Object.keys(state.data.checklist || {}).length) {
      const error = (state.data.checklistMeta || {}).error;
      warnings = [
        `${t("res.checklistMissing", "Чек-лист не загружен")}${error ? ` (${error})` : ""}`,
        ...warnings
      ];
    }
    banner.hidden = !warnings.length && !flags.length;
    banner.innerHTML =
      warnings.map((warning) => warningLineHtml(warning)).join("") + sectionFlagsHtml(flags);
  }

  function warningLineHtml(warning) {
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

  function analysePageUnsafe() {
    const entryId = entryIdFromUrl();
    const store = isEditorPage() ? editorStoreFor(entryId) : null;
    const page = store
      ? store.page
      : !isEditorPage() && state.entryData && state.entryDataKey === `${entryId}|${pageLang()}`
        ? state.entryData.page
        : null;
    const english = state.entryEnglish && state.entryEnglishKey === entryId ? state.entryEnglish : null;
    const analysis = articleAnalysis({
      entryId,
      page,
      english,
      caps: state.data && state.data.caps,
      pageMenu: (store && store.page.menu_name) || "",
      breadcrumbMenu: () => menuFromBreadcrumb(document),
      menuOverride: state.menuOverride
    });
    return {
      ...analysis,
      title: analysis.title || document.title.replace(/\s*[-|].*$/, "") || "",
      edit: isEditMode(),
      unavailable: !page && !isEditorPage() && Boolean(entryId) && state.entryDataKey === `${entryId}|${pageLang()}`,
      url: location.href
    };
  }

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

  function snapshotEditorBaseline() {
    const entryId = entryIdFromUrl();
    const store = editorStoreFor(entryId);
    if (!store) return;
    HWGC_CORE.clearDiffCache();
    state.editorBaseline = { entryId, at: Date.now(), schema: EDITOR_BASELINE_SCHEMA, page: store.page, staff: {} };
    saveEditorBaseline(state.editorBaseline);
  }

  function editorStoreFor(entryId) {
    const store = state.editorStore;
    if (!store || !store.page || !entryId) return null;
    return !store.page.id || String(store.page.id) === String(entryId) ? store : null;
  }

  function editorStaffModule(module) {
    const store = isEditorPage() ? editorStoreFor(entryIdFromUrl()) : null;
    return Boolean(store && module && (store.staffModules || []).includes(String(module.id)));
  }

  function publishedPageFor(entryId) {
    if (!entryId || state.entryDataKey !== `${entryId}|${pageLang()}`) return null;
    return (state.entryData && state.entryData.page) || { id: entryId, desc: "", modules: [], version: "0" };
  }

  async function ensureEditorBaseline() {
    const entryId = entryIdFromUrl();
    if (!isEditorPage() || !entryId) return;
    if (!(state.editorBaseline && state.editorBaseline.entryId === entryId)) {
      const stored = await loadEditorBaseline(entryId);
      state.editorBaseline = stored || { entryId, at: 0, schema: EDITOR_BASELINE_SCHEMA, page: null, staff: {} };
    }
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

  function computeEditorDelta() {
    const analysis = state.analysis;
    const entryId = analysis && analysis.entryId;
    const store = editorStoreFor(entryId);
    const baseline = state.editorBaseline && state.editorBaseline.entryId === entryId ? state.editorBaseline : null;
    const basePage = baseline && baseline.page ? baseline.page : publishedPageFor(entryId);
    if (!store || !baseline || !basePage) return null;
    const view = editorView({
      env: pageScoringEnv(),
      analysis,
      draftPage: store.page,
      basePage,
      staff: baseline.staff || {},
      english: state.entryEnglish && state.entryEnglishKey === entryId ? state.entryEnglish : null,
      checklist: checklistScope(checklistFor(entryId)),
      specialLore: isSpecialLoreAuthor()
    });
    return {
      ...view,
      warnings: [
        ...tableWarningsNow(),
        ...revisionWarnings(basePage, store.page, { tables: false }),
        ...view.warnings
      ],
      baselineAt: baseline.page ? baseline.at : 0
    };
  }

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

  async function fetchApi(path, lang) {
    const url = path.startsWith("http")
      ? path
      : `https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/${path}`;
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

  function computeAuditRows() {
    const data = state.auditData;
    if (!data) return null;
    const view = auditView({
      env: pageScoringEnv(),
      data,
      english: state.entryEnglish,
      englishKey: state.entryEnglishKey,
      checklist: checklistScope(checklistFor(data.entryId)),
      specialLore: isSpecialLoreAuthor(),
      auditTypes: state.auditTypes,
      auditScores: state.auditScores
    });
    const warnings = revisionWarnings(view.oldPage, view.newPage);
    if (!view.newPage.modules || !view.newPage.modules.length) {
      warnings.push(t("audit.newMissing", "Новая версия страницы не загрузилась или не содержит модулей."));
    }
    if (view.firstFill) {
      warnings.push(
        t("audit.oldMissing", "Опубликованная версия пуста: весь контент считается первичным заполнением.")
      );
    }
    return { ...view, warnings: [...warnings, ...view.warnings.filter((warning) => !warnings.includes(warning))] };
  }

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

  function auditRowCard(row) {
    return `
      <article class="hwgc-rw-mod audit" data-rw-audit="${escapeAttr(row.id)}">
        <div class="hwgc-rw-mod-head">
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
        </div>
        ${
          row.sectionRows && row.sectionRows.length
            ? `<div class="hwgc-rw-audit-sections">${row.sectionRows
                .map(
                  (section) =>
                    `<div class="hwgc-rw-audit-section" data-rw-score="${escapeAttr(String(Number(section.score) || 0))}" data-rw-loc-score="${escapeAttr(String(Number(section.localization) || 0))}"><span>${escapeHtml(section.title)}</span><b>${fmt(section.score)}</b>${section.localization ? `<span class="hwgc-rw-loc">${fmt(section.localization)} loc</span>` : ""}</div>`
                )
                .join("")}</div>`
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

  function renderAudit() {
    const host = state.host;
    if (!host) return;
    setArticleChrome(true);
    const computed = computeAuditRows();
    const summary = host.querySelector("[data-rw='summary']");
    const banner = host.querySelector("[data-rw='banner']");
    const list = host.querySelector("[data-rw='list']");
    const modes = host.querySelector("[data-rw='modes']");
    const menu = host.querySelector("[data-rw='menu']");
    const locLabel = host.querySelector("[data-rw='loc']")?.closest("label");

    if (modes) {
      modes.innerHTML = "";
      modes.hidden = true;
    }
    if (menu) menu.hidden = true;
    if (locLabel) locLabel.hidden = true;

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(
        t("audit.loadingVersions", "Загружаю старую и новую версии…")
      )}</div>`;
      list.innerHTML = "";
      return;
    }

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
`;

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

  }

  async function loadAuthorIds() {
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
      }
    }
    const record = state.audit && state.auditData && state.auditData.audit;
    const submitter = record && record.author_uid != null ? String(record.author_uid) : "";
    state.specialLoreAuto = isEditorPage()
      ? state.currentUid === SPECIAL_LORE_AUTHOR
      : submitter === SPECIAL_LORE_AUTHOR;
  }

  function isSpecialLoreAuthor() {
    return state.specialLoreAuto === true;
  }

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
    return filterIdsOf(filterPages());
  }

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

  function domShowsPlaceNameFilter() {
    if (documentShowsPlaceNameFilter(document)) return true;
    for (const frame of document.querySelectorAll("iframe")) {
      try {
        if (documentShowsPlaceNameFilter(frame.contentDocument)) return true;
      } catch (_) {
      }
    }
    return false;
  }

  function placeNameFilterState() {
    return placeNameState(filterPages(), domShowsPlaceNameFilter, !isEditorPage() && !auditIdFromUrl());
  }

  function computeAnalysis() {
    const analysis = state.analysis;
    if (!analysis) return null;
    const mode = MODES[state.mode] || MODES.first;
    const checklist = checklistScope(checklistFor(analysis.entryId));
    const warnings = [];
    const tableWarnings = currentTableColumnWarnings();
    if (tableWarnings.length) warnings.push(tableColumnsWarningText(tableWarnings));
    const quoteWarning = typographicQuoteWarning(
      (analysis.modules || [])
        .map((module) => (module.content && module.content.text ? module.content.text : ""))
        .join("\n")
    );
    if (quoteWarning) warnings.push(quoteWarning);
    const view = articleView({
      env: pageScoringEnv(),
      analysis,
      checklist,
      include: state.include,
      mode,
      specialLore: isSpecialLoreAuthor(),
      isStaff: editorStaffModule,
      pages: [state.entryData && state.entryData.page, state.entryEnglish && state.entryEnglish.page]
    });
    return {
      ...view,
      analysis,
      mode,
      checklist,
      warnings: [...warnings, ...view.warnings]
    };
  }

  function styles() {
    return `
      /* One type scale for the whole panel, after the wiki's own: 14px text,
         12px controls and secondary figures, 20px totals.  Nothing smaller. */
      .hwgc-rw { display:flex; flex-direction:column; flex:1; min-height:0; color:#e9eef8; font-size:14px; }
      .hwgc-rw-bar { display:flex; gap:6px; flex-wrap:wrap; align-items:center; padding:6px 12px; }
      .hwgc-rw-bar[hidden] { display:none; }
      .hwgc-rw-bar .hwgc-rw-mode { flex:1 1 0; white-space:nowrap; }
      .hwgc-rw-mode { appearance:none; border:1px solid rgba(255,255,255,.12); cursor:pointer; padding:5px 10px; border-radius:7px; color:#a9b7cc; background:rgba(255,255,255,.04); font-size:12px; }
      .hwgc-rw-mode.active { color:#1a2130; background:#6d82ed; border-color:#6d82ed; font-weight:700; }
      .hwgc-rw-select { appearance:none; max-width:190px; padding:5px 8px; border-radius:7px; color:#e9eef8; background:#1b2539; border:1px solid rgba(255,255,255,.12); font-size:12px; }
      .hwgc-rw-toggle { display:inline-flex; align-items:center; gap:5px; color:#aab7cc; font-size:12px; cursor:pointer; user-select:none; }
      .hwgc-rw-toggle[hidden] { display:none; }
      .hwgc-rw-toggle input { width:14px; height:14px; margin:0; accent-color:#6d82ed; }
      .hwgc-rw-summary { display:grid; grid-template-columns:repeat(auto-fit, minmax(110px, 1fr)); gap:4px 12px; margin:0 12px 8px; padding:8px 12px; border-radius:10px; background:linear-gradient(135deg,rgba(109,130,237,.16),rgba(109,130,237,.04)); border:1px solid rgba(109,130,237,.28); }
      @media (max-width: 360px) { .hwgc-rw-summary { grid-template-columns:1fr; } }
      .hwgc-rw-total { font-size:20px; font-weight:800; color:#c7a9ff; line-height:1.2; }
      .hwgc-rw-total.sum { color:#e9eef8; }
      .hwgc-rw-total.loc { color:#9fe0b4; }
      .hwgc-rw-total small { font-size:12px; font-weight:500; color:#aab7cc; margin-left:5px; }
      .hwgc-rw-banner { margin:0 12px 8px; padding:8px 10px; border-radius:8px; color:#c3d1ff; background:rgba(125,147,245,.12); border:1px solid rgba(125,147,245,.26); font-size:12px; }
      .hwgc-rw-banner .hwgc-rw-warning-danger { margin:3px -3px; padding:6px 8px; border-radius:7px; color:#ffdede; background:rgba(232,72,72,.28); border:1px solid rgba(255,96,96,.62); }
      .hwgc-rw-banner[hidden] { display:none; }
      .hwgc-rw-summary[hidden] { display:none; }
      .hwgc-rw-list:has(> .hwgc-rw-idle) { display:flex; flex-direction:column; }
      .hwgc-rw-idle { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px; min-height:240px; padding:24px 12px; text-align:center; font-size:20px; font-weight:600; color:#c9d3e6; }
      .hwgc-rw-idle img { width:160px; max-width:60%; height:auto; }
      .hwgc-rw-banner .hwgc-rw-section-flags { margin:3px -3px; padding:6px 8px; border-radius:7px; color:#ffe7b0; background:rgba(232,170,50,.18); border:1px solid rgba(240,180,60,.5); }
      .hwgc-rw-section-flag { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; margin-top:6px; }
      .hwgc-rw-section-flag span { flex:1 1 140px; color:#fff3d6; }
      .hwgc-rw-section-flag small { font-size:12px; color:#d8c49a; }
      .hwgc-rw-section-flag select { max-width:190px; }
      .hwgc-rw-list { flex:1; min-height:80px; overflow-y:auto; padding:0 12px 10px; overscroll-behavior:contain; }
      .hwgc-rw-list::-webkit-scrollbar { width:8px; }
      .hwgc-rw-list::-webkit-scrollbar-thumb { background:rgba(255,255,255,.16); border-radius:8px; }
      .hwgc-rw-mod { margin-bottom:8px; border-radius:10px; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); overflow:hidden; }
      .hwgc-rw-mod.off { opacity:.55; }
      .hwgc-rw-mod.virtual { border-style:dashed; }
      .hwgc-rw-mod.audit { border-color:rgba(255,255,255,.1); }
      .hwgc-rw-mod-head { display:flex; align-items:center; gap:8px; padding:7px 10px; background:rgba(255,255,255,.035); border-bottom:1px solid rgba(255,255,255,.06); }
      .hwgc-rw-mod-title { font-size:14px; font-weight:700; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-cap { padding:6px 10px; font-size:12px; color:#f0b95b; background:rgba(240,185,91,.08); border-radius:6px; white-space:normal; }
      .hwgc-rw-subhead { padding:6px 10px 3px; font-size:12px; font-weight:700; color:#c7a9ff; background:rgba(199,169,255,.05); border-top:1px solid rgba(255,255,255,.05); }
      .hwgc-rw-rule { display:flex; align-items:center; gap:8px; padding:6px 10px; border-bottom:1px solid rgba(255,255,255,.045); }
      .hwgc-rw-rule:last-child { border-bottom:0; }
      .hwgc-rw-rule-main { flex:1; min-width:0; }
      .hwgc-rw-rule-name { display:block; font-size:14px; color:#dbe4f2; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-rate { display:block; font-size:12px; color:#8391a8; }
      .hwgc-rw-rate:empty { display:none; }
      .hwgc-rw-qty-static { min-width:28px; text-align:right; color:#c7d3ea; font-size:12px; font-variant-numeric:tabular-nums; }
      .hwgc-rw-points { min-width:48px; text-align:right; font-size:14px; font-weight:700; color:#c7a9ff; white-space:nowrap; }
      .hwgc-rw-points.loc { color:#9fe0b4; }
      .hwgc-rw-translation { margin-left:auto; }
      .hwgc-rw-loc { min-width:52px; text-align:right; font-size:12px; color:#9fe0b4; white-space:nowrap; }
      .hwgc-rw-empty-row { padding:8px 10px; font-size:14px; color:#8e9bb2; }
      .hwgc-rw-hint { display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:0 10px 10px; font-size:12px; color:#8e9bb2; }
      .hwgc-rw-hint select { max-width:190px; }
      .hwgc-rw-flags { display:flex; flex-wrap:wrap; gap:10px; padding:8px 10px; }
      .hwgc-rw-btn { appearance:none; border:0; cursor:pointer; padding:5px 10px; border-radius:7px; color:#1a2130; background:linear-gradient(135deg,#9db4ff,#6d82ed); font-weight:700; font-size:12px; }
      .hwgc-rw-btn.secondary { color:#cfd8e8; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1); font-weight:500; }
      .hwgc-rw-btn:hover { filter:brightness(1.06); }
      .hwgc-rw-bar .hwgc-rw-select { height:28px; }
      .hwgc-rw-bar .hwgc-rw-btn.secondary { min-width:28px; height:28px; padding:0 8px; font-size:14px; line-height:1; }
      .hwgc-rw-note { font-size:12px; color:#7f8ca3; padding:0 12px 6px; }
      .hwgc-rw-audit-sections { padding:4px 10px 6px; border-top:1px solid rgba(255,255,255,.045); }
      .hwgc-rw-audit-section { display:flex; align-items:baseline; gap:8px; padding:3px 0; font-size:14px; color:#dbe4f2; }
      .hwgc-rw-audit-section > span:first-child { min-width:0; white-space:normal; overflow-wrap:anywhere; }
      .hwgc-rw-audit-section b { margin-left:auto; color:#c7a9ff; }
      .hwgc-rw-audit-controls { display:flex; align-items:center; gap:8px; padding:7px 10px; border-top:1px solid rgba(255,255,255,.05); }
      .hwgc-rw-audit-controls .hwgc-rw-select { flex:1; max-width:none; }
    `;
  }

  function markup() {
    return `
      <style>${styles()}</style>
      <div class="hwgc-rw">
        <div class="hwgc-rw-bar" data-rw="modes" hidden></div>
        <div class="hwgc-rw-bar" data-rw="controls" hidden>
          <select class="hwgc-rw-select" data-rw="menu" title="${escapeHtml(t("reward.menu", "Категория статьи"))}"></select>
          <label class="hwgc-rw-toggle"><input type="checkbox" data-rw="loc"> ${escapeHtml(t("res.localization", "Локализация"))}</label>
          <button class="hwgc-rw-btn secondary" data-rw-action="baseline" title="${escapeHtml(t("btn.baseline", "Зафиксировать базу"))}" hidden>${escapeHtml(t("btn.baseline", "База"))}</button>
        </div>
        <div class="hwgc-rw-summary" data-rw="summary"></div>
        <div class="hwgc-rw-banner" data-rw="banner" hidden></div>
        <div class="hwgc-rw-list" data-rw="list"></div>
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
    if (thresholds.length) return "";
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

  function ruleRow(module, rule, computed, title = "") {
    const key = `${module.key}|${rule.id}`;
    const quantity = computed.quantity;
    const translated = state.translation[module && module.key] === true;
    const figures = rowFigures(rule, computed, translated);
    const { points, loc } = figures;
    const name = title || figures.name;
    const locText =
      !translated && (loc.min || loc.max)
        ? `<span class="hwgc-rw-loc" data-rw-loc="${escapeAttr(key)}" title="${escapeAttr(t("res.localization", "Локализация"))}">${fmtRange(
            loc.min,
            loc.max
          )} loc</span>`
        : "";
    const control =
      quantity > 1 ? `<span class="hwgc-rw-qty-static">×${fmt(quantity)}</span>` : "";
    const why = [
      rewardModeLabel(state.rewardMode),
      computed && computed.delta ? t("why.changed", "изменение") : ""
    ]
      .filter(Boolean)
      .join(" · ");

    const dataValues = numericDataAttributes(rule, quantity, points, loc);

    return `
      <div class="hwgc-rw-rule" data-rw-row="${escapeAttr(key)}" data-rw-name="${escapeAttr(figures.name)}" ${dataValues} title="${escapeAttr(
        [title ? figures.name : "", why].filter(Boolean).join(" · ")
      )}">
        <div class="hwgc-rw-rule-main">
          <span class="hwgc-rw-rule-name">${escapeHtml(name)}</span>
          <span class="hwgc-rw-rate" data-rw-rate="${escapeAttr(key)}">${tierControl(rule, key, quantity)}</span>
        </div>
        ${selectedVariantControl(rule, key)}
        ${control}
        <span class="hwgc-rw-points${translated ? " loc" : ""}" data-rw-points="${escapeAttr(key)}">${fmtRange(points.min, points.max)}</span>
        ${locText}
      </div>`;
  }

  function ruleRowsHtml(module, rows) {
    const sizes = new Map();
    for (const row of rows) {
      if (row.subsection) sizes.set(row.subsection.key, (sizes.get(row.subsection.key) || 0) + 1);
    }
    let lastSubsection = null;
    return rows
      .map((row) => {
        if (row.subsection && sizes.get(row.subsection.key) === 1) {
          lastSubsection = row.subsection.key;
          return ruleRow(module, row.rule, row, row.subsection.title);
        }
        let subhead = "";
        if (row.subsection && row.subsection.key !== lastSubsection) {
          lastSubsection = row.subsection.key;
          subhead = `<div class="hwgc-rw-subhead">${escapeHtml(row.subsection.title)}</div>`;
        }
        return subhead + ruleRow(module, row.rule, row);
      })
      .join("");
  }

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
        included ? t("module.included", "модуль учтён") : t("module.excluded", "модуль отключён")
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
          </div>`
        : "";
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t(
          "reward.noRule",
          "Для этого модуля нет правила."
        )
      )}</div>${hintPicker}`;
    }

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
          ${translationToggle(module.key, state.translation[module.key] === true)}
        </div>
        ${
          isAscendModule(module)
            ? `<div class="hwgc-rw-flags"><label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="ascend-reuse" data-rw-key="${escapeAttr(module.key)}"${ascendReuse ? " checked" : ""}> ${escapeHtml(t("toggle.ascend", "контент с другого языка"))}</label></div>`
            : ""
        }
        ${capNote}
        ${body}
      </article>`;
  }

  function translationToggle(key, checked) {
    return `<label class="hwgc-rw-toggle hwgc-rw-translation" title="${escapeAttr(
      t("toggle.translationHint", "Использован перевод: награда модуля считается локализационной")
    )}"><input type="checkbox" data-rw-kind="translation" data-rw-key="${escapeAttr(key)}"${
      checked ? " checked" : ""
    }> ${escapeHtml(t("toggle.translationShort", "перевод"))}</label>`;
  }

  function editorModuleCard(moduleComputed) {
    const module = moduleComputed.module;
    const translation = state.translation[module.key] === true;
    const rows = ruleRowsHtml(module, moduleComputed.rows);
    return `
      <article class="hwgc-rw-mod" data-rw-module="${escapeAttr(module.key)}">
        <div class="hwgc-rw-mod-head">
          <span class="hwgc-rw-mod-title">${escapeHtml(module.title)}</span>
          ${translationToggle(module.key, translation)}
        </div>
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
    const modes = host.querySelector("[data-rw='modes']");
    const menu = host.querySelector("[data-rw='menu']");
    const locLabel = host.querySelector("[data-rw='loc']")?.closest("label");
    const baselineButton = host.querySelector("[data-rw-action='baseline']");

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
    if (baselineButton) {
      baselineButton.title = `${t("btn.baseline", "База")}: ${baselineText}`;
    }
    summary.innerHTML = totalsHtml(computed);

    const editReward = Number(computed.totalMin) || 0;
    state.lastEditReward = editReward;
    state.siteExpected = editReward;
    const warnings = [...computed.warnings];
    fillBanner(banner, warnings, computed);
    updateSiteWarning();

    list.innerHTML = computed.modules.length
      ? computed.modules.map(editorModuleCard).join("")
      : `<div class="hwgc-rw-empty-row">${escapeHtml(t("editor.empty", "Пока ничего не добавлено"))}</div>`;

  }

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
        while ((match = regex.exec(text))) {
          const digits = Number(String(match[1]).replace(/[^\d]/g, ""));
          if (!Number.isFinite(digits)) continue;
          found = true;
          if (digits > 0) value = digits;
        }
        if (found) return value;
      }
      let inputValue = 0;
      for (const input of dialog.querySelectorAll("input")) {
        const value = Number(String(input.value || "").replace(/[^\d]/g, ""));
        if (Number.isFinite(value) && value > inputValue) inputValue = value;
      }
      if (inputValue) return inputValue;
    }
    return 0;
  }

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
    if (exp > 0 && site <= exp * 1.1 + 0.001) return "";
    return String(
      t(
        "warn.siteAbove",
        "На сайте выбрана награда {site}, это выше ожидаемой награды. Проверьте, не завышена ли оценка."
      )
    ).replace("{site}", fmt(site));
  }

  function updateSiteWarning() {
    if (!state.active || !state.mounted || !state.host) return;
    const banner = state.host.querySelector("[data-rw='banner']");
    if (!banner) return;
    const expected =
      isEditorPage() && state.editorView === "delta"
        ? Number(state.lastEditReward) || 0
        : Number(state.siteExpected) || 0;
    const warning = siteDialogIsOpen() ? siteAboveWarning(expected) : "";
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
    const menuSelect = host.querySelector("[data-rw='menu']");

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(t("reward.noData", "Нет данных для расчёта."))}</div>`;
      list.innerHTML = "";
      return;
    }

    const { analysis } = computed;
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

    if (state.analysis && state.analysis.unavailable && !state.lateRetryTimer) scheduleLateRetry();
    const loadingModules =
      (!state.analysis || !(state.analysis.modules || []).length) &&
      state.lateRetryCount < 5;
    const emptyText = loadingModules
      ? t("reward.loading", "Загружаю правила, чек-лист и данные статьи…")
      : state.analysis && state.analysis.unavailable
        ? `${t("error.loadData", "Не удалось загрузить данные")}. ${t(
            "reward.noModules",
            "Модули статьи не найдены."
          )}`
        : t(
          "reward.noModules",
          "Модули статьи не найдены."
        );
    list.innerHTML = computed.modules.length
      ? computed.modules.map(moduleCard).join("")
      : `<div class="hwgc-rw-empty-row">${escapeHtml(emptyText)}</div>`;


  }

  function setArticleChrome(visible) {
    const host = state.host;
    if (!host) return;
    for (const selector of ["[data-rw='controls']", "[data-rw='modes']", "[data-rw='summary']"]) {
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
      if (summary) summary.innerHTML = "";
      if (list) {
        list.innerHTML = `<div class="hwgc-rw-idle"><img src="${IDLE_IMAGE}" alt=""><div>${escapeHtml(
          t("mode.noArticle", "Статья не открыта")
        )}</div></div>`;
      }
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
    const summary = state.host.querySelector("[data-rw='summary']");
    const list = state.host.querySelector("[data-rw='list']");
    if (!summary || !list) return computed;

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
          rate.innerHTML = tierControl(row.rule, row.key, row.quantity);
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

  function translationStorageKey(entryId) {
    return `hwgcTranslation:${entryId}`;
  }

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
        state.translation = { ...value };
      }
    } catch (_) {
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
    }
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

  function rerenderView() {
    if (!state.host || !state.active) return;
    if (state.audit) renderAudit();
    else if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
    else render();
  }

  function onChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;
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
      if (name === "editor-total") {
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
      }
      return;
    }
  }

  function scheduleRefresh() {
    clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(guard("refresh", async () => {
      if (!state.active || !state.mounted) return;
      if (state.audit) return;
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

  function scheduleLateRetry() {
    if (state.lateRetryTimer) return;
    state.lateRetryCount = (state.lateRetryCount || 0) + 1;
    if (state.lateRetryCount > 5) return;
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
    state.menuOverride = "";
    state.audit = null;
    state.auditData = null;
    state.auditRows = [];
    state.auditTypes = Object.create(null);
    state.auditScores = Object.create(null);
    state.auditOpen = Object.create(null);
  }

  function installEditorStoreListener() {
    if (state.editorStoreListener) return;
    state.editorStoreListener = true;
    window.addEventListener("message", (event) => {
      if (event.source !== window || !event.data || event.data.source !== "hwgc-editor-store") return;
      try {
        state.editorStore = { ...JSON.parse(event.data.message), at: Date.now() };
      } catch (_) {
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
    }
  }

  async function onShow() {
    if (!mount()) return;
    state.active = true;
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
      loadTranslationFlags(entryIdFromUrl());
    }
    if (!entryIdFromUrl() && !auditIdFromUrl()) {
      state.audit = null;
      render();
      return;
    }
    if (!state.data) {
      state.host.querySelector("[data-rw='list']").innerHTML =
        `<div class="hwgc-rw-empty-row">${escapeHtml(
          t(
            "reward.loading",
            "Загружаю правила, чек-лист и данные статьи…"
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
      if (loaded) notifyPanelUpdated();
      return;
    }

    state.audit = null;
    if (isEditorPage()) {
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

  async function refreshView() {
    if (state.audit) {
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
      return refreshView();
    })
  };

  state.lastPageKey = rewardPageKey();
  state.lastEntryId = entryIdFromUrl();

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
  }

  if (document.querySelector("#hwgc-root")?.shadowRoot) mount();
})();
