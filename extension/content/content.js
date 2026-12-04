/*
 * HoYoWiki Reward Check - content script.
 *
 * Extracts the visible article text on wiki.hoyolab.com, runs:
 *   - LanguageTool (grammar / style / punctuation),
 *   - Hunspell dictionaries loaded through nspell (spelling),
 *   - a bilingual Genshin glossary built from the 1.0–7.0 EN-RU text dump.
 *
 * Results are shown in a shadow-DOM panel and underlined in the page with the
 * CSS Custom Highlight API, so the article DOM is never modified.
 */

(() => {
  if (window.__hwgcLoaded) return;
  window.__hwgcLoaded = true;

  // Chrome lists every uncaught exception from a content script on
  // chrome://extensions, and those errors block store review.  All entry
  // points are wrapped: a failure is logged as a warning and the rest of the
  // extension keeps working.
  function hwgcWarn(label, error) {
    try {
      console.debug("HWGC " + label, error);
    } catch (_) {
      /* console may be unavailable */
    }
  }

  function hwgcSafe(label, fn) {
    return (...args) => {
      try {
        const result = fn(...args);
        if (result && typeof result.then === "function") {
          result.catch((error) => hwgcWarn(label, error));
        }
        return result;
      } catch (error) {
        hwgcWarn(label, error);
        return undefined;
      }
    };
  }

  window.addEventListener(
    "error",
    (event) => {
      if (!(event instanceof ErrorEvent)) return;
      try {
        const source = String(event.filename || "");
        const own = chrome.runtime.getURL("");
        if (source && !source.startsWith(own)) return;
        hwgcWarn("uncaught", event.error || event.message);
        event.preventDefault();
      } catch (_) {
        /* nothing else to do */
      }
    },
    true
  );

  window.addEventListener("unhandledrejection", (event) => {
    try {
      const stack =
        event.reason && event.reason.stack ? String(event.reason.stack) : "";
      if (stack && !stack.includes("chrome-extension://")) return;
      hwgcWarn("unhandled", event.reason);
      event.preventDefault();
    } catch (_) {
      /* nothing else to do */
    }
  });

  const DEFAULT_SETTINGS = {
    autoCheck: false,
    grammar: true,
    spelling: true,
    terms: true,
    onlyAuthorText: false,
    includeTables: true,
    language: "auto",
    ltServer: "https://api.languagetool.org/v2/check",
    ltApiKey: "",
    ltLevel: "picky",
    termEnglish: true,
    termCasing: true,
    termSlang: true,
    showPanelOnAuto: true,
    ignoredWords: "",
    maxChars: 120000
  };

  // i18n keys; translated at render time, when I18N is already initialised.
  const SOURCE_LABEL = {
    grammar: "label.grammar",
    spelling: "label.spelling",
    term: "label.term"
  };

  const SEVERITY_LABEL = {
    error: "severity.error",
    warning: "severity.warning",
    info: "severity.info"
  };

  const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };
  const SOURCE_PRIORITY = { term: 3, grammar: 2, spelling: 1 };

  const LATIN_ALLOW = new Set([
    "genshin", "impact", "hoyowiki", "hoyoverse", "hoyolab", "mihoyo",
    "cognosphere", "youtube", "discord", "reddit", "twitter", "facebook",
    "instagram", "telegram", "playstation", "xbox", "nintendo", "switch",
    "android", "ios", "windows", "google", "apple", "steam", "epic",
    "npc", "hp", "atk", "def", "dmg", "cd", "cv", "ui", "ux", "api",
    "url", "id", "uid", "exp", "aoe", "dps", "tcg", "dlc", "mvp",
    "afk", "vpn", "pdf", "faq", "cpu", "gpu", "ram", "ssd", "hdd",
    "os", "pc", "kb", "mb", "gb", "tb", "fps", "rpg", "mmorpg",
    "moba", "gacha", "wiki", "pvp", "pve", "mmo", "rng", "buffs",
    "nerf", "solo", "coop", "co-op", "game", "games", "update", "event",
    "build", "guide", "lore", "art", "fanart", "cosplay", "stream",
    "online", "offline"
  ]);

  // Genshin-specific transliterations that are valid Russian wiki vocabulary
  // but are absent from the general-purpose Hunspell dictionary.
  const EXTRA_SKIP_WORDS = new Set([
    "кицунэ", "сэссё", "сэссо", "сэссе", "якан", "кэнсин", "тэнко", "дайсэссё",
    "дайсэссе", "ёкай", "ёкаи", "они", "самурай", "сёгун", "сёгунат", "кабуки",
    "тануки", "бакэмоно", "ками", "аматэрасу", "мико", "гудзи", "тэнгу",
    "нэко", "сэнсэй", "сэмпай", "кохай", "додзё", "катана", "вакидзаси",
    "танто", "кунай", "сюрикэн", "ниндзя", "синоби", "рёкан", "тати",
    "фурин", "омандзу", "офуда", "камидана", "тории", "сакэ", "моти",
    "данго", "удон", "соба", "рамен", "такояки", "якитори", "суши",
    "сашими", "умами", "васоби", "юдзу", "шисо", "мисо", "тофу",
    "ната", "нагината", "кама", "каннаги", "кагура", "микото", "камисама",
    "гримуар", "загробье", "восст", "кицунэ", "kitsune", "sakura", "bento",
    "hehe", "chirutya", "themoon", "genshinimpact", "hoyolab", "paimon",
    "yaemiko", "yaemikos", "sesshou", "sessho", "yakan", "kensin", "weibo",
    "wechat", "bilibili", "douyin", "qq", "vk", "telegram",
    "rächer", "solnari", "moongate", "mikawa", "kamai", "hagoita",
    "сумерцев", "сумерец", "драконица", "драконицы", "предзаказ",
    "предзаказе", "предзаказа", "впечатлился", "впечатлилась",
    "впечатлиться", "разведсеть", "разведсети", "разведсетью",
    "аль-ахмар", "аль-ахмару", "аль-ахмаром",
    "ctrl", "alt", "shift", "esc", "escape", "tab", "enter",
    "lmb", "rmb", "mmb", "f1", "f2", "f3", "f4", "f5", "f6",
    "f7", "f8", "f9", "f10", "f11", "f12",
    "png", "jpg", "jpeg", "webp", "json", "html", "css",
    "hoyowiki", "hoyoverse", "hoyolab"
  ]);

  const EXTRA_SKIP_NORMALISED = new Set(
    [...EXTRA_SKIP_WORDS].map((word) => word.toLowerCase().replace(/ё/g, "е"))
  );

  // The same allow-list also protects built-in names from the terminology
  // checker: a word the editors added must not be reported as an untranslated
  // English term or as wrong casing.
  function isBuiltinAllowed(value) {
    const lower = String(value || "")
      .toLowerCase()
      .replace(/ё/g, "е");
    if (!lower) return false;
    if (EXTRA_SKIP_NORMALISED.has(lower)) return true;
    return lower.split(/\s+/).some((part) => EXTRA_SKIP_NORMALISED.has(part));
  }

  // One-word UI/mechanics labels that are not proper names.  The corpus
  // contains thousands of short UI pairs; keeping those as "names" would make
  // the term checker noisy.
  const NAME_STOP_WORDS = new Set([
    "burst", "aura", "halo", "charge", "charged", "shield", "heal",
    "healing", "buff", "debuff", "stack", "stacks", "effect", "effects",
    "duration", "cooldown", "cost", "damage", "dmg", "atk", "def", "hp",
    "energy", "elemental", "physical", "normal", "plunging", "target",
    "entity", "new", "entry", "info", "information", "additional",
    "recommendation", "recommendations", "reason", "reasons", "note",
    "notes", "tip", "tips", "warning", "danger", "attack", "defense",
    "health", "speed", "power", "skill", "skills", "ability", "abilities",
    "talent", "talents", "weapon", "weapons", "artifact", "artifacts",
    "character", "characters", "quest", "quests", "event", "events",
    "boss", "bosses", "enemy", "enemies", "npc", "npcs", "item", "items",
    "material", "materials", "reward", "rewards", "domain", "domains",
    "system", "settings", "option", "options", "button", "menu", "title"
  ]);



  const SKIP_CLASS_RE = /(?:^|[\s_-])(menu|nav|breadcrumb|bread-crumb|icon|btn|button|tab|tabs|gallery|voice|media|video|image|namecard|avatar|sprite|loading|skeleton|pagination|slider|carousel|scrollbar|toast|dropdown|empty-page|page-tools|tools)(?:$|[\s_-])/i;

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "SVG", "CANVAS", "IMG", "VIDEO", "AUDIO",
    "IFRAME", "OBJECT", "EMBED", "BUTTON", "INPUT", "SELECT", "TEXTAREA",
    "OPTION", "CODE", "PRE", "KBD", "SAMP",
    // Headings and superscript/subscript annotations are skipped.  Ruby is
    // handled in extractArticle(): the base text is prose and the <rt> reading
    // is kept as a spelling-only annotation.
    "H1", "H2", "H3", "H4", "H5", "H6", "SUP", "SUB", "RP"
  ]);

  const ANNOTATION_SELECTOR = [
    "a",
    "[role='link']",
    "sup",
    "sub",
    "rt",
    ".et-mce",
    ".custom-entry-wrapper",
    ".material-text-name",
    ".material-text"
  ].join(",");

  const BLOCK_TAGS = new Set([
    "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DETAILS", "DIALOG", "DIV",
    "DL", "DT", "DD", "FIELDSET", "FIGCAPTION", "FIGURE", "FOOTER", "FORM",
    "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV",
    "OL", "P", "PRE", "SECTION", "TABLE", "UL", "TR", "TD", "TH"
  ]);

  const AUTHOR_SELECTORS = [
    ".et-custom .ProseMirror",
    ".entry-custom-content .ProseMirror",
    ".et-custom-editor .ProseMirror",
    ".et-custom",
    ".entry-custom-content"
  ];

  const I18N = window.__HWGC_I18N__ || {
    lang: "en-us",
    t: (key) => "",
    grammar: true
  };

  function t(key, fallback) {
    const value = typeof I18N.t === "function" ? I18N.t(key) : "";
    return value || fallback || key;
  }

  // t() with {placeholder} substitution, used by issue messages.
  function tf(key, fallback, vars) {
    let value = t(key, fallback);
    for (const [name, replacement] of Object.entries(vars || {})) {
      value = value.split(`{${name}}`).join(String(replacement == null ? "" : replacement));
    }
    return value;
  }

  const LOCALE = I18N.locale || "en-us";

  // Never surface a raw “Cannot read properties of null” message in the UI.
  // A missing panel element is a transient state after a page or extension
  // reload, not something the writer can act on.
  function friendlyError(error) {
    const message = error && error.message ? error.message : String(error || "");
    if (/Cannot read properties of (null|undefined)/i.test(message)) {
      return t(
        "error.panelNotReady",
        "The panel is not ready yet. Reload the page and try again."
      );
    }
    return message || t("error.unknown", "Something went wrong. Reload the page and try again.");
  }

  // Russian needs three plural forms; English only two.  The interface follows
  // the page language, so the status line stays grammatical in both.
  function issueWord(count) {
    const number = Number(count) || 0;
    if (I18N.isRussian) {
      const mod10 = number % 10;
      const mod100 = number % 100;
      if (mod10 === 1 && mod100 !== 11) return t("status.issueOne", "проблема");
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
        return t("status.issueFew", "проблемы");
      }
      return t("status.issues", "проблем");
    }
    return t(number === 1 ? "status.issueOne" : "status.issues", "issues");
  }

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    glossary: null,
    validWords: null,
    spell: Object.create(null),
    panel: null,
    shadow: null,
    ui: {},
    running: false,
    seq: 0,
    extraction: null,
    issues: [],
    filter: "all",
    view: "reward",
    activeId: null,
    lastCheckAt: 0,
    lastLanguage: "",
    lastError: "",
    lastElapsed: 0,
    lastParts: 0,
    autoTimer: null,
    href: location.href,
    suppressPanel: false,
    sidePanelMode: false,
    sidePanelOpen: false,
    sidePanelSeenAt: 0,
    sidePanelTimer: null,
    popoutMode: false,
    popoutAt: 0,
    panelPos: null,
    panelDrag: null,
    panelSize: null,
    panelAction: null,
    loadingDict: false,
    userDictionary: [],
    userWords: new Set(),
    userPhrases: new Set(),
    pageKind: "wiki"
  };

  // ------------------------------------------------------------------ //
  // Utilities
  // ------------------------------------------------------------------ //

  // The word "HoYoWiki" is shown as the official logotype image, so the text
  // next to it only needs the second word ("Награда", "Проверка", …).
  function shortTitle(value) {
    const text = String(value || "").trim();
    return text.replace(/^HoYoWiki\s*/i, "") || text;
  }

  function setPanelTitle(full) {
    if (!state.ui || !state.ui.title) return;
    state.ui.title.dataset.title = full;
    const text = shortTitle(full);
    if (state.ui.titleText) state.ui.titleText.textContent = text;
    else state.ui.title.textContent = text;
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

  function hashText(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16);
  }

  function debounce(fn, delay) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => hwgcSafe("debounced", fn)(...args), delay);
    };
  }

  function sendMessage(message) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(message, (response) => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve(response);
      });
    });
  }

  function tokenize(text, kind) {
    const re =
      kind === "ru"
        ? /[А-Яа-яЁё]+(?:[-'’][А-Яа-яЁё]+)*/g
        : /[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[-'’][A-Za-zÀ-ÖØ-öø-ÿ]+)*/g;
    const tokens = [];
    let match;
    while ((match = re.exec(text))) {
      const word = match[0];
      tokens.push({
        word,
        lower: word.toLowerCase().replace(/ё/g, "е"),
        start: match.index,
        end: match.index + word.length
      });
    }
    return tokens;
  }

  function normaliseWord(word) {
    return String(word || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^a-zа-я0-9-]/gi, "");
  }

  function normalisePhrase(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isSentenceStart(text, offset) {
    let i = offset - 1;
    while (i >= 0 && /\s/.test(text[i])) i -= 1;
    if (i < 0) return true;
    return /[.!?…\n]/.test(text[i]);
  }

  function isInsideBrackets(text, start, end) {
    const left = text.slice(Math.max(0, start - 250), start);
    const right = text.slice(end, Math.min(text.length, end + 250));
    const pairs = [
      ["(", ")"],
      ["[", "]"],
      ["«", "»"],
      ["“", "”"],
      ['"', '"']
    ];
    for (const [open, close] of pairs) {
      const openIndex = left.lastIndexOf(open);
      if (openIndex === -1) continue;
      if (right.indexOf(close) !== -1) return true;
      if (left.length - openIndex < 160) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ //
  // Settings
  // ------------------------------------------------------------------ //

  async function loadSettings() {
    const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
    state.settings = { ...DEFAULT_SETTINGS, ...stored };
    if (state.panel) syncSettingsToPanel();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    try {
      if (area === "local" && changes.userDictionary) {
        loadUserDictionary()
          .then(() => {
            if (state.panel) renderPanel();
          })
          .catch((error) => hwgcWarn("dictionary-changed", error));
        return;
      }
      if (area !== "sync") return;
      loadSettings()
        .then(() => {
          if (state.autoTimer && state.settings.autoCheck) scheduleAutoCheck();
          if (state.panel) renderPanel();
        })
        .catch((error) => hwgcWarn("settings-changed", error));
    } catch (error) {
      hwgcWarn("storage-changed", error);
    }
  });

  // ------------------------------------------------------------------ //
  // Personal dictionary (words/names the user marked as correct)
  // ------------------------------------------------------------------ //

  async function loadUserDictionary() {
    const [local, sync] = await Promise.all([
      chrome.storage.local.get({ userDictionary: [] }),
      chrome.storage.sync.get({ userDictionary: [] }).catch(() => ({ userDictionary: [] }))
    ]);
    // Merge local and synced copies so the personal dictionary survives
    // replacing the extension files with a new download.
    const merged = [];
    const seen = new Set();
    for (const entry of [
      ...(Array.isArray(sync.userDictionary) ? sync.userDictionary : []),
      ...(Array.isArray(local.userDictionary) ? local.userDictionary : [])
    ]) {
      const key = normalisePhrase(entry && entry.text ? entry.text : "");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(entry);
    }
    state.userDictionary = merged;
    if (merged.length && merged.length !== (local.userDictionary || []).length) {
      chrome.storage.local.set({ userDictionary: merged }).catch(() => {});
    }
    refreshGlossaryForUser();
  }

  function refreshGlossaryForUser() {
    if (state.glossary && state.glossary.data) {
      state.glossary = buildGlossaryIndex(state.glossary.data);
    }
    rebuildUserSets();
  }

  function rebuildUserSets() {
    state.userWords = new Set();
    state.userPhrases = new Set();
    for (const entry of state.userDictionary) {
      const text = String(entry && entry.text ? entry.text : "").trim();
      if (!text) continue;
      state.userPhrases.add(normalisePhrase(text));
      const tokens = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || [];
      for (const token of tokens) {
        state.userWords.add(normaliseWord(token));
      }
    }
    if (state.glossary) {
      for (const word of state.userWords) {
        state.glossary.skipWords.add(word);
        state.glossary.nameWords.add(word);
      }
    }
  }

  async function addUserWord(text, lang) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean || clean.length > 200) return false;
    const key = normalisePhrase(clean);
    if (state.userDictionary.some((entry) => normalisePhrase(entry.text) === key)) {
      return false;
    }
    state.userDictionary.push({
      id: `ud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      text: clean,
      lang: lang || "any",
      addedAt: Date.now()
    });
    await chrome.storage.local.set({ userDictionary: state.userDictionary });
    // Keep a synced copy too: it survives replacing the extension folder.
    chrome.storage.sync.set({ userDictionary: state.userDictionary }).catch(() => {});
    refreshGlossaryForUser();
    return true;
  }

  // ------------------------------------------------------------------ //
  // Glossary / terminology index
  // ------------------------------------------------------------------ //

  // Generate the main Russian case forms of a single word so declined terms
  // ("альвов", "альвам", "снежном") are recognised instead of flagged.
  function ruCaseForms(form) {
    const word = String(form || "").trim();
    if (!word || !/^[А-Яа-яЁё-]+$/.test(word)) return [];
    const lower = word.toLowerCase();
    const capitalised = word[0] !== word[0].toLowerCase();
    const build = (suffix, drop) => {
      const base = word.slice(0, word.length - drop);
      const built = base + suffix;
      return capitalised ? built[0].toUpperCase() + built.slice(1) : built;
    };
    const withEndings = (endings, drop) => endings.map((ending) => build(ending, drop));
    if (/(ый|ой)$/.test(lower)) {
      return withEndings(
        ["ая", "ое", "ые", "ого", "ому", "ым", "ом", "ую", "ых", "ыми"],
        2
      );
    }
    if (/ий$/.test(lower)) {
      return withEndings(["яя", "ее", "ие", "его", "ему", "им", "ем", "юю", "их", "ими"], 2);
    }
    if (/ая$/.test(lower)) return withEndings(["ой", "ую", "ые", "ых", "ым", "ыми"], 2);
    if (/яя$/.test(lower)) return withEndings(["ей", "юю", "ие", "их", "им", "ими"], 2);
    if (/а$/.test(lower)) {
      return withEndings(["ы", "и", "е", "у", "ой", "ою", "ам", "ами", "ах"], 1);
    }
    if (/я$/.test(lower)) {
      return withEndings(["и", "е", "ю", "ей", "ею", "й", "ям", "ями", "ях"], 1);
    }
    if (/о$/.test(lower)) return withEndings(["а", "у", "ом", "е", "ам", "ами", "ах"], 1);
    if (/е$/.test(lower)) {
      return withEndings(["я", "ю", "ем", "е", "й", "ям", "ями", "ях"], 1);
    }
    if (/ь$/.test(lower)) {
      return withEndings(["я", "ю", "ем", "е", "и", "ей", "ью", "ям", "ями", "ях"], 1);
    }
    return withEndings(["а", "у", "ом", "е", "ы", "и", "ов", "ев", "ам", "ами", "ах"], 0);
  }

  function wordsOfForm(form) {
    return String(form)
      .split(/\s+/)
      .map(normaliseWord)
      .filter(Boolean);
  }

  function buildGlossaryIndex(data) {
    const ruIndex = new Map();
    const enIndex = new Map();
    const skipWords = new Set();
    const nameWords = new Set();
    const terms = [];
    const names = [];

    const addRuEntry = (kind, item, form, canonicalVariants) => {
      const words = wordsOfForm(form);
      if (!words.length) return;
      const key = words.join(" ");
      const bucket = ruIndex.get(words[0]) || [];
      if (bucket.some((entry) => entry.key === key && entry.item.id === item.id)) return;
      const casePatterns = canonicalVariants
        .map((variant) => {
          const ws = String(variant).split(/\s+/).filter(Boolean);
          if (ws.length !== words.length) return null;
          return ws.map((w) => w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase());
        })
        .filter(Boolean);
      bucket.push({
        key,
        words,
        item,
        kind,
        canonical: canonicalVariants[0],
        casePatterns
      });
      ruIndex.set(words[0], bucket);
      for (const word of words) skipWords.add(word);

      // Add automatically declined forms of the canonical term.  They are
      // considered correct (no casing suggestion) but still recognised.
      const canonical = String(canonicalVariants[0] || "").trim();
      if (canonical && String(form).trim() === canonical && words.length === 1) {
        for (const variant of ruCaseForms(form)) {
          const variantWords = wordsOfForm(variant);
          if (!variantWords.length || variantWords.join(" ") === key) continue;
          const variantKey = variantWords.join(" ");
          const variantBucket = ruIndex.get(variantWords[0]) || [];
          if (
            variantBucket.some(
              (entry) => entry.key === variantKey && entry.item.id === item.id
            )
          ) {
            continue;
          }
          variantBucket.push({
            key: variantKey,
            words: variantWords,
            item,
            kind,
            canonical: canonicalVariants[0],
            casePatterns,
            generated: true
          });
          ruIndex.set(variantWords[0], variantBucket);
          for (const word of variantWords) skipWords.add(word);
        }
      }
    };

    for (const term of data.terms || []) {
      const item = {
        ...term,
        kind: "term",
        enLower: (term.en || []).map((x) => String(x).toLowerCase()),
        ruLower: (term.ru || []).map((x) => String(x).toLowerCase().replace(/ё/g, "е"))
      };
      terms.push(item);
      const seen = new Set();
      for (const form of term.ruForms || []) {
        const key = wordsOfForm(form).join(" ");
        if (!key || seen.has(key)) continue;
        seen.add(key);
        addRuEntry("term", item, form, term.ru || []);
      }
      for (const en of term.en || []) {
        const words = String(en).toLowerCase().split(/\s+/).map(normaliseWord).filter(Boolean);
        if (!words.length) continue;
        const bucket = enIndex.get(words[0]) || [];
        bucket.push({ words, item, kind: "term", canonical: term.en[0] });
        enIndex.set(words[0], bucket);
        for (const word of words) skipWords.add(word);
      }
      for (const example of term.examples || []) {
        for (const text of example) {
          for (const token of tokenize(String(text), "ru")) skipWords.add(token.lower);
        }
      }
    }

    for (const name of data.names || []) {
      const nameWordsForFilter = (name.en || [])
        .flatMap((value) => String(value).toLowerCase().split(/\s+/))
        .map((word) => word.replace(/[^a-z-]/g, ""))
        .filter(Boolean);
      if (nameWordsForFilter.some((word) => NAME_STOP_WORDS.has(word))) continue;
      const item = {
        ...name,
        kind: "name",
        enLower: (name.en || []).map((x) => String(x).toLowerCase()),
        ruLower: (name.ru || []).map((x) => String(x).toLowerCase().replace(/ё/g, "е"))
      };
      names.push(item);
      for (const form of name.ruForms || name.ru || []) {
        addRuEntry("name", item, form, name.ru || []);
      }
      for (const en of name.en || []) {
        const words = String(en).toLowerCase().split(/\s+/).map(normaliseWord).filter(Boolean);
        if (!words.length) continue;
        const bucket = enIndex.get(words[0]) || [];
        bucket.push({ words, item, kind: "name", canonical: name.en[0] });
        enIndex.set(words[0], bucket);
        for (const word of words) {
          skipWords.add(word);
          nameWords.add(word);
        }
      }
    }

    for (const [key, bucket] of ruIndex) {
      bucket.sort((a, b) => b.words.length - a.words.length);
      ruIndex.set(key, bucket);
    }
    for (const [key, bucket] of enIndex) {
      bucket.sort((a, b) => b.words.length - a.words.length);
      enIndex.set(key, bucket);
    }

    const slang = (data.slang || [])
      .map((item) => {
        try {
          return {
            ...item,
            re: new RegExp(`(?<![А-Яа-яЁё])${item.pattern}(?![А-Яа-яЁё])`, "giu")
          };
        } catch (_) {
          return null;
        }
      })
      .filter(Boolean);

    return { data, ruIndex, enIndex, skipWords, nameWords, terms, names, slang };
  }

  // Reference data is split into parts below 5 MB: the Firefox add-on
  // validator refuses to parse larger non-binary files.
  async function fetchJsonParts(names) {
    const parts = [];
    for (const name of names) {
      const response = await fetch(chrome.runtime.getURL(`data/${name}`));
      if (!response.ok) {
        throw new Error(
          tf("error.glossaryLoad", `Could not load the glossary ({status}).`, {
            status: response.status
          })
        );
      }
      parts.push(await response.json());
    }
    return parts;
  }

  async function ensureGlossary() {
    if (state.glossary) return state.glossary;
    const parts = await fetchJsonParts(["glossary-1.json", "glossary-2.json"]);
    const data = {
      meta: (parts[0] && parts[0].meta) || {},
      terms: parts.flatMap((part) => part.terms || []),
      names: parts.flatMap((part) => part.names || []),
      slang: parts.flatMap((part) => part.slang || [])
    };
    state.glossary = buildGlossaryIndex(data);
    return state.glossary;
  }

  // Words from the official 1.0–7.0 EN-RU text dump (845k rows).  If a word is
  // present there, it is considered correct: no spelling issue and no term
  // casing suggestion (common words take priority over similar terms).
  async function ensureValidWords() {
    if (state.validWords) return state.validWords;
    try {
      const parts = await fetchJsonParts(["ru_words-1.json", "ru_words-2.json"]);
      const all = parts.flatMap((part) => part.all || []);
      const lowercase = parts.flatMap((part) => part.lowercase || []);
      state.validWords = {
        all: new Set(all.map((word) => normaliseWord(word))),
        lowercase: new Set(lowercase.map((word) => normaliseWord(word)))
      };
    } catch (_) {
      state.validWords = { all: new Set(), lowercase: new Set() };
    }
    return state.validWords;
  }

  // ------------------------------------------------------------------ //
  // Page adapters
  // ------------------------------------------------------------------ //

  function isGoogleDocsPage(url = location.href) {
    return /^https:\/\/docs\.google\.com\/document\//.test(url);
  }

  function isWikiPage(url = location.href) {
    return /^https:\/\/wiki\.hoyolab\.com\//.test(url);
  }

  function isSupportedPage(url = location.href) {
    return isWikiPage(url) || isGoogleDocsPage(url);
  }

  function isAuditPage() {
    return /\/audit\//i.test(location.pathname);
  }

  // On a moderation audit page the article itself is rendered inside the
  // same-origin audit iframe.  Grammar checking must read that document.
  function auditFrame() {
    return (
      document.querySelector("#auditContentIframe") ||
      document.querySelector("iframe[src*='/entry/']") ||
      null
    );
  }

  function contentDocument() {
    if (!isAuditPage()) return document;
    try {
      const frame = auditFrame();
      return (frame && frame.contentDocument) || document;
    } catch (_) {
      return document;
    }
  }

  function contentWindow() {
    return contentDocument().defaultView || window;
  }

  const HIGHLIGHT_STYLE = `
    ::highlight(hwgc-error) {
      background-color: rgba(255, 76, 76, 0.26);
      text-decoration: underline wavy #ff4c4c;
      text-decoration-thickness: 1.5px;
      text-underline-offset: 2px;
    }
    ::highlight(hwgc-warning) {
      background-color: rgba(125, 147, 245, 0.28);
      text-decoration: underline wavy #6d82ed;
      text-decoration-thickness: 1.5px;
      text-underline-offset: 2px;
    }
    ::highlight(hwgc-info) {
      background-color: rgba(90, 167, 255, 0.2);
      text-decoration: underline dotted #4a9eff;
      text-decoration-thickness: 1.5px;
      text-underline-offset: 2px;
    }
    ::highlight(hwgc-active) {
      background-color: rgba(132, 160, 254, 0.5);
      color: #111827;
      text-decoration: underline solid #6d82ed;
      text-decoration-thickness: 2px;
      text-underline-offset: 2px;
    }
  `;

  function ensureAuditHighlightStyles() {
    const doc = contentDocument();
    if (!doc || doc === document) return;
    if (doc.getElementById("hwgc-highlight-style")) return;
    const style = doc.createElement("style");
    style.id = "hwgc-highlight-style";
    style.textContent = HIGHLIGHT_STYLE;
    (doc.head || doc.documentElement).appendChild(style);
  }

  function googleDocId() {
    const match = location.pathname.match(
      /\/document\/(?:u\/\d+\/)?d\/(?:e\/)?([A-Za-z0-9_-]+)/
    );
    if (match) return match[1];
    for (const frame of document.querySelectorAll("iframe")) {
      const frameMatch = String(frame.src || "").match(
        /\/document\/(?:u\/\d+\/)?d\/(?:e\/)?([A-Za-z0-9_-]+)/
      );
      if (frameMatch) return frameMatch[1];
    }
    return null;
  }

  function makeExtractionFromText(raw, source, ignoredRanges = []) {
    const text = String(raw || "").replace(/^\uFEFF/, "");
    const normalised = normaliseText(text);
    return {
      text: normalised.text,
      map: normalised.map,
      rawText: text,
      segments: [],
      ignoredRanges,
      root: null,
      truncated: false,
      source
    };
  }

  function extractHtmlText(html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const body = parsed.body;
    if (!body) return { raw: "", ignoredRanges: [] };
    const ignoredRanges = [];
    const skipTags = new Set([
      "SCRIPT", "STYLE", "NOSCRIPT", "HEAD", "TITLE", "META", "LINK",
      "H1", "H2", "H3", "H4", "H5", "H6", "SUP", "SUB", "RP"
    ]);
    let raw = "";
    const walk = (node, ignored, grammarOnly = false) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const value = node.nodeValue;
        if (value && value.trim()) {
          const start = raw.length;
          raw += value;
          if (ignored) {
            ignoredRanges.push({ start, end: raw.length, grammarOnly });
          }
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const element = node;
      if (skipTags.has(element.tagName)) return;
      if (element.getAttribute("aria-hidden") === "true") return;
      let annotation = ignored;
      try {
        const style = parsed.defaultView ? parsed.defaultView.getComputedStyle(element) : null;
        if (
          element.matches(ANNOTATION_SELECTOR) ||
          (style && (style.verticalAlign === "super" || style.verticalAlign === "sub"))
        ) {
          annotation = true;
        }
      } catch (_) {
        if (element.matches(ANNOTATION_SELECTOR)) annotation = true;
      }
      // Ruby base is prose; the reading in <rt> must not be glued to it.
      if (element.tagName === "RT") raw += " ";
      const mce = element.matches(".et-mce");
      if (mce) raw += " ";
      const nextGrammarOnly =
        grammarOnly || element.tagName === "RT" || mce;
      const block = BLOCK_TAGS.has(element.tagName) && !mce;
      if (block) raw += "\n";
      for (const child of element.childNodes) {
        walk(child, annotation, nextGrammarOnly);
      }
      if (block) raw += "\n";
      if (mce) raw += " ";
    };
    walk(body, false);
    return { raw, ignoredRanges };
  }

  async function extractGoogleDocs() {
    const documentId = googleDocId();
    if (!documentId) {
      throw new Error(
        t(
          "error.docsId",
          "Could not detect the document ID. Open a Google Docs document (URL like docs.google.com/document/d/…/edit)."
        )
      );
    }
    // Google Docs renders pages into canvas, so the DOM does not contain the
    // text. The same-origin export endpoint returns the document using the
    // user's existing Google session.
    const accountMatch = location.pathname.match(/\/u\/(\d+)\//);
    const authuser =
      (accountMatch && accountMatch[1]) ||
      new URL(location.href).searchParams.get("authuser") ||
      "0";
    const exportBase = `https://docs.google.com/document/d/${documentId}/export?authuser=${encodeURIComponent(authuser)}`;

    // HTML export preserves headings/links/ruby, so the checker can skip them.
    try {
      const htmlResponse = await fetch(`${exportBase}&format=html`, {
        credentials: "include",
        cache: "no-store",
        redirect: "follow"
      });
      if (htmlResponse.ok) {
        const html = await htmlResponse.text();
        const loginPage = /accounts\.google\.com|identifierId|Sign in to continue/i.test(html);
        if (!loginPage && /<body[\s>]/i.test(html)) {
          const extracted = extractHtmlText(html);
          if (extracted.raw.trim()) {
            return makeExtractionFromText(
              extracted.raw,
              "gdocs-html",
              extracted.ignoredRanges
            );
          }
        }
      }
    } catch (_) {
      /* fall back to plain text */
    }

    const response = await fetch(`${exportBase}&format=txt`, {
      credentials: "include",
      cache: "no-store",
      redirect: "follow"
    });
    if (!response.ok) {
      throw new Error(
        tf(
          "error.docsHttp",
          `Google Docs returned HTTP {status}. Check access to the document or click “✎” and paste the text manually.`,
          { status: response.status }
        )
      );
    }
    const raw = await response.text();
    if (/^\s*<!doctype html/i.test(raw) || /<html[\s>]/i.test(raw.slice(0, 300))) {
      throw new Error(
        t(
          "error.docsNoText",
          "Google Docs did not return the document text. Sign in to Google or click “✎” and paste the text manually."
        )
      );
    }
    if (!raw.trim()) {
      throw new Error(t("error.docsEmpty", "The Google Docs document is empty or unavailable."));
    }
    return makeExtractionFromText(raw, "gdocs");
  }

  // ------------------------------------------------------------------ //
  // Article text extraction with DOM mapping
  // ------------------------------------------------------------------ //

  function findArticleRoot() {
    const doc = contentDocument();
    const selectors = [".genshin-entry-page", ".genshin-entry-child-page", "main", "article"];
    for (const selector of selectors) {
      const element = doc.querySelector(selector);
      if (element && (element.innerText || "").trim().length > 200) return element;
    }
    return doc.body || document.body;
  }

  function findAuthorRoots(articleRoot) {
    const roots = [];
    for (const selector of AUTHOR_SELECTORS) {
      for (const element of articleRoot.querySelectorAll(selector)) {
        if ((element.innerText || "").trim().length < 20) continue;
        if (roots.some((root) => root.contains(element))) continue;
        for (let i = roots.length - 1; i >= 0; i -= 1) {
          if (element.contains(roots[i])) roots.splice(i, 1);
        }
        roots.push(element);
      }
    }
    return roots.length ? roots : [articleRoot];
  }

  function isVisible(element) {
    if (!element || !element.isConnected) return false;
    const view = element.ownerDocument.defaultView || window;
    const style = view.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
      return false;
    }
    if (Number(style.opacity) === 0) return false;
    return element.getClientRects().length > 0 || element.offsetParent !== null;
  }

  function shouldSkipElement(element, includeTables) {
    if (!element || element.nodeType !== 1) return true;
    if (element.closest("#hwgc-root")) return true;
    // Hoyolab post cards are external link forms.  Their title, preview,
    // likes and comments are not article prose, so the checkers must not
    // inspect the text inside them.
    if (
      element.closest(
        "custom-post, .custom-post-wrapper, .custom-post-list, .custom-post-item, [class*='custom-post']"
      )
    ) {
      return true;
    }
    if (SKIP_TAGS.has(element.tagName)) return true;
    if (element.hasAttribute("hidden") || element.getAttribute("aria-hidden") === "true") return true;
    if (element.hasAttribute("inert")) return true;
    const role = element.getAttribute("role");
    if (role && /^(button|tab|menu|menuitem|navigation|tooltip|dialog|heading)$/i.test(role)) return true;
    const className = typeof element.className === "string" ? element.className : "";
    if (className && SKIP_CLASS_RE.test(className)) return true;
    if (!includeTables && element.closest("table, thead, tbody, tfoot, tr, td, th, [class*='table'], [class*='attr-']")) {
      return true;
    }
    const style = (element.ownerDocument.defaultView || window).getComputedStyle(element);
    if (style.verticalAlign === "super" || style.verticalAlign === "sub") return true;
    if (!isVisible(element)) return true;
    return false;
  }

  function isAnnotationElement(element) {
    if (!element || element.nodeType !== 1) return false;
    if (element.matches(ANNOTATION_SELECTOR)) return true;
    try {
      const style = (element.ownerDocument.defaultView || window).getComputedStyle(element);
      return style.verticalAlign === "super" || style.verticalAlign === "sub";
    } catch (_) {
      return false;
    }
  }

  function extractArticle() {
    const articleRoot = findArticleRoot();
    const roots = state.settings.onlyAuthorText ? findAuthorRoots(articleRoot) : [articleRoot];
    const rawParts = [];
    const segments = [];
    const ignoredRanges = [];
    let length = 0;
    let lastTextNode = null;
    const appendRaw = (text) => {
      if (!text) return;
      rawParts.push(text);
      length += text.length;
    };

    const appendTextNode = (node, ignored, grammarOnly = false) => {
      const value = node.nodeValue;
      if (!value || !value.trim()) return;
      const previousPart = rawParts.length ? rawParts[rawParts.length - 1] : "";
      const previousChar = previousPart ? previousPart[previousPart.length - 1] : "";
      const firstChar = value[0];
      if (
        previousChar &&
        firstChar &&
        /[A-Za-zА-Яа-яЁё0-9]/.test(previousChar) &&
        /[A-Za-zА-Яа-яЁё0-9]/.test(firstChar)
      ) {
        // The site often splits one word across inline spans
        // ("Оружие з<span>начительно…</span>").  Only add a separator when the
        // DOM really has whitespace between the two text nodes.
        let hasGap = true;
        if (lastTextNode && lastTextNode !== node) {
          try {
            const range = node.ownerDocument.createRange();
            range.setStartAfter(lastTextNode);
            range.setEndBefore(node);
            hasGap = /\s/.test(range.toString());
          } catch (_) {
            hasGap = true;
          }
        }
        if (hasGap) appendRaw(" ");
      }
      const start = length;
      appendRaw(value);
      segments.push({ node, start, end: length });
      if (ignored) {
        ignoredRanges.push({ start, end: length, grammarOnly: Boolean(grammarOnly) });
      }
      lastTextNode = node;
    };

    const walk = (node, ignored = false, grammarOnly = false) => {
      if (!node) return;
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.parentElement && shouldSkipElement(node.parentElement, state.settings.includeTables)) return;
        appendTextNode(node, ignored, grammarOnly);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const element = node;
      if (shouldSkipElement(element, state.settings.includeTables)) return;
      if (element.tagName === "BR") {
        appendRaw("\n");
        return;
      }
      // Ruby base is prose; the reading in <rt> must not be glued to it.
      if (element.tagName === "RT") appendRaw(" ");
      const annotation = ignored || isAnnotationElement(element);
      const mce = Boolean(
        element.classList && element.classList.contains("et-mce")
      );
      const nextGrammarOnly =
        grammarOnly || element.tagName === "RT" || mce;
      // The wiki wraps ruby and inline terms in inline-block DIVs inside a
      // paragraph.  They are not blocks, so do not split the sentence.
      const inlineBoundary =
        element.tagName === "RUBY" ||
        mce ||
        (element.classList &&
          element.classList.contains("custom-ruby-wrapper"));
      if (inlineBoundary) lastTextNode = null;
      const block = BLOCK_TAGS.has(element.tagName) && !inlineBoundary;
      if (block) appendRaw("\n");
      for (const child of element.childNodes) {
        walk(child, annotation, nextGrammarOnly);
      }
      if (block) appendRaw("\n");
      if (inlineBoundary) lastTextNode = null;
    };

    for (const root of roots) walk(root);

    // Module titles are part of the article text for grammar/spelling checks.
    // They can sit outside the author-only editor roots, so add any title that
    // was not captured by the main walk.
    let collected = rawParts.join(" ");
    for (const title of (articleRoot.ownerDocument || document).querySelectorAll(
      ".entry-common-module-title, .ed-module-title"
    )) {
      const titleText = (title.innerText || "").replace(/\s+/g, " ").trim();
      if (!titleText || collected.includes(titleText)) continue;
      if (!isVisible(title)) continue;
      appendRaw("\n");
      walk(title);
      appendRaw("\n");
      collected += ` ${titleText}`;
    }

    let text = rawParts.join("");
    const leading = text.length - text.trimStart().length;
    const trailing = text.length - text.trimEnd().length;
    text = text.slice(leading, text.length - trailing);

    for (const segment of segments) {
      segment.start -= leading;
      segment.end -= leading;
    }

    const visibleSegments = segments.filter(
      (segment) => segment.end > 0 && segment.start < text.length
    );
    const normalised = normaliseText(text);
    return {
      text: normalised.text,
      map: normalised.map,
      rawText: text,
      segments: visibleSegments,
      ignoredRanges,
      root: articleRoot,
      doc: articleRoot.ownerDocument || document,
      truncated: false
    };
  }

  /**
   * Collapse indentation / repeated whitespace for the checkers, while keeping
   * a map from every normalised character back to the original DOM string.
   */
  function normaliseText(raw) {
    let out = "";
    const map = [];
    let index = 0;
    while (index < raw.length) {
      const char = raw[index];
      if (/\s/.test(char)) {
        let next = index + 1;
        while (next < raw.length && /\s/.test(raw[next])) next += 1;
        const hasNewline = /[\n\r]/.test(raw.slice(index, next));
        if (hasNewline) {
          if (!out.endsWith("\n")) {
            out += "\n";
            map.push(index);
          }
        } else if (out.length && !out.endsWith(" ")) {
          out += " ";
          map.push(index);
        }
        index = next;
      } else {
        out += char;
        map.push(index);
        index += 1;
      }
    }
    const leading = out.length - out.trimStart().length;
    const trailing = out.length - out.trimEnd().length;
    if (leading || trailing) {
      out = out.slice(leading, out.length - trailing);
      map.splice(0, leading);
      if (trailing) map.splice(map.length - trailing, trailing);
    }
    return { text: out, map };
  }

  function findSegment(extraction, offset, preferPrevious) {
    const segments = extraction.segments;
    if (!segments.length) return null;
    let low = 0;
    let high = segments.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const segment = segments[mid];
      if (offset < segment.start) high = mid - 1;
      else if (offset >= segment.end) low = mid + 1;
      else return { segment, offset };
    }
    const index = Math.min(Math.max(preferPrevious ? low - 1 : low, 0), segments.length - 1);
    const segment = segments[index];
    return {
      segment,
      offset: Math.min(Math.max(offset - segment.start, 0), segment.end - segment.start)
    };
  }

  function rangeFor(extraction, start, end) {
    if (!extraction || end <= start) return null;
    const map = extraction.map || [];
    const clampIndex = (value) => Math.min(Math.max(value, 0), Math.max(0, map.length - 1));
    const rawStart = map.length ? map[clampIndex(start)] : start;
    const rawEnd = map.length ? map[clampIndex(end - 1)] + 1 : end;
    const startPoint = findSegment(extraction, rawStart, false);
    const endPoint = findSegment(extraction, Math.max(rawStart + 1, rawEnd - 1), true);
    if (!startPoint || !endPoint) return null;
    try {
      const range = (extraction.doc || document).createRange();
      range.setStart(
        startPoint.segment.node,
        Math.min(startPoint.offset, startPoint.segment.node.nodeValue.length)
      );
      range.setEnd(
        endPoint.segment.node,
        Math.max(0, Math.min(endPoint.offset + 1, endPoint.segment.node.nodeValue.length))
      );
      return range;
    } catch (_) {
      return null;
    }
  }

  // ------------------------------------------------------------------ //
  // Language detection
  // ------------------------------------------------------------------ //

  function resolveLanguage(text) {
    const selected = state.settings.language;
    if (selected === "ru" || selected === "en") return selected;
    try {
      const params = new URL(location.href).searchParams;
      const urlLang =
        params.get("lang") || params.get("audit_lang") || "";
      if (/^ru/i.test(urlLang)) return "ru";
      if (/^en/i.test(urlLang)) return "en";
    } catch (_) {
      /* ignore */
    }
    const htmlLang = (document.documentElement.lang || "").toLowerCase();
    if (htmlLang.startsWith("ru")) return "ru";
    if (htmlLang.startsWith("en")) return "en";
    const cyrillic = (text.match(/[А-Яа-яЁё]/g) || []).length;
    const latin = (text.match(/[A-Za-z]/g) || []).length;
    if (!cyrillic && !latin) return "ru";
    return cyrillic >= Math.max(15, latin * 0.22) ? "ru" : "en";
  }

  // English wiki text uses straight quotes.  Curly apostrophes and quotation
  // marks are a formatting mistake there, but normal typography in Russian.
  function hasTypographicQuotes(text) {
    return /[\u2018\u2019\u201C\u201D]/.test(String(text || ""));
  }

  // ------------------------------------------------------------------ //
  // Terminology checking
  // ------------------------------------------------------------------ //

  function matchesWordSequence(tokens, index, words) {
    if (index + words.length > tokens.length) return false;
    for (let i = 0; i < words.length; i += 1) {
      if (tokens[index + i].lower !== words[i]) return false;
    }
    return true;
  }

  function nearbyTranslation(text, start, end, item) {
    const slice = text.slice(Math.max(0, start - 180), Math.min(text.length, end + 180));
    const lower = slice.toLowerCase().replace(/ё/g, "е");
    for (const variant of item.ru || []) {
      const needle = String(variant).toLowerCase().replace(/ё/g, "е");
      if (needle && lower.includes(needle)) return true;
    }
    const ruTokens = tokenize(slice, "ru");
    const firstWords = new Set();
    for (const variant of item.ru || []) {
      const words = wordsOfForm(variant);
      if (words[0] && words[0].length >= 4) firstWords.add(words[0]);
    }
    return ruTokens.some((token) => firstWords.has(token.lower));
  }

  function caseMatchesPattern(matchedWords, patterns, checkFirst) {
    if (!patterns || !patterns.length) return true;
    const actual = matchedWords.map(
      (word) => word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()
    );
    return patterns.some((pattern) => {
      if (pattern.length !== actual.length) return false;
      for (let i = 0; i < pattern.length; i += 1) {
        if (i === 0 && !checkFirst) continue;
        if (pattern[i] !== actual[i]) return false;
      }
      return true;
    });
  }

  function makeIssue(source, severity, message, offset, length, extra = {}) {
    return {
      id: `${source}-${offset}-${length}-${extra.ruleId || ""}-${hashText(message).slice(0, 6)}`,
      source,
      severity,
      message,
      offset,
      length,
      replacements: extra.replacements || [],
      shortMessage: extra.shortMessage || "",
      ruleId: extra.ruleId || "",
      term: extra.term || null
    };
  }

  function isUserAllowed(text) {
    const phrase = normalisePhrase(text);
    if (!phrase) return false;
    if (state.userPhrases.has(phrase)) return true;
    return state.userWords.has(normaliseWord(text));
  }

  function checkTerms(text, language) {
    if (!state.settings.terms || !state.glossary) return [];
    const glossary = state.glossary;
    const issues = [];
    const seen = new Set();

    if (language === "ru" && state.settings.termCasing) {
      const ruTokens = tokenize(text, "ru");
      for (let i = 0; i < ruTokens.length; i += 1) {
        const bucket = glossary.ruIndex.get(ruTokens[i].lower);
        if (!bucket) continue;
        for (const entry of bucket) {
          if (!matchesWordSequence(ruTokens, i, entry.words)) continue;
          if (entry.kind !== "term") continue;
          if (entry.generated) continue;
          // A common word that occurs in the official texts must not be
          // "corrected" to a similar term ("в снежном лесу" → «Снежная»).
          if (
            state.validWords &&
            entry.words.length === 1 &&
            state.validWords.lowercase.has(ruTokens[i].lower)
          ) {
            continue;
          }
          const last = ruTokens[i + entry.words.length - 1];
          const start = ruTokens[i].start;
          const end = last.end;
          const key = `ru-case-${entry.item.id}-${start}-${end}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const matchedWords = ruTokens.slice(i, i + entry.words.length).map((token) => token.word);
          const proper = ["location", "faction", "element", "lore", "name"].includes(entry.item.type);
          if (caseMatchesPattern(matchedWords, entry.casePatterns, proper)) continue;
          const canonical = entry.canonical || (entry.item.ru && entry.item.ru[0]) || "";
          const current = text.slice(start, end);
          if (current === canonical) continue;
          if (isUserAllowed(current)) continue;
          issues.push(
            makeIssue("term", "info", tf("term.casing", `Term styling: “{current}” → “{canonical}”.`, {
              current,
              canonical
            }), start, end - start, {
              ruleId: "TERM_CASING",
              replacements: canonical ? [canonical] : [],
              term: entry.item
            })
          );
        }
      }
    }

    if (language === "ru" && state.settings.termEnglish) {
      const enTokens = tokenize(text, "en");
      for (let i = 0; i < enTokens.length; i += 1) {
        const bucket = glossary.enIndex.get(enTokens[i].lower);
        if (!bucket) continue;
        for (const entry of bucket) {
          if (!matchesWordSequence(enTokens, i, entry.words)) continue;
          const last = enTokens[i + entry.words.length - 1];
          const start = enTokens[i].start;
          const end = last.end;
          const key = `ru-en-${entry.item.id}-${start}-${end}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const words = enTokens.slice(i, i + entry.words.length).map((token) => token.lower);
          if (words.every((word) => LATIN_ALLOW.has(word))) continue;
          if (isInsideBrackets(text, start, end)) continue;
          if (nearbyTranslation(text, start, end, entry.item)) continue;
          const canonical = (entry.item.ru && entry.item.ru[0]) || "";
          const english = text.slice(start, end);
          if (isBuiltinAllowed(english)) continue;
          if (isUserAllowed(english)) continue;
          issues.push(
            makeIssue(
              "term",
              entry.kind === "name" ? "info" : "warning",
              tf(
                "term.untranslated",
                `English term “{english}” is not translated. Official: “{canonical}”.`,
                { english, canonical }
              ),
              start,
              end - start,
              { ruleId: "TERM_UNTRANSLATED", replacements: canonical ? [canonical] : [], term: entry.item }
            )
          );
        }
      }
    }

    if (language === "en" && state.settings.termCasing) {
      const enTokens = tokenize(text, "en");
      for (let i = 0; i < enTokens.length; i += 1) {
        const bucket = glossary.enIndex.get(enTokens[i].lower);
        if (!bucket) continue;
        for (const entry of bucket) {
          if (!matchesWordSequence(enTokens, i, entry.words)) continue;
          if (entry.kind !== "term") continue;
          if (
            entry.words.length === 1 &&
            ["character", "equipment", "system", "combat", "reaction", "stat", "progression", "quest", "world"].includes(
              entry.item.type
            )
          ) {
            continue;
          }
          const last = enTokens[i + entry.words.length - 1];
          const start = enTokens[i].start;
          const end = last.end;
          const key = `en-case-${entry.item.id}-${start}-${end}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const current = text.slice(start, end);
          if (current === current.toUpperCase() && current.length > 2) continue;
          if (isBuiltinAllowed(current)) continue;
          if (isUserAllowed(current)) continue;
          const canonicalVariants = entry.item.en || [];
          if (canonicalVariants.some((variant) => variant === current)) continue;
          if (isSentenceStart(text, start)) continue;
          const canonical = canonicalVariants[0] || "";
          if (!canonical || current === canonical) continue;
          if (current.toLowerCase() === canonical.toLowerCase()) {
            issues.push(
              makeIssue("term", "info", tf("term.casingEn", `Term spelling: “{current}” → “{canonical}”.`, {
                current,
                canonical
              }), start, end - start, {
                ruleId: "TERM_CASING_EN",
                replacements: [canonical],
                term: entry.item
              })
            );
          }
        }
      }
    }

    if (language === "ru" && state.settings.termSlang) {
      for (const slang of glossary.slang) {
        slang.re.lastIndex = 0;
        let match;
        while ((match = slang.re.exec(text))) {
          const start = match.index;
          const end = start + match[0].length;
          const key = `slang-${start}-${end}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (isUserAllowed(match[0])) continue;
          issues.push(
            makeIssue(
              "term",
              "info",
              tf("term.slang", `Colloquial expression “{word}”. {message}`, {
                word: match[0],
                message: slang.message
              }),
              start,
              end - start,
              { ruleId: "TERM_SLANG", replacements: [slang.suggestion], term: { slang: true } }
            )
          );
        }
      }
    }

    return issues;
  }

  // ------------------------------------------------------------------ //
  // Spelling (Hunspell via nspell)
  // ------------------------------------------------------------------ //

  async function ensureSpell(language) {
    const dict = language === "ru" ? "ru_RU" : "en_US";
    if (state.spell[language]) return state.spell[language];
    if (typeof globalThis.nspell !== "function") {
      throw new Error(t("error.spellModule", "The Hunspell module did not load."));
    }
    state.loadingDict = true;
    try {
      const base = chrome.runtime.getURL(`data/dictionaries/${dict}`);
      // Opera's store rejects unknown file types such as .aff/.dic, so the
      // Opera and Yandex packages ship them as .aff.txt/.dic.txt.  Try the
      // regular name first, then the .txt form.
      const loadDictionary = async (ext) => {
        let status = 0;
        let lastError = null;
        for (const suffix of [`${ext}`, `${ext}.txt`]) {
          try {
            const response = await fetch(`${base}.${suffix}`);
            status = response.status;
            if (response.ok) return response.text();
          } catch (error) {
            lastError = error;
          }
        }
        throw new Error(
          tf("error.dictionary", `dictionary {dict}.{ext}: HTTP {status}`, {
            dict,
            ext,
            status: lastError ? `${status} (${lastError.message})` : status
          })
        );
      };
      const [aff, dic] = await Promise.all([
        loadDictionary("aff"),
        loadDictionary("dic")
      ]);
      state.spell[language] = globalThis.nspell(aff, dic);
      return state.spell[language];
    } finally {
      state.loadingDict = false;
    }
  }

  function ignoredWords() {
    return new Set(
      String(state.settings.ignoredWords || "")
        .split(/[\s,;]+/)
        .map((word) => normaliseWord(word))
        .filter(Boolean)
    );
  }

  async function checkSpelling(text, language) {
    if (!state.settings.spelling) return [];
    const spell = await ensureSpell(language);
    const ignored = ignoredWords();
    const skipWords = state.glossary ? state.glossary.skipWords : new Set();
    const nameWords = state.glossary ? state.glossary.nameWords : new Set();
    const issues = [];
    const tokens = tokenize(text, language);
    const urlRanges = [];
    const urlRe = /\b(?:https?:\/\/|www\.)\S+|\b[\w.+-]+@[\w.-]+\.\w+/gi;
    let urlMatch;
    while ((urlMatch = urlRe.exec(text))) {
      urlRanges.push([urlMatch.index, urlMatch.index + urlMatch[0].length]);
    }
    const isInsideUrl = (offset) =>
      urlRanges.some(([start, end]) => offset >= start && offset < end);
    const limit = Math.min(tokens.length, 22000);
    // A capitalised word that also appears capitalised mid-sentence is a
    // proper name, not a sentence-start typo.  This keeps names like "Thoth"
    // from being flagged when the sentence happens to start with them.
    const capitalisedElsewhere = new Set();
    for (const item of tokens) {
      const first = item.word[0];
      if (
        first &&
        first === first.toUpperCase() &&
        first !== first.toLowerCase() &&
        !isSentenceStart(text, item.start)
      ) {
        capitalisedElsewhere.add(item.lower);
      }
    }

    for (let i = 0; i < limit; i += 1) {
      const token = tokens[i];
      const raw = token.word;
      if (raw.length < 3) continue;
      if (/[0-9]/.test(raw)) continue;
      if (isInsideUrl(token.start)) continue;
      if (/https?|www/i.test(raw)) continue;
      if (/['’]/.test(raw)) continue;
      if (/[a-z][A-Z]/.test(raw)) continue;
      if (text[token.start - 1] === "—" || text[token.end] === "—") continue;
      if (text[token.end] === "." && raw.length <= 8) continue;
      if (ignored.has(token.lower)) continue;
      if (state.validWords && state.validWords.all.has(token.lower)) continue;
      if (
        skipWords.has(token.lower) ||
        nameWords.has(token.lower) ||
        EXTRA_SKIP_NORMALISED.has(token.lower) ||
        state.userWords.has(token.lower)
      ) {
        continue;
      }

      const isAllCaps = raw === raw.toUpperCase() && raw.length <= 6;
      if (isAllCaps) continue;
      const first = raw[0];
      const isCapitalised = first === first.toUpperCase() && first !== first.toLowerCase();
      if (language === "ru") {
        // Proper names and headings are extremely common in Genshin articles;
        // do not turn them into spelling errors.  CamelCase/compound names
        // such as «аль-Ахмар» are caught by the second check.
        if (isCapitalised) continue;
        if (/[А-ЯЁ]/.test(raw.slice(1))) continue;
      } else if (isCapitalised && !isSentenceStart(text, token.start)) {
        continue;
      } else if (isCapitalised && capitalisedElsewhere.has(token.lower)) {
        continue;
      }
      if (spell.correct(raw)) continue;

      const parts = raw.split(/[-'’]/).filter((part) => part.length >= 2);
      const partsToCheck = parts.length ? parts : [raw];
      if (!partsToCheck.some((part) => !spell.correct(part))) continue;

      const suggestions = spell.suggest(raw).slice(0, 3);
      if (!suggestions.length && isCapitalised) continue;
      issues.push(
        makeIssue(
          "spelling",
          "warning",
          suggestions.length
            ? tf("spell.typoSuggest", `Possible typo: “{word}” → {suggestions}.`, {
                word: raw,
                suggestions: suggestions.join(", ")
              })
            : tf("spell.typo", `Possible typo: “{word}”.`, { word: raw }),
          token.start,
          token.end - token.start,
          { ruleId: "HUNSPELL", replacements: suggestions }
        )
      );
      if (issues.length >= 250) break;
    }
    return issues;
  }

  // ------------------------------------------------------------------ //
  // LanguageTool result mapping
  // ------------------------------------------------------------------ //

  function isParagraphEndPunctuationRule(ruleId, message, shortMessage) {
    if (/^PUNCTUATION_PARAGRAPH_END2?$/i.test(ruleId)) return true;
    const description = `${message || ""} ${shortMessage || ""}`.toLowerCase();
    return (
      /(punctuation|period|full stop).*(end of|paragraph)/i.test(description) ||
      /(end of|paragraph).*(punctuation|period|full stop)/i.test(description) ||
      /знак[а-яё]*\s+препинания.*(конц|абзац)/i.test(description) ||
      /(конц|абзац).*знак[а-яё]*\s+препинания/i.test(description)
    );
  }

  // Table cells, module titles and similar labels are often a word or a short
  // phrase.  A missing final period there is not a sentence error.
  function isHeadingElement(element) {
    if (!element || !element.closest) return false;
    return Boolean(
      element.closest(
        "h1, h2, h3, h4, h5, h6, summary, label, button, " +
          "[role='heading'], .entry-common-module-title, .ed-module-title, " +
          ".ed-module-header-child-title"
      )
    );
  }

  function isTableCellElement(element) {
    if (!element || !element.closest) return false;
    if (
      element.closest(
        "td, th, [role='columnheader'], [role='rowheader']"
      )
    ) {
      return true;
    }
    const table = element.closest(
      "[class*='table'], [class*='Table'], [class*='cell'], [class*='Cell']"
    );
    return Boolean(table && !element.closest("p"));
  }

  function isStandaloneLabelText(value) {
    const text = String(value || "").trim();
    if (!text) return true;
    if (/[.!?…:;]$/.test(text)) return false;
    const words = text.match(/[\p{L}\p{N}]+/gu) || [];
    if (!words.length) return true;
    // A short line is a heading, a table cell or a label, not a sentence.
    if (words.length <= 5) return true;
    const tokens = text.split(/\s+/).filter(Boolean);
    const capitalised = tokens.filter((token) => /^\p{Lu}/u.test(token)).length;
    if (tokens.length >= 2 && capitalised / tokens.length >= 0.7) return true;
    return false;
  }

  function shouldIgnoreParagraphEnd(match, text, offsetBase) {
    if (!isParagraphEndPunctuationRule(match.rule && match.rule.id, match.message, match.shortMessage)) {
      return false;
    }
    const absolute = (offsetBase || 0) + match.offset;
    const lineStart = text.lastIndexOf("\n", match.offset - 1) + 1;
    const lineEnd = text.indexOf("\n", match.offset);
    const line = text.slice(
      lineStart,
      lineEnd < 0 ? text.length : lineEnd
    );
    const extraction = state.extraction;
    if (extraction && extraction.segments && extraction.segments.length) {
      const map = extraction.map || [];
      const raw = map.length
        ? map[Math.min(Math.max(absolute, 0), map.length - 1)]
        : absolute;
      const found = findSegment(extraction, raw, true);
      if (found && found.segment && found.segment.node) {
        const element = found.segment.node.parentElement;
        // Headings and labels never take a final period.  A table cell keeps
        // the sentence/label check: a real sentence there is still reported.
        if (isHeadingElement(element)) return true;
        if (isTableCellElement(element)) return isStandaloneLabelText(line);
      }
    }
    return isStandaloneLabelText(line);
  }

  function mapLanguageTool(matches, text, offsetBase = 0) {
    const issues = [];

    const isRussianDashRule = (ruleId, message, shortMessage) => {
      if (state.lastLanguage !== "ru") return false;
      if (/(tire|dash|hyphen|mdash|ndash)/i.test(ruleId)) return true;
      const description = `${message || ""} ${shortMessage || ""}`.toLowerCase();
      return (
        description.includes("тире") ||
        description.includes("дефис") ||
        description.includes("чёрточк") ||
        description.includes("черточк")
      );
    };

    const isEllipsisRule = (ruleId, message, shortMessage, matchedText, replacements) => {
      if (/ellipsis/i.test(ruleId)) return true;
      const description = `${message || ""} ${shortMessage || ""}`.toLowerCase();
      if (
        description.includes("многоточ") ||
        description.includes("троеточи") ||
        description.includes("ellipsis") ||
        description.includes("three dots") ||
        description.includes("three periods")
      ) {
        return true;
      }
      // "..." -> "…" suggestions are style-only; the user asked to ignore them.
      if (
        /^\.{2,}$/.test(matchedText || "") &&
        (replacements || []).some((replacement) => String(replacement.value || "").includes("…"))
      ) {
        return true;
      }
      return false;
    };

    for (let index = 0; index < matches.length; index += 1) {
      const match = matches[index];
      if (!match || !Number.isFinite(match.offset) || !Number.isFinite(match.length)) continue;
      if (match.length <= 0) continue;
      const issueType = (match.rule && match.rule.issueType) || "grammar";
      const ruleId = (match.rule && match.rule.id) || "";

      // The user asked to ignore every Russian rule about dashes/hyphens.
      if (isRussianDashRule(ruleId, match.message, match.shortMessage)) continue;

      // "..." instead of "…" is a style preference; ignore it in all languages.
      if (
        isEllipsisRule(
          ruleId,
          match.message,
          match.shortMessage,
          text.slice(match.offset, match.offset + match.length),
          match.replacements
        )
      ) {
        continue;
      }

      // Preposition rules often try to decline proper names («от Набу»,
      // «к Электро»). Skip them when the matched phrase contains a proper name.
      if (/^PREP_/i.test(ruleId)) {
        const matchedText = text.slice(match.offset, match.offset + match.length);
        const words = matchedText.split(/\s+/).filter(Boolean);
        const hasProperName =
          words.some((word, index) => index > 0 && /^[А-ЯЁA-Z]/.test(word)) ||
          /[а-яё][А-ЯЁ]/.test(matchedText);
        if (hasProperName) continue;
      }

      // A missing final period is valid for headings, table cells and short
      // labels.  Check the DOM context (or the line itself for copied text)
      // before reporting it as a sentence error.
      if (shouldIgnoreParagraphEnd(match, text, offsetBase)) continue;

      // Hunspell handles spelling with the article glossary and proper-name
      // exclusions; LanguageTool's dictionary flags too many Genshin names.
      if (state.settings.spelling && issueType === "misspelling") continue;
      if (state.settings.spelling && /^MORFOLOGIK_RULE/i.test(ruleId)) continue;
      if (/^WHITESPACE_RULE$/i.test(ruleId)) continue;

      // LanguageTool treats a line break before a quotation as a missing
      // space after the previous sentence.  A newline is already a valid
      // sentence boundary, so do not report SENTENCE_WHITESPACE there.
      if (/^SENTENCE_WHITESPACE$/i.test(ruleId)) {
        const before = text.slice(Math.max(0, match.offset - 48), match.offset);
        const matched = text.slice(match.offset, match.offset + match.length);
        if (/[\n\r]/.test(matched)) continue;
        if (/[\n\r]\s*$/.test(before)) continue;
        if (/[\n\r][^\n\r]*[«„"']\s*[.…]*$/.test(before)) continue;
      }

      // Headings and table cells look like sentence starts to LanguageTool.
      if (
        /^(UPPERCASE_SENTENCE_START|DotOrCase|O_P_padeg|ROST|TIRE|EN_QUOTES|EN_UNPAIRED_QUOTES|EN_ELLIPSIS|MISSING_COMMA_AFTER_YEAR|DASH_RULE|STARS_AND_STEPS|WANNA|EN_DATE_WEEKDAY_CURRENTYEAR|AGREEMENT_SENT_START|EN_REPEATEDWORDS_INTERESTING)$/i.test(
          ruleId
        )
      ) {
        continue;
      }

      if (/^ENGLISH_WORD_REPEAT_RULE$/i.test(ruleId)) {
        const matched = text.slice(match.offset, match.offset + match.length);
        if (/\d/.test(matched)) continue;
      }

      if (/^O_P_padeg$/i.test(ruleId)) {
        const before = text.slice(Math.max(0, match.offset - 32), match.offset);
        if (/\b[А-Яа-яЁё]{2,8}\.\s*$/i.test(before)) continue;
      }

      if (/^COMMA_PARENTHESIS_WHITESPACE$/i.test(ruleId)) {
        const matched = text.slice(match.offset, match.offset + match.length);
        if (/[\n\r]/.test(matched)) continue;
      }

      if (/^WORD_REPEAT_RULE$/i.test(ruleId)) {
        const matched = text.slice(match.offset, match.offset + match.length).trim();
        const words = matched.split(/\s+/).filter(Boolean);
        if (words.length === 2 && words[0][0] === words[0][0].toUpperCase()) continue;
      }

      let severity = "warning";
      if (issueType === "misspelling" || issueType === "grammar") severity = "error";
      else if (issueType === "style" || issueType === "register") severity = "info";
      const replacements = (match.replacements || [])
        .slice(0, 4)
        .map((replacement) => replacement.value)
        .filter((value) => value != null);
      issues.push(
        makeIssue(
          issueType === "misspelling" ? "spelling" : "grammar",
          severity,
          match.message || t("grammar.remark", "LanguageTool remark"),
          match.offset,
          match.length,
          { ruleId, shortMessage: match.shortMessage || "", replacements }
        )
      );
    }
    return issues;
  }

  // ------------------------------------------------------------------ //
  // Deduplication / sorting
  // ------------------------------------------------------------------ //

  function overlaps(a, b) {
    return a.offset < b.offset + b.length && b.offset < a.offset + a.length;
  }

  function dedupeIssues(issues) {
    const sorted = issues
      .filter((issue) => issue.length > 0)
      .sort((a, b) => {
        const byOffset = a.offset - b.offset;
        if (byOffset) return byOffset;
        const byLength = b.length - a.length;
        if (byLength) return byLength;
        return SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
      });

    const result = [];
    const termIssues = sorted.filter((issue) => issue.source === "term");
    const contained = new Set();
    for (const small of termIssues) {
      for (const big of termIssues) {
        if (small === big) continue;
        if (
          big.length > small.length &&
          big.offset <= small.offset &&
          big.offset + big.length >= small.offset + small.length
        ) {
          contained.add(small.id);
        }
      }
    }

    for (const issue of sorted) {
      if (contained.has(issue.id)) continue;
      const duplicateIndex = result.findIndex(
        (existing) =>
          existing.offset === issue.offset &&
          existing.length === issue.length &&
          existing.source !== issue.source
      );
      if (duplicateIndex !== -1) {
        const existing = result[duplicateIndex];
        if ((SOURCE_PRIORITY[issue.source] || 0) > (SOURCE_PRIORITY[existing.source] || 0)) {
          result[duplicateIndex] = issue;
        }
        continue;
      }

      const overlapping = result.find((existing) => overlaps(existing, issue));
      if (overlapping) {
        if (issue.source === "spelling" && (overlapping.source === "grammar" || overlapping.source === "term")) {
          continue;
        }
        if (overlapping.source === "spelling" && (issue.source === "grammar" || issue.source === "term")) {
          result.splice(result.indexOf(overlapping), 1);
        }
      }
      result.push(issue);
      if (result.length >= 400) break;
    }
    return result;
  }

  // Repeated spelling suggestions for the same word are shown once with a
  // counter instead of flooding the panel with identical cards.
  function collapseRepeatedSpelling(issues) {
    const result = [];
    const seen = new Map();
    for (const issue of issues) {
      if (issue.source !== "spelling") {
        result.push(issue);
        continue;
      }
      const key = `${issue.message}|${issue.length}`;
      const existing = seen.get(key);
      if (existing) {
        existing.count = (existing.count || 1) + 1;
        continue;
      }
      issue.count = 1;
      seen.set(key, issue);
      result.push(issue);
    }
    return result;
  }

  function isIgnoredIssue(issue) {
    const extraction = state.extraction;
    if (!extraction || !extraction.ignoredRanges || !extraction.ignoredRanges.length) {
      return false;
    }
    const map = extraction.map || [];
    if (!map.length) return false;
    const startIndex = Math.min(Math.max(issue.offset, 0), map.length - 1);
    const endIndex = Math.min(
      Math.max(issue.offset + issue.length - 1, 0),
      map.length - 1
    );
    const rawStart = map[startIndex];
    const rawEnd = map[endIndex] + 1;
    return extraction.ignoredRanges.some(
      (range) =>
        rawStart < range.end &&
        rawEnd > range.start &&
        // Ruby readings are excluded from grammar but still spell-checked.
        !(
          range.grammarOnly &&
          (issue.type === "spelling" || issue.source === "spelling")
        )
    );
  }

  // ------------------------------------------------------------------ //
  // Panel
  // ------------------------------------------------------------------ //

  function panelStyles() {
    return `
      :host { all: initial; }
      * { box-sizing: border-box; }
      .hwgc-panel {
        position: fixed;
        top: 16px;
        right: 16px;
        width: 398px;
        min-width: 300px;
        min-height: 200px;
        max-width: calc(100vw - 24px);
        max-height: calc(100vh - 32px);
        resize: both;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        z-index: 2147483647;
        color: #e9eef8;
        background: linear-gradient(160deg, #121a2b 0%, #0c1220 55%, #111827 100%);
        border: 1px solid rgba(109, 130, 237, 0.32);
        border-radius: 16px;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
        font-size: 13px;
        line-height: 1.45;
      }
      .hwgc-panel[hidden] { display: none; }
      .hwgc-head { cursor: grab; user-select: none; touch-action: none; }
      .hwgc-panel.hwgc-dragging .hwgc-head { cursor: grabbing; }
      .hwgc-panel.hwgc-dragging { transition: none !important; }
      .hwgc-head {
        display: flex; align-items: center; justify-content: flex-start; gap: 6px;
        padding: 6px 10px 5px;
        background: linear-gradient(90deg, rgba(109, 130, 237, 0.16), rgba(109, 130, 237, 0.03));
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .hwgc-brand { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; }
      .hwgc-brand-logo { height: 16px; width: auto; display: block; flex: 0 0 auto; }
      .hwgc-logo {
        width: 20px; height: 20px; flex: 0 0 20px;
        display: grid; place-items: center; border-radius: 5px;
        color: #121a2b; background: linear-gradient(135deg, #a9beff, #6d82ed);
        font-weight: 800; font-size: 11px;
        box-shadow: 0 2px 8px rgba(109, 130, 237, 0.22);
      }
      .hwgc-title { font-size: 12px; font-weight: 700; letter-spacing: 0.2px; white-space: nowrap; }
      .hwgc-sub { font-size: 9px; color: #91a0ba; margin-top: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 250px; }
      .hwgc-icon-btn {
        appearance: none; border: 0; cursor: pointer;
        width: 22px; height: 22px; border-radius: 5px;
        color: #c8d2e4; background: rgba(255, 255, 255, 0.06);
        font-size: 13px; line-height: 1;
      }
      .hwgc-icon-btn:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
      .hwgc-views { display: flex; gap: 3px; padding: 5px 10px 0; }
      .hwgc-view {
        appearance: none; border: 0; cursor: pointer; flex: 1; padding: 3px 7px; border-radius: 5px;
        color: #93a1b8; background: rgba(255, 255, 255, 0.045); font-size: 10px; font-weight: 600;
      }
      .hwgc-view:hover { color: #dce5f3; background: rgba(255, 255, 255, 0.08); }
      .hwgc-view.active { color: #1a2130; background: #6d82ed; }
      .hwgc-check-view { display: flex; flex-direction: column; flex: 1; min-height: 0; }
      .hwgc-check-view[hidden], .hwgc-reward[hidden] { display: none; }
      .hwgc-reward { display: flex; flex-direction: column; flex: 1; min-height: 0; }
      .hwgc-toolbar { display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-bottom: 1px solid rgba(255, 255, 255, 0.07); }
      .hwgc-select {
        appearance: none; flex: 0 0 92px; padding: 7px 24px 7px 9px; border-radius: 8px;
        color: #e9eef8; background: #1b2539; border: 1px solid rgba(255, 255, 255, 0.12); font-size: 12px;
      }
      .hwgc-primary {
        appearance: none; border: 0; cursor: pointer; flex: 1; padding: 8px 12px; border-radius: 8px;
        color: #1a2130; font-weight: 700; font-size: 12.5px;
        background: linear-gradient(135deg, #9db4ff, #6d82ed);
        box-shadow: 0 3px 12px rgba(109, 130, 237, 0.18);
      }
      .hwgc-primary:hover { filter: brightness(1.05); }
      .hwgc-primary:disabled { opacity: 0.92; cursor: progress; }
      .hwgc-secondary {
        appearance: none; cursor: pointer; padding: 8px 10px; border-radius: 8px;
        color: #cfd8e8; background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.1); font-size: 12px;
      }
      .hwgc-secondary:hover { background: rgba(255, 255, 255, 0.11); }
      .hwgc-summary { display: flex; gap: 6px; flex-wrap: wrap; padding: 10px 14px 4px; }
      .hwgc-chip {
        display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 999px;
        font-size: 11px; color: #c9d3e4; background: rgba(255, 255, 255, 0.055);
        border: 1px solid rgba(255, 255, 255, 0.07); white-space: nowrap;
      }
      .hwgc-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
      .hwgc-dot.error { background: #ff5c5c; }
      .hwgc-dot.warning { background: #7d93f5; }
      .hwgc-dot.info { background: #5aa7ff; }
      .hwgc-tabs { display: flex; gap: 4px; padding: 8px 14px; border-bottom: 1px solid rgba(255, 255, 255, 0.07); overflow-x: auto; scrollbar-width: none; }
      .hwgc-tabs::-webkit-scrollbar { display: none; }
      .hwgc-tab {
        appearance: none; border: 0; cursor: pointer; padding: 5px 9px; border-radius: 7px;
        color: #93a1b8; background: transparent; font-size: 11.5px; white-space: nowrap;
      }
      .hwgc-tab:hover { color: #dce5f3; background: rgba(255, 255, 255, 0.05); }
      .hwgc-tab.active { color: #1a2130; background: #6d82ed; font-weight: 700; }
      .hwgc-count { opacity: 0.75; margin-left: 2px; }
      .hwgc-banner {
        margin: 8px 14px 0; padding: 8px 10px; border-radius: 8px; color: #c3d1ff;
        background: rgba(255, 164, 62, 0.13); border: 1px solid rgba(255, 164, 62, 0.28); font-size: 11.5px;
      }
      .hwgc-banner[hidden] { display: none; }
      .hwgc-quote-warning {
        margin: 8px 14px 0; padding: 7px 10px; border-radius: 8px; color: #ffdede;
        background: rgba(232, 72, 72, 0.28); border: 1px solid rgba(255, 96, 96, 0.62); font-size: 11.5px;
      }
      .hwgc-quote-warning[hidden] { display: none; }
      .hwgc-issues { flex: 1; min-height: 80px; overflow-y: auto; padding: 10px 12px 12px; overscroll-behavior: contain; }
      .hwgc-issues::-webkit-scrollbar { width: 8px; }
      .hwgc-issues::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.16); border-radius: 8px; }
      .hwgc-paste {
        position: absolute; inset: 0; z-index: 20;
        display: flex; flex-direction: column; gap: 10px;
        padding: 16px;
        background: linear-gradient(160deg, #121a2b 0%, #0c1220 55%, #111827 100%);
      }
      .hwgc-paste[hidden] { display: none; }
      .hwgc-paste-title { font-size: 14px; font-weight: 700; }
      .hwgc-paste-text {
        flex: 1; min-height: 220px; resize: none;
        padding: 10px; border-radius: 9px;
        color: #e9eef8; background: #0e1626;
        border: 1px solid rgba(255, 255, 255, 0.14);
        font: 12.5px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
        outline: none;
      }
      .hwgc-paste-text:focus { border-color: rgba(109, 130, 237, 0.6); }
      .hwgc-paste-actions { display: flex; gap: 8px; justify-content: flex-end; }
      .hwgc-empty { padding: 28px 16px; text-align: center; color: #8e9bb2; }
      .hwgc-empty strong { display: block; color: #dbe4f2; font-size: 14px; margin-bottom: 4px; }
      .hwgc-empty .hwgc-big { font-size: 28px; color: #6fcf97; margin-bottom: 6px; }
      .hwgc-issue {
        padding: 10px 11px; margin-bottom: 8px; border-radius: 10px;
        background: rgba(255, 255, 255, 0.035); border: 1px solid rgba(255, 255, 255, 0.07);
        cursor: pointer; transition: background 120ms ease, border-color 120ms ease;
      }
      .hwgc-issue:hover { background: rgba(255, 255, 255, 0.07); border-color: rgba(109, 130, 237, 0.35); }
      .hwgc-issue.active { background: rgba(109, 130, 237, 0.12); border-color: rgba(109, 130, 237, 0.75); }
      .hwgc-issue.active .hwgc-badge { background: rgba(109, 130, 237, 0.25); color: #fff; }
      .hwgc-issue.sev-error { border-left: 3px solid #ff5c5c; }
      .hwgc-issue.sev-warning { border-left: 3px solid #7d93f5; }
      .hwgc-issue.sev-info { border-left: 3px solid #5aa7ff; }
      .hwgc-issue-top { display: flex; align-items: center; gap: 7px; margin-bottom: 4px; }
      .hwgc-badge {
        font-size: 9.5px; letter-spacing: 0.4px; text-transform: uppercase; padding: 2px 6px;
        border-radius: 5px; font-weight: 700; color: #cfd8e8; background: rgba(255, 255, 255, 0.08);
      }
      .hwgc-rule { font-size: 9.5px; color: #7886a0; margin-left: auto; max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .hwgc-msg { margin: 0 0 6px; color: #e3e9f4; font-size: 12.5px; }
      .hwgc-count { color: #f0b95b; font-size: 11px; }
      .hwgc-ctx {
        margin: 0 0 7px; padding: 5px 7px; border-radius: 6px; color: #9eacc3;
        background: rgba(0, 0, 0, 0.18); font-size: 11.5px; white-space: pre-wrap; word-break: break-word;
      }
      .hwgc-ctx mark { color: #fff; background: rgba(255, 92, 92, 0.35); border-radius: 3px; padding: 0 2px; }
      .hwgc-sugg-row { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
      .hwgc-sugg-label { font-size: 10.5px; color: #7f8ca3; }
      .hwgc-sugg {
        appearance: none; cursor: pointer; padding: 3px 8px; border-radius: 6px;
        color: #9fe0b4; background: rgba(111, 207, 151, 0.12);
        border: 1px solid rgba(111, 207, 151, 0.25); font-size: 11.5px;
      }
      .hwgc-sugg:hover { background: rgba(111, 207, 151, 0.22); }
      .hwgc-add-row { display: flex; justify-content: flex-end; margin-top: 7px; }
      .hwgc-add {
        appearance: none; cursor: pointer; padding: 3px 8px; border-radius: 6px;
        color: #b9c8ff; background: rgba(109, 130, 237, 0.12);
        border: 1px solid rgba(109, 130, 237, 0.3); font-size: 11px;
      }
      .hwgc-add:hover { background: rgba(109, 130, 237, 0.22); }
      .hwgc-add:disabled { opacity: 0.65; cursor: default; }
      .hwgc-foot {
        display: flex; gap: 8px; align-items: center; justify-content: space-between;
        padding: 4px 12px; border-top: 1px solid rgba(255, 255, 255, 0.07);
        color: #7f8ca3; font-size: 9.5px;
      }
      .hwgc-foot-left { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .hwgc-link { appearance: none; border: 0; background: transparent; color: #6d82ed; cursor: pointer; font-size: 10px; }
      .hwgc-link:hover { text-decoration: underline; }
      .hwgc-fab {
        position: fixed; right: 8px; top: 42vh; width: 40px; height: 40px;
        border: 0; border-radius: 50%; padding: 0; overflow: hidden;
        background: transparent;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35); cursor: pointer; z-index: 2147483646;
      }
      .hwgc-fab img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .hwgc-fab:hover { filter: brightness(1.06); }
      .hwgc-fab[hidden] { display: none; }
      .hwgc-spinner {
        width: 14px; height: 14px; border-radius: 50%;
        border: 2px solid rgba(26, 33, 48, 0.28); border-top-color: #1a2130;
        animation: hwgc-spin 0.7s linear infinite; display: inline-block; vertical-align: -2px; margin-right: 6px;
      }
      @media (prefers-reduced-motion: reduce) {
        .hwgc-spinner { animation-duration: 1.6s; }
      }
      @keyframes hwgc-spin { to { transform: rotate(360deg); } }
      @media (max-width: 520px) {
        .hwgc-panel { top: 8px; right: 8px; width: calc(100vw - 16px); max-height: calc(100vh - 16px); }
      }
    `;
  }

  // Chrome/Edge expose the Side Panel API and declare it in the manifest.
  // Firefox/Opera/Yandex builds do not, so the "dock" button is not rendered
  // there at all.
  function sidePanelAvailable() {
    try {
      const manifest = chrome.runtime.getManifest();
      if (manifest && manifest.side_panel) return true;
    } catch (_) {
      /* no manifest access */
    }
    return Boolean(
      chrome.sidePanel &&
        chrome.sidePanel.open &&
        chrome.sidePanel.setOptions
    );
  }

  function panelMarkup() {
    return `
      <style>${panelStyles()}</style>
      <section class="hwgc-panel" role="dialog" aria-label="HoYoWiki Reward Check" hidden>
        <header class="hwgc-head">
          <div class="hwgc-brand">
            <img class="hwgc-brand-logo" src="${chrome.runtime.getURL("icons/hoyowiki-logo.png")}" alt="HoYoWiki">
            <div>
              <div class="hwgc-title" data-role="title" data-title="${escapeHtml(t("title.check", "HoYoWiki Check"))}"><span data-role="title-text">${escapeHtml(shortTitle(t("title.check", "HoYoWiki Check")))}</span></div>
              <div class="hwgc-sub" data-role="sub">${escapeHtml(t("sub.check", "Grammar · spelling · terms"))}</div>
            </div>
          </div>
          ${
            sidePanelAvailable()
              ? `<button class="hwgc-icon-btn" data-action="dock" title="${escapeHtml(t("action.dock", "Open in side panel"))}">⇥</button>`
              : ""
          }
          <button class="hwgc-icon-btn" data-action="close" title="${escapeHtml(t("action.close", "Collapse"))}">×</button>
        </header>
        <div class="hwgc-views" data-role="views">
          <button class="hwgc-view active" data-action="view-reward">${escapeHtml(t("tab.reward", "Reward"))}</button>
          <button class="hwgc-view" data-action="view-check">${escapeHtml(t("tab.check", "Check"))}</button>
        </div>
        <div class="hwgc-check-view" data-role="check-view">
          <div class="hwgc-toolbar">
            <select class="hwgc-select" data-role="language" title="${escapeHtml(t("sub.check", "Grammar · spelling · terms"))}">
              <option value="auto">${escapeHtml(t("lang.auto", "Auto"))}</option>
              <option value="ru">${escapeHtml(t("lang.ru", "Russian"))}</option>
              <option value="en">${escapeHtml(t("lang.en", "English"))}</option>
            </select>
            <button class="hwgc-primary" data-action="check">${escapeHtml(t("action.check", "Check Entry"))}</button>
          </div>
          <div class="hwgc-banner" data-role="banner" hidden></div>
          <div class="hwgc-quote-warning" data-role="quote-warning" hidden></div>
          <div class="hwgc-summary" data-role="summary"></div>
          <div class="hwgc-tabs" data-role="tabs"></div>
          <div class="hwgc-issues" data-role="issues">
            <div class="hwgc-empty">
              <div class="hwgc-big">✦</div>
              <strong>${escapeHtml(t("empty.ready", "Ready to check"))}</strong>
              ${escapeHtml(t("empty.hint", "Click “Check Entry” or press Alt+Shift+G."))}
            </div>
          </div>
          <div class="hwgc-paste" data-role="paste-panel" hidden>
            <div class="hwgc-paste-title">${escapeHtml(t("empty.ready", "Ready to check"))}</div>
            <textarea class="hwgc-paste-text" data-role="paste-text" placeholder="${escapeHtml(t("empty.hint", "Paste the text here"))}"></textarea>
            <div class="hwgc-paste-actions">
              <button class="hwgc-primary" data-action="paste-check">${escapeHtml(t("action.check", "Check Entry"))}</button>
              <button class="hwgc-secondary" data-action="paste-cancel">${escapeHtml(t("action.close", "Collapse"))}</button>
            </div>
          </div>
        </div>
        <div class="hwgc-reward" data-role="reward-view" hidden></div>
        <footer class="hwgc-foot">
          <span class="hwgc-foot-left" data-role="status">${escapeHtml(t("status.check", "LanguageTool · Hunspell · glossary"))}</span>
          <button class="hwgc-link" data-action="options">${escapeHtml(t("action.settings", "Settings"))}</button>
        </footer>
      </section>
      <button class="hwgc-fab" data-action="open" title="${escapeHtml(t("action.open", "Open HoYoWiki check"))}" hidden><img src="${chrome.runtime.getURL("icons/icon128.png")}" alt=""></button>
      <button data-action="open-floating" hidden></button>
    `;
  }

  function checkLabel() {
    return state.pageKind === "gdocs"
      ? t("action.checkDocs", "Check document")
      : t("action.check", "Check Entry");
  }

  function syncPageKindToPanel() {
    if (!state.panel) return;
    const isDocs = state.pageKind === "gdocs";
    if (state.ui.title) {
      setPanelTitle(
        isDocs ? t("title.docs", "Google Docs Check") : t("title.check", "HoYoWiki Check")
      );
    }
    if (state.ui.sub) {
      state.ui.sub.textContent = isDocs
        ? t("sub.docs", "Google Docs · grammar · terms")
        : t("sub.check", "Grammar · spelling · terms");
    }
    if (state.ui.pastePanel && !isDocs) state.ui.pastePanel.hidden = true;
    if (state.ui.views) state.ui.views.hidden = isDocs;
    const checkButton = state.ui.views
      ? state.ui.views.querySelector("[data-action='view-check']")
      : null;
    const rewardButton = state.ui.views
      ? state.ui.views.querySelector("[data-action='view-reward']")
      : null;
    if (checkButton) checkButton.hidden = !I18N.grammar && !isDocs;
    if (rewardButton) rewardButton.hidden = isDocs;
    if (!I18N.grammar && !isDocs && state.view === "check") setView("reward");
    const check = state.ui.panel?.querySelector("[data-action='check']");
    if (check) check.textContent = checkLabel();
    if (state.ui.panel && !state.ui.panel.hidden) updatePanelBounds();
  }

  function clampPanelPosition(left, top, panel) {
    const width = panel.offsetWidth || 398;
    const height = panel.offsetHeight || 600;
    return {
      left: Math.max(0, Math.min(left, Math.max(0, window.innerWidth - width))),
      top: Math.max(0, Math.min(top, Math.max(0, window.innerHeight - Math.min(height, 60))))
    };
  }

  function applyPanelPosition() {
    const panel = state.ui && state.ui.panel;
    if (!panel || state.sidePanelMode || !state.panelPos) return;
    const pos = clampPanelPosition(state.panelPos.left, state.panelPos.top, panel);
    panel.style.left = `${pos.left}px`;
    panel.style.top = `${pos.top}px`;
    panel.style.right = "auto";
  }

  function applyPanelSize() {
    const panel = state.ui && state.ui.panel;
    if (!panel || state.sidePanelMode || !state.panelSize) return;
    const width = Math.max(
      300,
      Math.min(state.panelSize.width || 398, window.innerWidth - 8)
    );
    const height = Math.max(
      200,
      Math.min(state.panelSize.height || 600, window.innerHeight - 8)
    );
    panel.style.width = `${width}px`;
    panel.style.height = `${height}px`;
    panel.style.maxWidth = "calc(100vw - 8px)";
    panel.style.maxHeight = "calc(100vh - 8px)";
  }

  // Remember the size chosen with the native resize grip.
  function setupPanelResize(panel) {
    if (!panel || typeof ResizeObserver !== "function") return;
    let timer = null;
    const observer = new ResizeObserver(
      hwgcSafe("resize-observer", (entries) => {
        if (state.sidePanelMode || panel.hidden) return;
        const entry = entries[0];
        if (!entry) return;
        const width = Math.round(entry.contentRect.width + 2);
        const height = Math.round(entry.contentRect.height + 2);
        if (width < 250 || height < 150) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.panelSize = { width, height };
          chrome.storage.local.set({ panelSize: state.panelSize }).catch(() => {});
        }, 300);
      })
    );
    observer.observe(panel);
  }

  // Drag the floating panel by its header.  The side panel is a static mirror
  // and is not draggable.
  function setupPanelDrag(panel) {
    if (!panel) return;
    const head = panel.querySelector(".hwgc-head");
    if (!head) return;
    const finish = (event) => {
      if (!state.panelDrag) return;
      const drag = state.panelDrag;
      state.panelDrag = null;
      panel.classList.remove("hwgc-dragging");
      try {
        head.releasePointerCapture(drag.pointerId);
      } catch (_) {
        /* capture may already be released */
      }
      if (drag.moved && state.panelPos) {
        chrome.storage.local.set({ panelPosition: state.panelPos }).catch(() => {});
      }
    };
    head.addEventListener("pointerdown", hwgcSafe("drag-down", (event) => {
      if (event.button !== 0) return;
      if (
        event.target.closest(
          "button, a, input, select, textarea, [data-action], [data-role='title']"
        )
      ) {
        return;
      }
      const rect = panel.getBoundingClientRect();
      panel.style.left = `${rect.left}px`;
      panel.style.top = `${rect.top}px`;
      panel.style.right = "auto";
      state.panelDrag = {
        pointerId: event.pointerId,
        dx: event.clientX - rect.left,
        dy: event.clientY - rect.top,
        moved: false
      };
      panel.classList.add("hwgc-dragging");
      try {
        head.setPointerCapture(event.pointerId);
      } catch (_) {
        /* older engines */
      }
      event.preventDefault();
    }));
    head.addEventListener(
      "pointermove",
      hwgcSafe("drag-move", (event) => {
        const drag = state.panelDrag;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const pos = clampPanelPosition(
          event.clientX - drag.dx,
          event.clientY - drag.dy,
          panel
        );
        drag.moved = true;
        state.panelPos = pos;
        panel.style.left = `${pos.left}px`;
        panel.style.top = `${pos.top}px`;
        panel.style.right = "auto";
      })
    );
    head.addEventListener("pointerup", hwgcSafe("drag-up", finish));
    head.addEventListener("pointercancel", hwgcSafe("drag-cancel", finish));
  }

  function ensurePanel() {
    if (state.panel) return state.panel;
    const host = document.createElement("div");
    host.id = "hwgc-root";
    host.style.position = "fixed";
    host.style.zIndex = "2147483647";
    host.style.top = "0";
    host.style.left = "0";
    host.style.width = "0";
    host.style.height = "0";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = panelMarkup();
    document.documentElement.appendChild(host);

    state.panel = host;
    state.shadow = shadow;
    state.ui = {
      panel: shadow.querySelector(".hwgc-panel"),
      fab: shadow.querySelector(".hwgc-fab"),
      title: shadow.querySelector("[data-role='title']"),
      titleText: shadow.querySelector("[data-role='title-text']"),
      sub: shadow.querySelector("[data-role='sub']"),
      language: shadow.querySelector("[data-role='language']"),
      pastePanel: shadow.querySelector("[data-role='paste-panel']"),
      pasteText: shadow.querySelector("[data-role='paste-text']"),
      views: shadow.querySelector("[data-role='views']"),
      checkView: shadow.querySelector("[data-role='check-view']"),
      rewardView: shadow.querySelector("[data-role='reward-view']"),
      banner: shadow.querySelector("[data-role='banner']"),
      quoteWarning: shadow.querySelector("[data-role='quote-warning']"),
      summary: shadow.querySelector("[data-role='summary']"),
      tabs: shadow.querySelector("[data-role='tabs']"),
      issues: shadow.querySelector("[data-role='issues']"),
      status: shadow.querySelector("[data-role='status']")
    };

    setupPanelDrag(state.ui.panel);
    setupPanelResize(state.ui.panel);

    shadow.addEventListener(
      "click",
      hwgcSafe("panel-click", (event) => {
        Promise.resolve(onPanelClick(event)).catch((error) => {
          // Keep a stale panel from producing an uncaught rejection in Chrome's
          // extension error list; the UI already shows a readable message.
          hwgcWarn("panel click", friendlyError(error));
        });
      })
    );
    if (state.ui.language) {
      state.ui.language.addEventListener(
        "change",
        hwgcSafe("language", async () => {
          state.settings.language = state.ui.language.value;
          await chrome.storage.sync.set({ language: state.settings.language });
          if (state.settings.autoCheck) scheduleAutoCheck();
        })
      );
    }

    syncSettingsToPanel();
    syncPageKindToPanel();
    syncFabVisibility();
    return state.panel;
  }

  function syncSettingsToPanel() {
    if (!state.panel || !state.ui.language) return;
    state.ui.language.value = state.settings.language || "auto";
  }

  function setView(view) {
    state.view = view === "reward" ? "reward" : "check";
    if (state.ui.views) {
      for (const button of state.ui.views?.querySelectorAll("[data-action^='view-']") || []) {
        button.classList.toggle(
          "active",
          button.getAttribute("data-action") === `view-${state.view}`
        );
      }
    }
    if (state.ui.checkView) state.ui.checkView.hidden = state.view !== "check";
    if (state.ui.rewardView) state.ui.rewardView.hidden = state.view !== "reward";
    if (state.view === "reward") {
      setPanelTitle(t("title.reward", "HoYoWiki Reward"));
      if (state.ui.sub) state.ui.sub.textContent = t("sub.reward", "Rules 2.2 · points");
      if (state.ui.status) state.ui.status.textContent = t("status.reward", "Rewards 2.2 · check list");
      const mounted = window.__HWGC_REWARD__?.mount();
      return mounted === false ? undefined : window.__HWGC_REWARD__?.onShow();
    } else {
      syncPageKindToPanel();
      renderPanel();
      window.__HWGC_REWARD__?.onHide();
      return undefined;
    }
  }

  // The editor/audit page has a fixed bottom toolbar.  Raise the panel so
  // its footer and buttons never sit on top of that toolbar.
  function bottomOverlayHeight() {
    const viewportHeight = window.innerHeight;
    if (!viewportHeight) return 0;
    const panelLeft = state.ui && state.ui.panel ? state.ui.panel.getBoundingClientRect().left : window.innerWidth;
    const points = [
      8,
      Math.max(8, Math.min(window.innerWidth * 0.3, panelLeft - 24))
    ];
    let height = 0;
    for (const x of points) {
      let node = document.elementFromPoint(x, viewportHeight - 6);
      while (node && node !== document.body && node !== document.documentElement) {
        const style = getComputedStyle(node);
        if (style.position === "fixed" || style.position === "sticky") {
          const rect = node.getBoundingClientRect();
          if (
            rect.height >= 24 &&
            rect.height <= 140 &&
            rect.width >= window.innerWidth * 0.35 &&
            rect.bottom >= viewportHeight - 10
          ) {
            height = Math.max(height, Math.round(rect.height));
          }
          break;
        }
        node = node.parentElement;
      }
    }
    return height;
  }

  function updatePanelBounds() {
    const panel = state.ui && state.ui.panel;
    if (!panel) return;
    const safe = bottomOverlayHeight();
    panel.style.maxHeight = `calc(100vh - ${32 + safe}px)`;
  }

  // The small button must be visible whenever neither the floating panel nor
  // the docked side panel is showing: including a freshly opened page.
  function syncFabVisibility() {
    if (!state.ui || !state.ui.fab) return;
    const panelOpen = Boolean(state.ui.panel && !state.ui.panel.hidden);
    const sideOpen = Boolean(state.sidePanelOpen || state.sidePanelMode);
    state.ui.fab.hidden = panelOpen || sideOpen;
  }

  function touchSidePanel() {
    const wasActive = state.sidePanelMode;
    state.sidePanelMode = true;
    state.sidePanelOpen = true;
    state.sidePanelSeenAt = Date.now();
    clearTimeout(state.sidePanelTimer);
    state.sidePanelTimer = setTimeout(() => {
      state.sidePanelMode = false;
      // No side-panel heartbeat for a while: the panel was closed, show the
      // button again.
      if (Date.now() - state.sidePanelSeenAt > 12000) {
        state.sidePanelOpen = false;
      }
      if (state.popoutMode) return;
      syncFabVisibility();
    }, 8000);
    // The floating window was just opened from the side panel ("open as
    // window").  The closing side panel still sends a few refreshes; they must
    // not hide the window again.
    if (state.popoutMode && Date.now() - state.popoutAt < 6000) return;
    if (!wasActive || (state.ui && state.ui.fab && !state.ui.fab.hidden)) {
      // While the Chrome side panel is open, the floating panel and its ✓
      // button must be hidden so two copies of the UI never appear.
      if (state.ui && state.ui.panel) state.ui.panel.hidden = true;
      syncFabVisibility();
    }
  }

  function showPanel(force = false) {
    ensurePanel();
    syncPageKindToPanel();
    // The docked side panel is showing the same UI; never open the in-page
    // window next to it unless the popout flow explicitly asks for it.
    if (!force && (state.sidePanelOpen || state.sidePanelMode || state.suppressPanel)) return;
    if (!state.ui || !state.ui.panel) return;
    state.ui.panel.hidden = false;
    syncFabVisibility();
    applyPanelSize();
    applyPanelPosition();
    updatePanelBounds();
    setView(state.view);
  }

  function hidePanel() {
    if (!state.ui || !state.ui.panel) return;
    state.ui.panel.hidden = true;
    state.popoutMode = false;
    syncFabVisibility();
    window.__HWGC_REWARD__?.onHide();
  }

  async function onPanelClick(event) {
    const action = event.target.closest("[data-action]");
    if (action) {
      const name = action.getAttribute("data-action");
      if (name === "view-check") {
        state.panelAction = Promise.resolve(setView("check"));
        return;
      }
      if (name === "view-reward") {
        state.panelAction = Promise.resolve(setView("reward"));
        return;
      }
      if (name === "close") hidePanel();
      else if (name === "dock") {
        state.popoutMode = false;
        state.sidePanelOpen = true;
        try {
          chrome.runtime
            .sendMessage({ type: "OPEN_SIDE_PANEL" })
            .then((response) => {
              if (response && response.ok) hidePanel();
            })
            .catch(() => {});
        } catch (_) {
          /* no Side Panel API */
        }
      } else if (name === "open-floating") {
        showPanel(true);
        if (state.view === "check" && !state.issues.length) runCheck();
      } else if (name === "open") {
        const openFloating = () => {
          showPanel(true);
          if (state.view === "check" && !state.issues.length) runCheck();
        };
        // The ✓ button opens the docked side panel; the small in-page window
        // is only a fallback when the Side Panel API is unavailable.
        try {
          chrome.runtime
            .sendMessage({ type: "OPEN_SIDE_PANEL" })
            .then((response) => {
              if (!response || !response.ok) openFloating();
            })
            .catch(openFloating);
        } catch (_) {
          openFloating();
        }
      } else if (name === "check") {
        state.panelAction = runCheck();
        return;
      }
      else if (name === "options") sendMessage({ type: "OPEN_OPTIONS" }).catch(() => {});
      else if (name === "add-word") {
        const word = action.getAttribute("data-word") || "";
        const lang = action.getAttribute("data-lang") || state.lastLanguage || "any";
        action.disabled = true;
        const added = await addUserWord(word, lang);
        action.textContent = added
          ? t("state.added", "Added")
          : t("state.inDictionary", "Already in dictionary");
        if (added) {
          setTimeout(hwgcSafe("run-check", () => runCheck()), 450);
        } else {
          setTimeout(
            hwgcSafe("word-button", () => {
              action.disabled = false;
            }),
            900
          );
        }
      } else if (name === "suggest-word") {
        const word = action.getAttribute("data-word") || "";
        const lang = action.getAttribute("data-lang") || state.lastLanguage || "any";
        action.disabled = true;
        await addUserWord(word, lang);
        try {
          const stored = await chrome.storage.local.get({
            glossarySuggestions: []
          });
          const list = Array.isArray(stored.glossarySuggestions)
            ? stored.glossarySuggestions
            : [];
          const key = `${word.toLowerCase()}|${lang}`;
          if (
            !list.some(
              (item) => `${String(item.word).toLowerCase()}|${item.lang}` === key
            )
          ) {
            list.push({
              word,
              lang,
              article: location.pathname,
              at: Date.now()
            });
            await chrome.storage.local.set({ glossarySuggestions: list });
          }
          await navigator.clipboard.writeText(
            JSON.stringify({
              id: word.toLowerCase().replace(/\s+/g, "-"),
              en: [word],
              ru: [],
              type: "name",
              count: 1
            })
          );
        } catch (_) {
          /* clipboard/storage may be unavailable */
        }
        action.textContent = t("state.suggested", "Suggested");
        setTimeout(hwgcSafe("run-check", () => runCheck()), 450);
      } else if (name === "clipboard") {
        try {
          const text = await navigator.clipboard.readText();
          if (text && text.trim()) {
            runCheck(text);
          } else {
            state.ui.banner.hidden = false;
            state.ui.banner.textContent = t(
              "error.clipboardEmpty",
              "The clipboard is empty. Copy the document text (Ctrl+A, Ctrl+C) and try again."
            );
          }
        } catch (_) {
          state.ui.banner.hidden = false;
          state.ui.banner.textContent = t(
            "error.clipboardDenied",
            "Could not read the clipboard. Allow access or paste the text manually."
          );
        }
      } else if (name === "paste") {
        if (state.ui.pastePanel) {
          state.ui.pastePanel.hidden = false;
          state.ui.pasteText.value = "";
          setTimeout(() => state.ui.pasteText.focus(), 30);
        }
      } else if (name === "paste-cancel") {
        if (state.ui.pastePanel) state.ui.pastePanel.hidden = true;
      } else if (name === "paste-check") {
        const text = state.ui.pasteText ? state.ui.pasteText.value : "";
        if (!text.trim()) {
          state.ui.banner.hidden = false;
          state.ui.banner.textContent = t("hint.pasteText", "Paste the document text.");
        } else {
          if (state.ui.pastePanel) state.ui.pastePanel.hidden = true;
          runCheck(text);
        }
      }
      return;
    }

    const suggestion = event.target.closest(".hwgc-sugg");
    if (suggestion) {
      const value = suggestion.getAttribute("data-value") || "";
      try {
        await navigator.clipboard.writeText(value);
        const original = suggestion.textContent;
        suggestion.textContent = t("state.copied", "Copied");
        setTimeout(() => {
          suggestion.textContent = original;
        }, 1100);
      } catch (_) {
        /* clipboard can be blocked by the page */
      }
      return;
    }

    const tab = event.target.closest(".hwgc-tab");
    if (tab) {
      state.filter = tab.getAttribute("data-filter") || "all";
      renderIssues();
      return;
    }

    const card = event.target.closest(".hwgc-issue");
    if (card) {
      event.preventDefault();
      event.stopPropagation();
      focusIssue(card.getAttribute("data-id"));
    }
  }

  function countsBySource() {
    const counts = { all: state.issues.length, grammar: 0, spelling: 0, term: 0 };
    for (const issue of state.issues) counts[issue.source] = (counts[issue.source] || 0) + 1;
    return counts;
  }

  function countsBySeverity() {
    const counts = { error: 0, warning: 0, info: 0 };
    for (const issue of state.issues) counts[issue.severity] = (counts[issue.severity] || 0) + 1;
    return counts;
  }

  function renderPanel() {
    if (!state.panel) return;
    syncPageKindToPanel();
    const counts = countsBySource();
    const severity = countsBySeverity();
    state.ui.summary.innerHTML = `
      <span class="hwgc-chip"><span class="hwgc-dot error"></span>${escapeHtml(
        t("severity.error", "Errors")
      )}: ${severity.error}</span>
      <span class="hwgc-chip"><span class="hwgc-dot warning"></span>${escapeHtml(
        t("severity.warning", "Warnings")
      )}: ${severity.warning}</span>
      <span class="hwgc-chip"><span class="hwgc-dot info"></span>${escapeHtml(
        t("severity.info", "Suggestions")
      )}: ${severity.info}</span>
    `;
    state.ui.tabs.innerHTML = [
      ["all", t("filter.all", "All"), counts.all],
      ["grammar", t("filter.grammar", "Grammar"), counts.grammar],
      ["term", t("filter.term", "Terms"), counts.term],
      ["spelling", t("filter.spelling", "Spelling"), counts.spelling]
    ]
      .map(
        ([value, label, count]) =>
          `<button class="hwgc-tab${state.filter === value ? " active" : ""}" data-filter="${value}">${label}<span class="hwgc-count">${count}</span></button>`
      )
      .join("");

    if (state.lastError) {
      state.ui.banner.hidden = false;
      state.ui.banner.textContent = state.lastError;
    } else {
      state.ui.banner.hidden = true;
    }
    updateQuoteWarning();

    const elapsed = state.lastElapsed
      ? ` · ${(state.lastElapsed / 1000).toFixed(1)} ${t("status.seconds", "s")}`
      : "";
    const partsLabel =
      state.lastParts > 1
        ? ` · ${state.lastParts} ${t("status.parts", "parts")}`
        : "";
    const langLabel = state.lastLanguage === "en" ? "EN" : "RU";
    const charCount = (state.extraction ? state.extraction.text.length : 0).toLocaleString(
      LOCALE
    );
    state.ui.status.textContent = state.lastCheckAt
      ? `${state.lastLanguage ? `${langLabel} · ` : ""}${state.issues.length} ${issueWord(
          state.issues.length
        )} · ${charCount} ${t("status.chars", "chars")}${partsLabel}${elapsed}`
      : t("status.check", "LanguageTool · Hunspell · glossary");

    renderIssues();
  }

  function updateQuoteWarning() {
    const element = state.ui && state.ui.quoteWarning;
    if (!element) return;
    const text = state.extraction ? state.extraction.text : "";
    const show = state.lastLanguage === "en" && hasTypographicQuotes(text);
    element.hidden = !show;
    element.textContent = show
      ? t(
          "warn.quotes",
          "Typographic quotes are used in English text (’ “ ”). Use straight quotes: ' and \"."
        )
      : "";
  }

  function contextSnippet(issue) {
    if (!state.extraction) return "";
    const text = state.extraction.text;
    const start = Math.max(0, issue.offset - 45);
    const end = Math.min(text.length, issue.offset + issue.length + 45);
    const clean = (value) => value.replace(/\s+/g, " ");
    const before = escapeHtml(clean(text.slice(start, issue.offset)));
    const middle = escapeHtml(clean(text.slice(issue.offset, issue.offset + issue.length)));
    const after = escapeHtml(clean(text.slice(issue.offset + issue.length, end)));
    return `${start > 0 ? "…" : ""}${before}<mark>${middle}</mark>${after}${end < text.length ? "…" : ""}`;
  }

  function renderIssues() {
    if (!state.panel) return;
    const issues = state.issues.filter(
      (issue) => state.filter === "all" || issue.source === state.filter
    );
    if (!issues.length) {
      state.ui.issues.innerHTML = `
        <div class="hwgc-empty">
          <div class="hwgc-big">✓</div>
          <strong>${escapeHtml(
            state.lastCheckAt ? t("empty.none", "No issues found") : t("empty.ready", "Ready to check")
          )}</strong>
          ${
            state.lastCheckAt
              ? escapeHtml(t("empty.ok", "Grammar, spelling and terms look good."))
              : escapeHtml(t("empty.hint", `Click “${checkLabel()}” or press Alt+Shift+G.`))
          }
        </div>`;
      return;
    }

    state.ui.issues.innerHTML = issues
      .map((issue) => {
        const suggestions = (issue.replacements || [])
          .filter((value) => value != null && String(value).trim())
          .slice(0, 4)
          .map(
            (value) =>
              `<button class="hwgc-sugg" data-value="${escapeAttr(value)}">${escapeHtml(value)}</button>`
          )
          .join("");

        let addButton = "";
        if ((issue.source === "spelling" || issue.source === "term") && state.extraction) {
          const word = state.extraction.text
            .slice(issue.offset, issue.offset + issue.length)
            .trim();
          if (word && word.length <= 200) {
            const lang = /[A-Za-z]/.test(word) ? "en" : "ru";
            addButton = `<button class="hwgc-add" data-action="add-word" data-word="${escapeAttr(word)}" data-lang="${lang}">${escapeHtml(
              t("action.addToDictionary", "＋ Add to dictionary")
            )}</button><button class="hwgc-add" data-action="suggest-word" data-word="${escapeAttr(word)}" data-lang="${lang}">${escapeHtml(
              t("action.suggestGlossary", "＋ To shared glossary")
            )}</button>`;
          }
        }

        return `
          <article class="hwgc-issue sev-${issue.severity}${state.activeId === issue.id ? " active" : ""}" data-id="${escapeAttr(issue.id)}" title="${escapeAttr(
            t("issue.goto", "Go to the fragment")
          )}">
            <div class="hwgc-issue-top">
              <span class="hwgc-badge">${escapeHtml(
                t(SOURCE_LABEL[issue.source], issue.source)
              )}</span>
              <span class="hwgc-rule">${escapeHtml(
                issue.ruleId || t(SEVERITY_LABEL[issue.severity], issue.severity)
              )}</span>
            </div>
            <p class="hwgc-msg">${escapeHtml(issue.message)}${
              issue.count > 1
                ? ` <span class="hwgc-count">×${issue.count}</span>`
                : ""
            }</p>
            <p class="hwgc-ctx">${contextSnippet(issue)}</p>
            ${
              suggestions
                ? `<div class="hwgc-sugg-row"><span class="hwgc-sugg-label">${escapeHtml(
                    t("label.replacement", "Replace:")
                  )}</span>${suggestions}</div>`
                : ""
            }
            ${addButton ? `<div class="hwgc-add-row">${addButton}</div>` : ""}
          </article>`;
      })
      .join("");
  }

  // ------------------------------------------------------------------ //
  // Highlighting
  // ------------------------------------------------------------------ //

  function clearHighlights() {
    for (const view of [window, contentWindow()]) {
      const css = view && view.CSS;
      if (!css || !("highlights" in css)) continue;
      for (const name of ["hwgc-error", "hwgc-warning", "hwgc-info", "hwgc-active"]) {
        css.highlights.delete(name);
      }
    }
  }

  function applyHighlights() {
    if (!state.extraction) return;
    clearHighlights();
    ensureAuditHighlightStyles();
    const view = (state.extraction.doc && state.extraction.doc.defaultView) || window;
    const css = view.CSS;
    if (!css || !("highlights" in css) || typeof view.Highlight !== "function") return;
    const groups = { error: [], warning: [], info: [] };
    for (const issue of state.issues) {
      const range = rangeFor(state.extraction, issue.offset, issue.offset + issue.length);
      if (range && groups[issue.severity]) groups[issue.severity].push(range);
    }
    for (const [severity, ranges] of Object.entries(groups)) {
      if (ranges.length) {
        try {
          css.highlights.set(`hwgc-${severity}`, new view.Highlight(...ranges));
        } catch (_) {
          /* ignore */
        }
      }
    }
  }

  // ------------------------------------------------------------------ //
  // Google Docs find integration
  // ------------------------------------------------------------------ //

  const GDOCS_FIND_INPUT_SELECTORS = [
    ".docs-findbar-input",
    "#docs-findbar-input",
    ".docs-findbar-content input",
    ".docs-findbar input[type='text']",
    "[class*='findbar'] input[type='text']",
    ".find-and-replace input[type='text']",
    "input[aria-label*='Find']",
    "input[aria-label*='Search']",
    "input[aria-label*='Поиск']",
    "input[aria-label*='Найти']",
    "input[placeholder*='Find']",
    "input[placeholder*='Search']",
    "input[placeholder*='Поиск']",
    "input[placeholder*='Найти']"
  ];

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function collectDocsRoots() {
    const roots = [];
    const visit = (root) => {
      if (!root || roots.includes(root)) return;
      roots.push(root);
      let frames = [];
      try {
        frames = [...root.querySelectorAll("iframe")];
      } catch (_) {
        return;
      }
      for (const frame of frames) {
        let inner = null;
        try {
          inner = frame.contentDocument;
        } catch (_) {
          inner = null;
        }
        if (inner) visit(inner);
      }
    };
    visit(document);
    return roots;
  }

  function isElementVisible(element) {
    if (!element || element.disabled) return false;
    try {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const style = element.ownerDocument.defaultView.getComputedStyle(element);
      return style.display !== "none" && style.visibility !== "hidden";
    } catch (_) {
      return false;
    }
  }

  function isFindLikeInput(element) {
    if (!element) return false;
    const tag = element.tagName;
    if (tag !== "INPUT" && tag !== "TEXTAREA") return false;
    if (tag === "INPUT" && element.type === "hidden") return false;
    const label = [
      element.id,
      typeof element.className === "string" ? element.className : "",
      element.getAttribute("aria-label"),
      element.getAttribute("placeholder"),
      element.getAttribute("name")
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return /find|search|поиск|найти|найд/.test(label);
  }

  function findDocsFindInput() {
    for (const root of collectDocsRoots()) {
      for (const selector of GDOCS_FIND_INPUT_SELECTORS) {
        let nodes = [];
        try {
          nodes = [...root.querySelectorAll(selector)];
        } catch (_) {
          continue;
        }
        for (const node of nodes) {
          if (isElementVisible(node) && isFindLikeInput(node)) return node;
        }
      }
    }
    for (const root of collectDocsRoots()) {
      let nodes = [];
      try {
        nodes = [...root.querySelectorAll("input, textarea")];
      } catch (_) {
        continue;
      }
      for (const node of nodes) {
        if (isElementVisible(node) && isFindLikeInput(node)) return node;
      }
    }
    return null;
  }

  function dispatchKeyboardSequence(target, init) {
    if (!target || typeof target.dispatchEvent !== "function") return;
    try {
      target.dispatchEvent(new KeyboardEvent("keydown", init));
      target.dispatchEvent(new KeyboardEvent("keyup", init));
    } catch (_) {
      /* ignore */
    }
  }

  function openDocsFindByShortcut() {
    const targets = [];
    const active = document.activeElement;
    if (active) targets.push(active);
    const editor = document.querySelector(
      ".kix-appview-editor, #docs-editor, [contenteditable='true']"
    );
    if (editor) targets.push(editor);
    if (document.body) targets.push(document.body);
    targets.push(document);

    const init = {
      key: "f",
      code: "KeyF",
      keyCode: 70,
      which: 70,
      ctrlKey: true,
      metaKey: true,
      bubbles: true,
      cancelable: true,
      composed: true
    };
    for (const target of targets) dispatchKeyboardSequence(target, init);
  }

  function openDocsEditMenu() {
    const menu =
      document.querySelector("#docs-menu-edit") ||
      document.querySelector("[id$='menu-edit']") ||
      [...document.querySelectorAll("[role='menuitem'], .menu-button")].find((element) =>
        /^(edit|правка)$/i.test((element.textContent || "").trim())
      );
    if (!menu) return false;
    try {
      menu.click();
      return true;
    } catch (_) {
      return false;
    }
  }

  function clickDocsFindMenuItem() {
    const items = [
      ...document.querySelectorAll(".goog-menuitem, [role='menuitem'], .docs-menu-item")
    ];
    const patterns = [
      /find\s*(and|&)\s*replace/i,
      /найти и заменить/i,
      /найти/i,
      /find/i
    ];
    for (const pattern of patterns) {
      const item = items.find((element) => pattern.test((element.textContent || "").trim()));
      if (item) {
        try {
          item.click();
          return true;
        } catch (_) {
          /* try the next item */
        }
      }
    }
    return false;
  }

  async function waitForFindInput(timeout) {
    const started = performance.now();
    while (performance.now() - started < timeout) {
      const input = findDocsFindInput();
      if (input) return input;
      await sleep(80);
    }
    return null;
  }

  function setNativeInputValue(element, value) {
    const view = element.ownerDocument.defaultView || window;
    const prototype =
      element.tagName === "TEXTAREA"
        ? view.HTMLTextAreaElement.prototype
        : view.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (setter) setter.call(element, value);
    else element.value = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function issueFindSnippet(issue) {
    const raw = state.extraction.text
      .slice(issue.offset, issue.offset + issue.length)
      .trim();
    let snippet = raw.replace(/\s+/g, " ");
    if (snippet.length > 120) {
      snippet = snippet.slice(0, 120);
      const cut = snippet.lastIndexOf(" ");
      if (cut > 40) snippet = snippet.slice(0, cut);
    }
    return snippet.trim();
  }

  async function autoFindInGoogleDocs(snippet) {
    let input = findDocsFindInput();
    if (!input) {
      openDocsFindByShortcut();
      input = await waitForFindInput(1200);
    }
    if (!input && openDocsEditMenu()) {
      await sleep(220);
      if (clickDocsFindMenuItem()) input = await waitForFindInput(1500);
    }
    if (!input) return false;

    try {
      input.focus();
      setNativeInputValue(input, snippet);
      await sleep(120);
      dispatchKeyboardSequence(input, {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
        composed: true
      });
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    } catch (_) {
      return false;
    }
  }

  async function focusIssue(id) {
    const issue = state.issues.find((item) => item.id === id);
    if (!issue || !state.extraction) return;

    state.activeId = id;
    if (state.ui.issues) {
      for (const card of state.ui.issues?.querySelectorAll(".hwgc-issue") || []) {
        card.classList.toggle("active", card.getAttribute("data-id") === id);
      }
    }

    if (!state.extraction.segments || !state.extraction.segments.length) {
      // Google Docs renders text into canvas, so there is no DOM Range to
      // scroll to. Open the Docs find bar and search the exact fragment.
      const snippet = issueFindSnippet(issue);
      if (snippet) {
        const found = await autoFindInGoogleDocs(snippet);
        if (state.ui.banner) {
          state.ui.banner.hidden = false;
          state.ui.banner.textContent = found
            ? tf("docs.searching", `Searching the document for “{snippet}”.`, { snippet })
            : tf(
                "docs.find",
                `Find the fragment in the document: “{snippet}” (Ctrl+F).`,
                { snippet }
              );
          setTimeout(() => {
            if (state.ui.banner) state.ui.banner.hidden = true;
          }, 4500);
        }
        if (!found) {
          try {
            await navigator.clipboard.writeText(snippet);
            if (state.ui.banner) {
              state.ui.banner.textContent = tf(
                "hint.snippetCopied",
                `Fragment “{snippet}” copied. Press Ctrl+F in Google Docs and paste it.`,
                { snippet }
              );
            }
          } catch (_) {
            /* banner already explains what to do */
          }
        }
      }
      return;
    }

    const range = rangeFor(state.extraction, issue.offset, issue.offset + issue.length);
    if (!range) return;

    const view =
      (state.extraction && state.extraction.doc && state.extraction.doc.defaultView) ||
      window;
    const selection = view.getSelection();
    if (selection) {
      selection.removeAllRanges();
      try {
        selection.addRange(range);
      } catch (_) {
        /* selection can fail for detached nodes */
      }
    }

    try {
      const element =
        range.startContainer.nodeType === Node.ELEMENT_NODE
          ? range.startContainer
          : range.startContainer.parentElement;
      if (element && element.scrollIntoView) {
        element.scrollIntoView({ behavior: "instant", block: "center", inline: "nearest" });
      }
      // Centre the exact word, not just the start of a long table/paragraph.
      view.requestAnimationFrame(() => {
        try {
          const rect = range.getBoundingClientRect();
          if (rect.top < 90 || rect.bottom > view.innerHeight - 90) {
            view.scrollBy({
              top: rect.top - view.innerHeight / 2,
              behavior: "instant"
            });
          }
        } catch (_) {
          /* ignore */
        }
      });
    } catch (_) {
      /* ignore */
    }

    if (view.CSS && "highlights" in view.CSS && typeof view.Highlight === "function") {
      view.CSS.highlights.set("hwgc-active", new view.Highlight(range));
    }

    // Clicking inside the shadow-DOM panel can move the document selection to
    // the panel. Re-apply the page selection after the click has settled.
    setTimeout(() => {
      if (state.activeId !== id) return;
      const current = view.getSelection();
      if (!current) return;
      current.removeAllRanges();
      try {
        current.addRange(range);
      } catch (_) {
        /* ignore */
      }
    }, 90);
  }

  // ------------------------------------------------------------------ //
  // Check pipeline
  // ------------------------------------------------------------------ //

  // Split the article at paragraph/sentence boundaries so very long pages are
  // checked in parts instead of being truncated.
  function splitForCheck(text, limit) {
    if (!text || text.length <= limit) return [{ text: text || "", offset: 0 }];
    const chunks = [];
    let start = 0;
    while (start < text.length) {
      let end = Math.min(text.length, start + limit);
      if (end < text.length) {
        const paragraph = text.lastIndexOf("\n\n", end);
        const sentence = text.lastIndexOf(". ", end);
        const cut = Math.max(paragraph, sentence);
        if (cut > start + limit * 0.5) {
          end = cut + 2;
        } else {
          const space = text.lastIndexOf(" ", end);
          if (space > start) end = space + 1;
        }
      }
      if (end <= start) end = Math.min(text.length, start + limit);
      chunks.push({ text: text.slice(start, end), offset: start });
      start = end;
    }
    return chunks;
  }

  async function mapLimit(items, limit, fn) {
    const results = new Array(items.length);
    let next = 0;
    const workers = Array.from(
      { length: Math.min(limit, items.length) },
      async () => {
        while (true) {
          const index = next;
          next += 1;
          if (index >= items.length) return;
          results[index] = await fn(items[index], index);
        }
      }
    );
    await Promise.all(workers);
    return results;
  }

  async function runCheck(overrideText = null) {
    if (state.running) return;
    state.pageKind = isGoogleDocsPage() ? "gdocs" : "wiki";
    if (!I18N.grammar && state.pageKind !== "gdocs") {
      showPanel();
      if (state.ui.banner) {
        state.ui.banner.hidden = false;
        state.ui.banner.textContent = t(
          "grammar.disabled",
          "Grammar checking is available only for Russian and English."
        );
      }
      setView("reward");
      return;
    }
    state.running = true;
    state.seq += 1;
    const seq = state.seq;
    const started = performance.now();
    state.activeId = null;
    const selection = window.getSelection();
    if (selection) selection.removeAllRanges();
    state.pageKind = isGoogleDocsPage() ? "gdocs" : "wiki";
    setView("check");
    showPanel();
    state.lastError = "";
    setChecking(true);

    try {
      await loadSettings();
      await loadUserDictionary();
      await ensureGlossary().catch((error) => {
        state.lastError = tf("error.glossary", "Glossary: {message}", {
          message: friendlyError(error)
        });
      });
      rebuildUserSets();
      const extraction =
        overrideText != null
          ? makeExtractionFromText(overrideText, "clipboard")
          : state.pageKind === "gdocs"
            ? await extractGoogleDocs()
            : extractArticle();
      state.extraction = extraction;
      state.issues = [];
      state.filter = "all";

      if (!extraction.text.trim()) {
        state.lastError = t(
          "error.noText",
          "Article text was not found on the page. Open a HoYoWiki article and try again."
        );
        state.lastCheckAt = Date.now();
        renderPanel();
        return;
      }

      const maxChars = Number(state.settings.maxChars) || DEFAULT_SETTINGS.maxChars;
      // The background service already splits a request into ~18k pieces and
      // throttles the public API.  Send everything up to its limit as one part,
      // and only split articles that exceed that limit.
      const chunkSize = Math.max(10000, maxChars - 1000);
      const chunks = splitForCheck(extraction.text, chunkSize);
      extraction.truncated = false;

      const language = resolveLanguage(extraction.text);
      state.lastLanguage = language;
      await ensureValidWords();

      const checkChunk = async (chunk) => {
        const shift = (issue) => ({
          ...issue,
          offset: issue.offset + chunk.offset
        });
        const termPromise = Promise.resolve()
          .then(() => checkTerms(chunk.text, language))
          .catch(() => []);
        const spellingPromise = Promise.resolve()
          .then(() => checkSpelling(chunk.text, language))
          .catch((error) => {
            state.lastError = tf("error.spelling", "Spelling: {message}", {
              message: error.message
            });
            return [];
          });
        const grammarPromise = state.settings.grammar
          ? (async () => {
              const request = () =>
                sendMessage({
                  type: "LT_CHECK",
                  text: chunk.text,
                  language: language === "en" ? "en-US" : "ru-RU"
                }).catch((error) => ({ ok: false, error: error.message }));
              let response = await request();
              if (!response || !response.ok) {
                await new Promise((resolve) => setTimeout(resolve, 1200));
                response = await request();
              }
              return response;
            })()
          : Promise.resolve({ ok: true, matches: [] });
        const [termIssues, spellingIssues, grammarResponse] = await Promise.all([
          termPromise,
          spellingPromise,
          grammarPromise
        ]);
        let grammarIssues = [];
        if (grammarResponse && grammarResponse.ok) {
          grammarIssues = mapLanguageTool(
            grammarResponse.matches || [],
            chunk.text,
            chunk.offset
          ).map(shift);
        } else if (grammarResponse && grammarResponse.error) {
          state.lastError = /HTTP 5\d\d|Failed to fetch/i.test(
            String(grammarResponse.error)
          )
            ? t(
                "error.partial",
                "Some parts could not be checked: the grammar server is unavailable. Try again."
              )
            : `LanguageTool: ${grammarResponse.error}`;
        }
        return [
          ...termIssues.map(shift),
          ...spellingIssues.map(shift),
          ...grammarIssues
        ];
      };

      const issueGroups = await mapLimit(chunks, 1, checkChunk);
      if (seq !== state.seq) return;

      state.issues = collapseRepeatedSpelling(
        dedupeIssues(issueGroups.flat()).filter(
          (issue) => !isIgnoredIssue(issue)
        )
      );
      state.lastParts = chunks.length;
      state.lastCheckAt = Date.now();
      state.lastElapsed = performance.now() - started;
      state.activeId = null;

      renderPanel();
      applyHighlights();
      updateBadge();
      if (state.settings.showPanelOnAuto || !state.settings.autoCheck) showPanel();
    } catch (error) {
      if (seq === state.seq) {
        state.lastError =
          state.pageKind === "gdocs"
            ? tf(
                "error.docsText",
                `Could not read the Google Docs text: {message} Click “✎” and paste the text manually.`,
                { message: error.message }
              )
            : tf("error.check", `Could not run the check: {message}`, {
                message: friendlyError(error)
              });
        state.lastCheckAt = Date.now();
        renderPanel();
      }
    } finally {
      if (seq === state.seq) {
        state.running = false;
        setChecking(false);
      }
    }
  }

  function setChecking(running) {
    if (!state.panel) return;
    const button = state.ui.panel?.querySelector("[data-action='check']");
    if (!button) return;
    button.disabled = running;
    button.setAttribute("aria-busy", running ? "true" : "false");
    button.innerHTML = running
      ? `<span class="hwgc-spinner" role="status" aria-hidden="true"></span>${escapeHtml(
          t("status.checking", "Checking…")
        )}`
      : escapeHtml(checkLabel());
  }

  function updateBadge() {
    sendMessage({ type: "UPDATE_BADGE", count: state.issues.length }).catch(() => {});
  }

  // ------------------------------------------------------------------ //
  // Auto-check / SPA navigation
  // ------------------------------------------------------------------ //

  function isEntryPage() {
    return (
      /\/(?:entry|editor)\/\d+/.test(location.pathname) ||
      /entry_page/.test(location.href)
    );
  }

  function scheduleAutoCheck() {
    if (!state.settings.autoCheck || !isEntryPage()) return;
    clearTimeout(state.autoTimer);
    state.autoTimer = setTimeout(
      hwgcSafe("auto-check", () => {
        if (!state.running) runCheck();
      }),
      2600
    );
  }

  const debouncedAutoCheck = debounce(scheduleAutoCheck, 900);

  function watchPage() {
    const observer = new MutationObserver(
      hwgcSafe("page-observer", (mutations) => {
        if (!state.settings.autoCheck) return;
        const relevant = mutations.some((mutation) => {
          const target = mutation.target;
          return !(target && target.nodeType === 1 && target.closest && target.closest("#hwgc-root"));
        });
        if (relevant) debouncedAutoCheck();
      })
    );
    observer.observe(document.documentElement, { childList: true, subtree: true });

    window.addEventListener("resize", hwgcSafe("resize", updatePanelBounds));
    setInterval(
      hwgcSafe("bounds", () => {
        if (state.panel && state.ui.panel && !state.ui.panel.hidden) {
          updatePanelBounds();
        }
      }),
      1500
    );

    setInterval(
      hwgcSafe("url-watch", () => {
        if (location.href === state.href) return;
        const previous = state.href;
        state.href = location.href;
        clearHighlights();
        state.issues = [];
        state.extraction = null;
        state.lastCheckAt = 0;
        state.lastError = "";
        // Keep the floating panel open when the user moves between HoYoWiki
        // pages (home -> article, article -> article).  Hiding it on every
        // SPA navigation made it disappear right after opening an article.
        const sameSite =
          (isWikiPage(previous) && isWikiPage(location.href)) ||
          (isGoogleDocsPage(previous) && isGoogleDocsPage(location.href));
        if (state.panel && !sameSite) {
          hidePanel();
          renderPanel();
        } else if (state.panel) {
          renderPanel();
          if (state.view === "reward") {
            window.__HWGC_REWARD__?.refresh?.();
          }
        }
        scheduleAutoCheck();
      }),
      700
    );
  }

  // ------------------------------------------------------------------ //
  // Messages / init
  // ------------------------------------------------------------------ //

  // The side panel mirrors the in-page panel.  It receives a serialised copy
  // and sends path-based events back, so both UIs share the same rendering
  // and calculation code.
  function serializePanelPayload() {
    if (!state.ui || !state.ui.panel) return null;
    const clone = state.ui.panel.cloneNode(true);
    clone.hidden = false;
    clone.removeAttribute("hidden");

    // cloneNode copies attributes, not the live value/checked properties.
    // Sync them so the side panel always mirrors what the writer typed.
    const sourceInputs = state.ui.panel?.querySelectorAll("input") || [];
    clone.querySelectorAll("input").forEach((input, index) => {
      const source = sourceInputs[index];
      if (!source) return;
      if (input.type === "checkbox" || input.type === "radio") {
        if (source.checked) input.setAttribute("checked", "");
        else input.removeAttribute("checked");
      } else {
        input.setAttribute("value", source.value);
      }
    });
    const sourceTextareas = state.ui.panel?.querySelectorAll("textarea") || [];
    clone.querySelectorAll("textarea").forEach((textarea, index) => {
      const source = sourceTextareas[index];
      if (source) textarea.textContent = source.value;
    });
    const sourceSelects = state.ui.panel?.querySelectorAll("select") || [];
    clone.querySelectorAll("select").forEach((select, index) => {
      const source = sourceSelects[index];
      if (!source) return;
      const sourceOptions = source.querySelectorAll("option");
      select.querySelectorAll("option").forEach((option, optionIndex) => {
        if (sourceOptions[optionIndex] && sourceOptions[optionIndex].selected) {
          option.setAttribute("selected", "");
        } else {
          option.removeAttribute("selected");
        }
      });
    });

    const style = state.shadow && state.shadow.querySelector("style");
    return {
      html: clone.outerHTML,
      css: style ? style.textContent : "",
      view: state.view,
      lang: I18N.lang,
      pageKind: state.pageKind,
      url: location.href
    };
  }

  function resolvePanelPath(path) {
    const root = state.ui && state.ui.panel;
    if (!root) return null;
    if (!path) return root;
    let node = root;
    for (const part of String(path).split(".")) {
      const index = Number(part);
      if (!Number.isInteger(index) || index < 0) return null;
      node = node.children[index];
      if (!node) return null;
    }
    return node;
  }

  function sidePanelAction(element) {
    const action = element.closest("[data-action]");
    return action ? action.getAttribute("data-action") : "";
  }

  function handleRuntimeMessage(message, _sender, sendResponse) {
    if (!message || typeof message !== "object") return false;
    if (message.type === "SIDE_RENDER") {
      (async () => {
        touchSidePanel();
        ensurePanel();
        syncPageKindToPanel();
        let view = message.view === "reward" ? "reward" : "check";
        if (isGoogleDocsPage()) view = "check";
        else if (view === "check" && !I18N.grammar) view = "reward";
        // Do not keep the side panel waiting for a slow API request: send the
        // current skeleton quickly, then let the normal reward-updated message
        // refresh it when the data arrives.
        await Promise.race([
          setView(view),
          new Promise((resolve) => setTimeout(resolve, 1500))
        ]);
        sendResponse({ ok: true, ...serializePanelPayload() });
      })().catch((error) => sendResponse({ ok: false, error: friendlyError(error) }));
      return true;
    }
    if (message.type === "SIDE_POPOUT") {
      (async () => {
        state.sidePanelMode = false;
        state.sidePanelOpen = false;
        state.popoutMode = true;
        state.popoutAt = Date.now();
        clearTimeout(state.sidePanelTimer);
        ensurePanel();
        syncPageKindToPanel();
        await setView(state.view);
        showPanel(true);
        sendResponse({ ok: true });
      })().catch((error) => sendResponse({ ok: false, error: friendlyError(error) }));
      return true;
    }
    if (message.type === "SIDE_HIDDEN") {
      state.sidePanelOpen = false;
      state.sidePanelMode = false;
      syncFabVisibility();
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "SIDE_PING") {
      // Heartbeat from the open side panel.  When the pings stop, the panel is
      // closed and the small button comes back.
      state.sidePanelOpen = true;
      state.sidePanelSeenAt = Date.now();
      clearTimeout(state.sidePanelTimer);
      state.sidePanelTimer = setTimeout(() => {
        state.sidePanelMode = false;
        if (Date.now() - state.sidePanelSeenAt > 6000) {
          state.sidePanelOpen = false;
        }
        syncFabVisibility();
      }, 8000);
      syncFabVisibility();
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "SIDE_EVENT") {
      (async () => {
        touchSidePanel();
        ensurePanel();
        const element = resolvePanelPath(message.path);
        if (!element) {
          sendResponse({ ok: false, error: "element-not-found" });
          return;
        }
        const action = sidePanelAction(element);
        const suppress = action === "check" || action === "paste-check";
        state.panelAction = null;
        state.suppressPanel = suppress;
        try {
          if (message.event === "click") {
            element.click();
          } else {
            if (element.type === "checkbox") element.checked = Boolean(message.checked);
            else if (message.value != null) element.value = message.value;
            element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
            if (message.event === "change") {
              element.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
            }
          }
        } finally {
          state.suppressPanel = false;
        }
        const pending = state.panelAction;
        state.panelAction = null;
        if (pending) {
          await Promise.resolve(pending).catch(() => {});
        } else {
          await sleep(120);
          const rwAction = element.closest("[data-rw-action]")
            ? element.closest("[data-rw-action]").getAttribute("data-rw-action")
            : "";
          if (
            action === "view-reward" ||
            rwAction === "refresh" ||
            rwAction === "audit-refresh"
          ) {
            await sleep(700);
          }
        }
        sendResponse({ ok: true, ...serializePanelPayload() });
      })().catch((error) => sendResponse({ ok: false, error: friendlyError(error) }));
      return true;
    }
    if (message.type === "RUN_CHECK") {
      if (message.openPanel) showPanel();
      runCheck();
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "SHOW_PANEL") {
      showPanel();
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "SHOW_REWARD") {
      if (isGoogleDocsPage()) {
        sendResponse({ ok: false, error: "reward-only-on-wiki" });
        return false;
      }
      showPanel();
      setView("reward");
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "HIDE_PANEL") {
      hidePanel();
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "GET_STATUS") {
      if (message.sidePanel) touchSidePanel();
      const source = countsBySource();
      sendResponse({
        ok: true,
        url: location.href,
        hasResult: Boolean(state.lastCheckAt),
        running: state.running,
        issues: state.issues.length,
        grammar: source.grammar,
        terms: source.term,
        spelling: source.spelling,
        severity: countsBySeverity(),
        language: state.lastLanguage,
        error: state.lastError,
        autoCheck: state.settings.autoCheck,
        pageKind: state.pageKind,
        view: state.view,
        lastCheckAt: state.lastCheckAt,
        rewardRevision:
          (window.__HWGC_REWARD__ && window.__HWGC_REWARD__.revision
            ? window.__HWGC_REWARD__.revision()
            : 0)
      });
      return false;
    }
    if (message.type === "GET_EXTRACTION") {
      sendResponse({
        ok: true,
        text: state.extraction ? state.extraction.text : "",
        length: state.extraction ? state.extraction.text.length : 0,
        segments: state.extraction ? state.extraction.segments.length : 0,
        ignoredRanges: state.extraction ? state.extraction.ignoredRanges || [] : [],
        pageKind: state.pageKind
      });
      return false;
    }
    if (message.type === "SETTINGS_CHANGED") {
      loadSettings()
        .then(() => {
          if (state.settings.autoCheck) scheduleAutoCheck();
          if (message.recheck) runCheck();
        })
        .catch((error) => hwgcWarn("settings", error));
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "USER_DICTIONARY_CHANGED") {
      loadUserDictionary()
        .then(() => {
          if (message.recheck) runCheck();
          else if (state.panel) renderPanel();
        })
        .catch((error) => hwgcWarn("dictionary", error));
      sendResponse({ ok: true });
      return false;
    }
    return false;
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    try {
      return handleRuntimeMessage(message, sender, sendResponse);
    } catch (error) {
      hwgcWarn("message", error);
      try {
        sendResponse({ ok: false, error: String(error) });
      } catch (_) {
        /* the sender is gone */
      }
      return false;
    }
  });

  async function init() {
    await loadSettings();
    await loadUserDictionary();
    state.pageKind = isGoogleDocsPage() ? "gdocs" : "wiki";
    ensurePanel();
    try {
      const stored = await chrome.storage.local.get(["panelPosition", "panelSize"]);
      if (stored && stored.panelPosition) {
        state.panelPos = stored.panelPosition;
        applyPanelPosition();
      }
      if (stored && stored.panelSize) {
        state.panelSize = stored.panelSize;
        applyPanelSize();
      }
    } catch (_) {
      /* first run */
    }
    window.addEventListener(
      "resize",
      hwgcSafe("panel-bounds-resize", () => {
        applyPanelSize();
        applyPanelPosition();
        updatePanelBounds();
      })
    );
    window.__HWGC_REWARD__?.mount();
    watchPage();
    if (state.settings.autoCheck && isEntryPage()) scheduleAutoCheck();
  }

  init().catch((error) => {
    console.debug("[HoYoWiki Reward Check] init failed:", error);
  });
})();
