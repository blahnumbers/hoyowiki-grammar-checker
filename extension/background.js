/*
 * HoYoWiki Reward Check — background service worker.
 *
 * Responsibilities:
 *  - proxy LanguageTool requests (avoids page CORS and keeps the API key out
 *    of the page context);
 *  - chunk long articles, throttle the public API and retry HTTP 429;
 *  - keep small in-memory caches for repeated checks;
 *  - forward the keyboard shortcut to the active HoYoWiki tab;
 *  - update the toolbar badge with the issue count;
 *  - periodically refresh the Wiki Translation Check List from Google Sheets.
 */

importScripts("vendor/xlsx.full.min.js");

// Uncaught exceptions and rejections in the service worker are listed on
// chrome://extensions and block store review.  Log a warning instead.
function hwgcWarn(label, error) {
  try {
    console.debug("HWGC background: " + label, error);
  } catch (_) {
    /* console may be unavailable */
  }
}

self.addEventListener("unhandledrejection", (event) => {
  hwgcWarn("unhandled rejection", event.reason);
  event.preventDefault();
});

self.addEventListener("error", (event) => {
  hwgcWarn("uncaught", event.error || event.message);
  event.preventDefault();
});

const CHECKLIST_SHEET_ID = "10DdUtsoH2DVTnPPDLJne_2cSK7tYpBRhUCkfPMa4EBc";
const CHECKLIST_URL = `https://docs.google.com/spreadsheets/d/${CHECKLIST_SHEET_ID}/export?format=xlsx`;
const CHECKLIST_ALARM = "hwgc-refresh-translation-checklist";
const CHECKLIST_MAX_AGE_MS = 6 * 60 * 60 * 1000;

const CHECKLIST_SHEETS = {
  "Lore": {
    kind: "lore",
    scope: "module",
    module_names: ["Лор", "Lore", "Области", "Areas", "Событие", "Event"],
    localization_share: 0.7
  },
  "Game Mechanics": { kind: "game_mechanics", scope: "article" },
  "Archon Quests": { kind: "quest", scope: "dialogue" },
  "World Quests": { kind: "quest", scope: "dialogue" },
  "Anecdotes": { kind: "anecdote", scope: "dialogue" },
  "Event Quests": { kind: "quest", scope: "dialogue" },
  "Story Quests": { kind: "quest", scope: "dialogue" },
  "SelenicTribalTsarist Chronicles": { kind: "quest", scope: "dialogue" }
};

let checklistRefresh = null;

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
  showPanelOnAuto: true,
  maxChars: 120000
};

const CHUNK_LIMIT = 18000;
const REQUEST_GAP_MS = 1200;
const CACHE_LIMIT = 40;
const cache = new Map();
let lastRequestAt = 0;
let queue = Promise.resolve();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

function settings() {
  return chrome.storage.sync.get(DEFAULT_SETTINGS);
}

function serialise(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}

/** Split text at paragraph / sentence boundaries, never mid-word. */
function splitChunks(text, limit = CHUNK_LIMIT) {
  const chunks = [];
  let rest = text;
  const isWordChar = (char) => /[A-Za-zА-Яа-яЁё0-9]/.test(char || "");
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n", limit);
    if (cut < limit * 0.5) cut = rest.lastIndexOf(". ", limit);
    if (cut < limit * 0.5) cut = rest.lastIndexOf(" ", limit);
    if (cut <= 0) {
      // No separator before the limit: prefer the next separator after it
      // instead of cutting a word in half.
      const next = rest.slice(limit).search(/\s/);
      cut = next >= 0 ? limit + next : rest.length - 1;
    }
    // The boundary itself must not fall between two letters/digits.
    while (cut > 0 && isWordChar(rest[cut - 1]) && isWordChar(rest[cut])) {
      cut -= 1;
    }
    if (cut <= 0) {
      const next = rest.slice(limit).search(/\s/);
      cut = next >= 0 ? limit + next : rest.length - 1;
    }
    chunks.push(rest.slice(0, cut + 1));
    rest = rest.slice(cut + 1);
  }
  if (rest) chunks.push(rest);
  return chunks;
}

async function languageToolCheck(text, language, options) {
  const key = [language, options.ltLevel, options.ltServer, fnv1a(text)].join("|");
  const cached = cache.get(key);
  if (cached) return cached;

  if (text.length > options.maxChars) {
    return {
      ok: false,
      error: `Текст слишком длинный: ${text.length.toLocaleString("ru-RU")} символов (лимит ${options.maxChars.toLocaleString("ru-RU")}).`,
      code: "too_long"
    };
  }

  const chunks = splitChunks(text);
  const matches = [];
  let chunkStart = 0;

  for (const chunk of chunks) {
    const result = await serialise(async () => {
      const gap = REQUEST_GAP_MS - (Date.now() - lastRequestAt);
      if (gap > 0) await sleep(gap);
      lastRequestAt = Date.now();

      const body = new URLSearchParams();
      body.set("text", chunk);
      body.set("language", language);
      body.set("level", options.ltLevel || "picky");
      body.set("enabledOnly", "false");
      body.set("maxCheckTimeMillis", "20000");

      const headers = {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
      };
      if (options.ltApiKey) headers.Authorization = `Bearer ${options.ltApiKey}`;

      let response;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        response = await fetch(options.ltServer, {
          method: "POST",
          headers,
          body: body.toString()
        });
        if (response.status !== 429) break;
        await sleep(5000 * (attempt + 1));
      }

      if (!response || !response.ok) {
        let detail = "";
        try {
          detail = (await response.text()).slice(0, 300);
        } catch (_) {
          /* ignore */
        }
        throw new Error(
          `LanguageTool HTTP ${response ? response.status : "?"}${detail ? `: ${detail}` : ""}`
        );
      }
      return response.json();
    }).catch((error) => ({ __error: error }));

    if (result && result.__error) {
      return {
        ok: false,
        error:
          result.__error.message ||
          "Не удалось связаться с LanguageTool. Проверьте интернет или адрес сервера в настройках.",
        code: "network"
      };
    }

    for (const match of result.matches || []) {
      matches.push({ ...match, offset: match.offset + chunkStart });
    }
    chunkStart += chunk.length;
  }

  const payload = { ok: true, matches, language, chunks: chunks.length };
  cache.set(key, payload);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  return payload;
}

function checklistNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value).trim().replace(/,/g, ".");
  if (!text) return null;
  const number = Number.parseFloat(text);
  return Number.isFinite(number) ? number : null;
}

function checklistEntryId(value) {
  const number = checklistNumber(value);
  if (number === null || number <= 0) return null;
  return Math.trunc(number);
}

function parseChecklistWorkbook(buffer) {
  const workbook = XLSX.read(new Uint8Array(buffer), { type: "array" });
  const result = {
    source: CHECKLIST_URL,
    generated_at: new Date().toISOString(),
    sheets: {},
    by_entry: {}
  };

  for (const [sheetName, meta] of Object.entries(CHECKLIST_SHEETS)) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;
    const rows = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: false
    });
    if (!rows.length) continue;

    const header = rows[0] || [];
    const columnIndex = (needle) =>
      header.findIndex(
        (cell) => typeof cell === "string" && cell.toLowerCase().includes(needle.toLowerCase())
      );
    const notesColumn = columnIndex("Sources or Notes");
    const localizationColumn = columnIndex("reward for localization");
    const dialogueColumn = columnIndex("reward for dialogue");
    const additionalColumn = columnIndex("additional reward");
    let rewardColumn = columnIndex("reward");
    if (
      rewardColumn >= 0 &&
      String(header[rewardColumn] || "").trim().toLowerCase() !== "reward"
    ) {
      rewardColumn = -1;
    }

    let group = "";
    const sheetRows = [];
    for (let index = 1; index < rows.length; index += 1) {
      const row = rows[index] || [];
      const rawName = row[0];
      if (rawName === null || rawName === undefined || String(rawName).trim() === "") continue;
      const name = String(rawName).trim();
      const entryId = checklistEntryId(row[1]);
      if (entryId === null) {
        group = name;
        continue;
      }
      const record = {
        sheet: sheetName,
        kind: meta.kind,
        scope: meta.scope,
        group,
        name,
        entry_id: entryId
      };
      const cell = (column) => (column >= 0 && column < row.length ? row[column] : null);
      if (rewardColumn >= 0) record.reward = checklistNumber(cell(rewardColumn));
      if (localizationColumn >= 0) {
        record.localization = checklistNumber(cell(localizationColumn));
      }
      if (dialogueColumn >= 0) record.dialogue = checklistNumber(cell(dialogueColumn));
      if (additionalColumn >= 0) {
        record.additional = checklistNumber(cell(additionalColumn));
      }
      const notes = cell(notesColumn);
      if (typeof notes === "string" && notes.trim()) record.notes = notes.trim();
      sheetRows.push(record);
    }

    result.sheets[sheetName] = { meta, rows: sheetRows };
    for (const record of sheetRows) {
      const key = String(record.entry_id);
      if (!result.by_entry[key]) result.by_entry[key] = [];
      result.by_entry[key].push(record);
    }
  }

  return result;
}

async function refreshTranslationChecklist() {
  if (checklistRefresh) return checklistRefresh;
  checklistRefresh = (async () => {
    try {
      // The sheet is public: fetch it without the browser's Google cookies.
      // With them, Google can answer a signed-in session with a redirect to
      // its sign-in page (ServiceLogin), which a background fetch cannot
      // follow (CORS), and the check list never loaded.
      const response = await fetch(CHECKLIST_URL, {
        credentials: "omit",
        cache: "no-store"
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      const data = parseChecklistWorkbook(buffer);
      const entries = Object.keys(data.by_entry).length;
      if (entries < 100) throw new Error(`слишком мало записей: ${entries}`);
      await chrome.storage.local.set({
        translationChecklist: data,
        translationChecklistMeta: {
          generated_at: data.generated_at,
          entries,
          source: data.source,
          error: ""
        }
      });
      return { ok: true, entries, generated_at: data.generated_at };
    } catch (error) {
      const previous = await chrome.storage.local.get("translationChecklistMeta");
      const meta = {
        ...(previous.translationChecklistMeta || {}),
        error: String(error && error.message ? error.message : error),
        checked_at: new Date().toISOString()
      };
      await chrome.storage.local.set({ translationChecklistMeta: meta });
      return { ok: false, error: meta.error };
    } finally {
      checklistRefresh = null;
    }
  })();
  return checklistRefresh;
}

async function refreshChecklistIfStale(maxAgeMs = CHECKLIST_MAX_AGE_MS) {
  const stored = await chrome.storage.local.get([
    "translationChecklist",
    "translationChecklistMeta"
  ]);
  const meta = stored.translationChecklistMeta || null;
  const generated = meta && meta.generated_at ? Date.parse(meta.generated_at) : 0;
  const fresh =
    stored.translationChecklist &&
    generated &&
    Date.now() - generated < maxAgeMs &&
    maxAgeMs > 0;
  if (fresh) return { ok: true, cached: true, meta };
  const result = await refreshTranslationChecklist();
  return { ...result, cached: false };
}

function ensureChecklistAlarm() {
  chrome.alarms.create(CHECKLIST_ALARM, {
    periodInMinutes: 360,
    delayInMinutes: 1
  });
}

function handleMessage(message, sender, sendResponse) {
  if (!message || typeof message !== "object") return false;

  // The floating ✓ button asks to open the docked side panel instead of the
  // small in-page window.
  if (message.type === "OPEN_SIDE_PANEL") {
    const tabId = sender && sender.tab ? sender.tab.id : null;
    if (!tabId || !chrome.sidePanel || !chrome.sidePanel.open) {
      sendResponse({ ok: false });
      return false;
    }
    chrome.sidePanel
      .open({ tabId })
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  // "Pop out" in the side panel: the content script shows the floating
  // window, then the docked panel is closed (disable + re-enable for the tab).
  if (message.type === "CLOSE_SIDE_PANEL") {
    const tabId = message.tabId || (sender && sender.tab ? sender.tab.id : null);
    const windowId =
      message.windowId || (sender && sender.tab ? sender.tab.windowId : null);
    if (!chrome.sidePanel) {
      sendResponse({ ok: false });
      return false;
    }

    // Chrome 141+ has sidePanel.close().  It closes the panel without
    // disabling it, so the toolbar icon keeps working afterwards.
    const closeWithApi = () => {
      if (typeof chrome.sidePanel.close !== "function") {
        return Promise.resolve(false);
      }
      // A tab-scoped panel closes with tabId.  A global panel may need the
      // window id instead, so try both before falling back to setOptions.
      const attempts = [];
      if (tabId) attempts.push({ tabId });
      if (windowId) attempts.push({ windowId });
      if (!attempts.length) attempts.push({});
      return attempts.reduce(
        (chain, options) =>
          chain.then((closed) =>
            closed
              ? true
              : chrome.sidePanel
                  .close(options)
                  .then(() => true)
                  .catch(() => false)
          ),
        Promise.resolve(false)
      );
    };

    // Older Chrome: temporarily disable the panel, which closes it, then
    // enable it again for the tab.
    const closeLegacy = () => {
      if (!tabId || !chrome.sidePanel.setOptions) return Promise.resolve(false);
      return chrome.sidePanel
        .setOptions({ tabId, enabled: false })
        .then(() => new Promise((resolve) => setTimeout(resolve, 250)))
        .then(() =>
          chrome.sidePanel.setOptions({
            tabId,
            enabled: true,
            path: "sidepanel/sidepanel.html"
          })
        )
        .then(() => true)
        .catch(() => false);
    };

    closeWithApi()
      .then((closed) => (closed ? true : closeLegacy()))
      .then((closed) => sendResponse({ ok: Boolean(closed) }))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message.type === "LT_CHECK") {
    settings()
      .then((store) =>
        languageToolCheck(String(message.text || ""), message.language || "ru-RU", {
          ...DEFAULT_SETTINGS,
          ...store
        })
      )
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: String(error), code: "internal" }));
    return true;
  }

  if (message.type === "LT_TEST") {
    settings()
      .then((store) =>
        languageToolCheck(
          message.language === "en-US"
            ? "This are a test sentence with a error."
            : "Это тестовый текст с ашибкой и ошибкой в течении дня.",
          message.language || "ru-RU",
          { ...DEFAULT_SETTINGS, ...store }
        )
      )
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message.type === "GET_SETTINGS") {
    settings()
      .then(sendResponse)
      .catch((error) => {
        hwgcWarn("settings", error);
        try {
          sendResponse({ ...DEFAULT_SETTINGS });
        } catch (_) {
          /* the sender is gone */
        }
      });
    return true;
  }

  if (message.type === "REFRESH_CHECKLIST") {
    refreshChecklistIfStale(Number(message.maxAgeMs) || 0)
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message.type === "GET_CHECKLIST_META") {
    chrome.storage.local
      .get(["translationChecklistMeta", "translationChecklist"])
      .then((store) =>
        sendResponse({
          meta: store.translationChecklistMeta || null,
          entries: store.translationChecklist
            ? Object.keys(store.translationChecklist.by_entry || {}).length
            : 0
        })
      )
      .catch(() => sendResponse({ meta: null, entries: 0 }));
    return true;
  }

  if (message.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "UPDATE_BADGE") {
    const count = Number(message.count) || 0;
    const tabId = sender.tab && sender.tab.id;
    if (tabId) {
      chrome.action.setBadgeBackgroundColor({ tabId, color: count ? "#c0392b" : "#2e7d32" });
      chrome.action.setBadgeText({ tabId, text: count ? String(Math.min(count, 999)) : "" });
      chrome.action.setTitle({
        tabId,
        title: count
          ? `HoYoWiki Reward Check — найдено проблем: ${count}`
          : "HoYoWiki Reward Check — проблем не найдено"
      });
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  try {
    return handleMessage(message, sender, sendResponse);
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

chrome.commands.onCommand.addListener(async (command) => {
  try {
    if (command !== "check-article") return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "RUN_CHECK", openPanel: true });
    } catch (_) {
      // Content script is not present (not a HoYoWiki page or still loading).
    }
  } catch (error) {
    hwgcWarn("command", error);
  }
});

// Defaults are merged by chrome.storage.sync.get(DEFAULT_SETTINGS) at every
// call site, so there is no need to write them on install. Writing them can
// race with a value set immediately after startup.

// Settings that are gone: "Ignored words" joined the personal dictionary;
// the per-check term switches went with the slang check.  The words move
// into the dictionary once, then the old keys are removed.
const RETIRED_SETTINGS = ["ignoredWords", "termEnglish", "termCasing", "termSlang"];

function dictionaryKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

async function migrateRetiredSettings() {
  const stored = await chrome.storage.sync.get(RETIRED_SETTINGS);
  if (!RETIRED_SETTINGS.some((key) => key in stored)) return;
  const words = String(stored.ignoredWords || "")
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (words.length) {
    const [local, sync] = await Promise.all([
      chrome.storage.local.get({ userDictionary: [] }),
      chrome.storage.sync.get({ userDictionary: [] })
    ]);
    const merged = [];
    const seen = new Set();
    for (const entry of [
      ...(Array.isArray(sync.userDictionary) ? sync.userDictionary : []),
      ...(Array.isArray(local.userDictionary) ? local.userDictionary : [])
    ]) {
      const key = dictionaryKey(entry && entry.text);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(entry);
    }
    for (const word of words) {
      const key = dictionaryKey(word);
      if (!key || seen.has(key) || word.length > 200) continue;
      seen.add(key);
      merged.push({
        id: `ud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        text: word,
        lang: "any",
        addedAt: Date.now()
      });
    }
    await chrome.storage.local.set({ userDictionary: merged });
    await chrome.storage.sync.set({ userDictionary: merged }).catch(() => {});
  }
  await chrome.storage.sync.remove(RETIRED_SETTINGS);
}

// Clicking the toolbar icon opens the docked side panel instead of a popup.
// The panel is opened per tab (not per window), which is what lets Chrome hide
// it on unrelated sites and restore it on HoYoWiki / Google Docs.
function setupSidePanel() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {
        /* older Chrome or managed policy */
      });
  }
}
setupSidePanel();

const SIDE_PANEL_PATH = "sidepanel/sidepanel.html";
// setOptions navigates an already open panel, so calling it on every URL or
// status update can reload the panel while the editor is opening and leave it
// blank.  Remember the last state per tab and only change it when needed.
const sidePanelSync = new Map();

function sidePanelTabSupported(url) {
  return (
    /^https:\/\/wiki\.hoyolab\.com\//.test(url || "") ||
    /^https:\/\/docs\.google\.com\/document\//.test(url || "")
  );
}

function syncSidePanelTab(tabId, url, force = false) {
  if (!chrome.sidePanel || !chrome.sidePanel.setOptions) return;
  if (tabId == null || tabId < 0) return;
  const supported = sidePanelTabSupported(url);
  const syncKey = supported ? "on" : "off";
  // A tab switch must re-apply the options even when the support state did not
  // change: it restores a panel that Chrome hid on an unrelated tab and hides
  // a panel that was opened globally.  Navigation within a tab keeps the cache
  // so the open panel is not reloaded (the editor used to go blank).
  if (!force && sidePanelSync.get(tabId) === syncKey) return;
  sidePanelSync.set(tabId, syncKey);
  chrome.sidePanel
    .setOptions({
      tabId,
      path: SIDE_PANEL_PATH,
      enabled: supported
    })
    .then(() => {
      if (supported) return undefined;
      // Disabling hides a tab-scoped panel.  A panel opened globally (older
      // builds, open({windowId})) is not affected by per-tab options, so close
      // it explicitly when the active tab is not supported.
      if (typeof chrome.sidePanel.close !== "function") return undefined;
      return chrome.tabs
        .get(tabId)
        .then((tab) => {
          if (!tab || !tab.active) return undefined;
          return Promise.resolve(chrome.sidePanel.close({ tabId }))
            .catch(() => {})
            .then(() =>
              Promise.resolve(
                chrome.sidePanel.close({ windowId: tab.windowId })
              ).catch(() => {})
            );
        })
        .catch(() => undefined);
    })
    .catch(() => {
      /* the tab may be gone or the API is unavailable */
      sidePanelSync.delete(tabId);
    });
}

function syncSidePanelAllTabs() {
  if (!chrome.tabs || !chrome.tabs.query) return;
  chrome.tabs
    .query({})
    .then((tabs) => {
      for (const tab of tabs) syncSidePanelTab(tab.id, tab.url);
    })
    .catch(() => {});
}

if (chrome.tabs && chrome.tabs.onActivated) {
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    chrome.tabs
      .get(tabId)
      .then((tab) => syncSidePanelTab(tabId, tab && tab.url, true))
      .catch(() => syncSidePanelTab(tabId, "", true));
  });
}

if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (!changeInfo.url && changeInfo.status !== "complete") return;
    syncSidePanelTab(tabId, (tab && tab.url) || changeInfo.url || "");
  });
}

if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => sidePanelSync.delete(tabId));
}

syncSidePanelAllTabs();

// A panel can also be opened globally (toolbar icon or keyboard) while the
// active tab is not HoYoWiki/Google Docs.  Per-tab options cannot close such a
// panel, so close it as soon as Chrome reports that it was opened.
if (chrome.sidePanel && chrome.sidePanel.onOpened) {
  chrome.sidePanel.onOpened.addListener((info) => {
    const windowId = info && info.windowId;
    // Wait a moment: a new tab may still be committing its URL, and host
    // permissions only expose URLs for the supported sites.  Re-check before
    // closing so opening the panel on an article is never treated as an
    // unrelated site.
    setTimeout(() => {
      chrome.tabs
        .query(windowId ? { active: true, windowId } : { active: true, currentWindow: true })
        .then(([tab]) => {
          if (!tab || sidePanelTabSupported(tab.url)) return;
          if (chrome.sidePanel.setOptions) {
            chrome.sidePanel
              .setOptions({ tabId: tab.id, enabled: false })
              .catch(() => {});
          }
          if (typeof chrome.sidePanel.close !== "function") return;
          return Promise.resolve(
            chrome.sidePanel.close({ windowId: tab.windowId })
          ).catch(() => {});
        })
        .catch(() => {});
    }, 500);
  });
}

// Fallback when openPanelOnActionClick is unavailable (or a policy resets it).
// The panel is opened for the tab, so Chrome can hide it on other sites.
if (chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener((tab) => {
    try {
      if (!chrome.sidePanel || !chrome.sidePanel.open) return;
      if (!sidePanelTabSupported(tab && tab.url)) return;
      const tabId = tab && tab.id;
      if (tabId == null) return;
      Promise.resolve(
        chrome.sidePanel.setOptions({
          tabId,
          path: SIDE_PANEL_PATH,
          enabled: true
        })
      )
        .then(() => chrome.sidePanel.open({ tabId }))
        .catch(() => {});
    } catch (error) {
      hwgcWarn("action", error);
    }
  });
}

// The Wiki Translation Check List is updated continuously, so refresh it in
// the background.  The content script falls back to the bundled JSON if the
// stored copy is missing.
try {
  ensureChecklistAlarm();
} catch (error) {
  hwgcWarn("alarm", error);
}
refreshChecklistIfStale(CHECKLIST_MAX_AGE_MS).catch(() => {});

chrome.alarms.onAlarm.addListener((alarm) => {
  try {
    if (alarm.name !== CHECKLIST_ALARM) return;
    refreshTranslationChecklist().catch(() => {});
  } catch (error) {
    hwgcWarn("alarm-tick", error);
  }
});

chrome.runtime.onInstalled.addListener(() => {
  try {
    setupSidePanel();
    ensureChecklistAlarm();
    refreshTranslationChecklist().catch(() => {});
    migrateRetiredSettings().catch((error) => hwgcWarn("migrate-settings", error));
  } catch (error) {
    hwgcWarn("installed", error);
  }
});

chrome.runtime.onStartup.addListener(() => {
  try {
    setupSidePanel();
    ensureChecklistAlarm();
    refreshChecklistIfStale(CHECKLIST_MAX_AGE_MS).catch(() => {});
    migrateRetiredSettings().catch((error) => hwgcWarn("migrate-settings", error));
  } catch (error) {
    hwgcWarn("startup", error);
  }
});
