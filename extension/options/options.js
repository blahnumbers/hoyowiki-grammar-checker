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

const $ = (id) => document.getElementById(id);

// Uncaught errors on extension pages are listed on chrome://extensions, which
// blocks store review.  Wrap every handler and log a warning instead.
function hwgcWarn(label, error) {
  try {
    console.debug("HWGC options: " + label, error);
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

window.addEventListener("unhandledrejection", (event) => {
  hwgcWarn("unhandled", event.reason);
  event.preventDefault();
});

window.addEventListener("error", (event) => {
  if (!(event instanceof ErrorEvent)) return;
  hwgcWarn("uncaught", event.error || event.message);
  event.preventDefault();
});

function showSave(message, isError) {
  const element = $("saveResult");
  element.textContent = message;
  element.className = `save-result${isError ? " err" : ""}`;
  if (!isError) {
    setTimeout(() => {
      if (element.textContent === message) element.textContent = "";
    }, 3500);
  }
}

function showTest(message, kind) {
  const element = $("testResult");
  element.textContent = message;
  element.className = `test-result${kind ? ` ${kind}` : ""}`;
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalisePhrase(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

let userDictionary = [];

function renderDictionary() {
  const list = $("dictList");
  const count = $("dictCount");
  count.textContent = `Слов: ${userDictionary.length}`;
  if (!userDictionary.length) {
    list.innerHTML = "";
    return;
  }
  list.innerHTML = userDictionary
    .map(
      (entry) => `
        <div class="dict-entry">
          <span class="dict-text">${escapeHtml(entry.text)}</span>
          <span class="dict-lang">${escapeHtml(entry.lang || "any")}</span>
          <button class="dict-remove" data-id="${escapeHtml(entry.id)}" title="Удалить">×</button>
        </div>`
    )
    .join("");
}

function mergeDictionary(localList, syncList) {
  const merged = [];
  const seen = new Set();
  for (const entry of [
    ...(Array.isArray(syncList) ? syncList : []),
    ...(Array.isArray(localList) ? localList : [])
  ]) {
    const key = normalisePhrase(entry && entry.text ? entry.text : "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(entry);
  }
  return merged;
}

async function loadDictionary() {
  const [local, sync] = await Promise.all([
    chrome.storage.local.get({ userDictionary: [] }),
    chrome.storage.sync.get({ userDictionary: [] }).catch(() => ({ userDictionary: [] }))
  ]);
  userDictionary = mergeDictionary(local.userDictionary, sync.userDictionary);
  if (userDictionary.length && userDictionary.length !== (local.userDictionary || []).length) {
    await chrome.storage.local.set({ userDictionary });
  }
  renderDictionary();
}

async function saveDictionary() {
  await chrome.storage.local.set({ userDictionary });
  // Synced copy survives replacing the extension with a new download.
  chrome.storage.sync.set({ userDictionary }).catch(() => {});
  renderDictionary();
  const tabs = await chrome.tabs.query({ url: "https://wiki.hoyolab.com/*" });
  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs.sendMessage(
        tab.id,
        { type: "USER_DICTIONARY_CHANGED", recheck: true },
        () => void chrome.runtime.lastError
      );
    }
  }
}

async function addDictionaryEntry() {
  const input = $("dictInput");
  const text = input.value.replace(/\s+/g, " ").trim();
  if (!text) return;
  if (text.length > 200) {
    showSave("Слишком длинная запись (максимум 200 символов).", true);
    return;
  }
  const key = normalisePhrase(text);
  if (userDictionary.some((entry) => normalisePhrase(entry.text) === key)) {
    showSave("Такое слово уже есть в словаре.", true);
    return;
  }
  userDictionary.unshift({
    id: `ud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    text,
    lang: $("dictLang").value || "any",
    addedAt: Date.now()
  });
  input.value = "";
  await saveDictionary();
  showSave("Добавлено в словарь");
}

function fill(settings) {
  $("grammar").checked = settings.grammar !== false;
  $("spelling").checked = settings.spelling !== false;
  $("terms").checked = settings.terms !== false;
  $("autoCheck").checked = settings.autoCheck === true;
  $("termEnglish").checked = settings.termEnglish !== false;
  $("termCasing").checked = settings.termCasing !== false;
  $("termSlang").checked = settings.termSlang !== false;
  $("onlyAuthorText").checked = settings.onlyAuthorText === true;
  $("includeTables").checked = settings.includeTables !== false;
  $("language").value = settings.language || "auto";
  $("maxChars").value = settings.maxChars || 120000;
  $("ltServer").value = settings.ltServer || DEFAULT_SETTINGS.ltServer;
  $("ltLevel").value = settings.ltLevel || "picky";
  $("ltApiKey").value = settings.ltApiKey || "";
  $("ignoredWords").value = settings.ignoredWords || "";
}

function collect() {
  return {
    grammar: $("grammar").checked,
    spelling: $("spelling").checked,
    terms: $("terms").checked,
    autoCheck: $("autoCheck").checked,
    termEnglish: $("termEnglish").checked,
    termCasing: $("termCasing").checked,
    termSlang: $("termSlang").checked,
    onlyAuthorText: $("onlyAuthorText").checked,
    includeTables: $("includeTables").checked,
    language: $("language").value,
    maxChars: Math.max(10000, Math.min(300000, Number($("maxChars").value) || 120000)),
    ltServer: $("ltServer").value.trim() || DEFAULT_SETTINGS.ltServer,
    ltLevel: $("ltLevel").value,
    ltApiKey: $("ltApiKey").value.trim(),
    ignoredWords: $("ignoredWords").value.trim()
  };
}

async function ensureHostPermission(serverUrl) {
  let origin;
  try {
    origin = new URL(serverUrl).origin;
  } catch (_) {
    throw new Error("Некорректный адрес LanguageTool.");
  }
  if (origin === "https://api.languagetool.org") return true;
  const pattern = `${origin}/*`;
  const contains = await chrome.permissions.contains({ origins: [pattern] });
  if (contains) return true;
  const granted = await chrome.permissions.request({ origins: [pattern] });
  if (!granted) {
    throw new Error(
      "Браузер не выдал разрешение на доступ к этому серверу. Разрешение нужно для отправки текста на LanguageTool."
    );
  }
  return true;
}

async function load() {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  fill({ ...DEFAULT_SETTINGS, ...settings });
  await loadDictionary();

  try {
    const parts = await Promise.all(
      ["glossary-1.json", "glossary-2.json"].map(async (name) => {
        const response = await fetch(chrome.runtime.getURL(`data/${name}`));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
    );
    const meta = (parts[0] && parts[0].meta) || {};
    $("glossaryStats").innerHTML = `
      <span class="stat-chip">Терминов: <b>${meta.terms || 0}</b></span>
      <span class="stat-chip">Имён и названий: <b>${meta.names || 0}</b></span>
      <span class="stat-chip">Строк корпуса: <b>${(meta.corpusRows || 0).toLocaleString("ru-RU")}</b></span>
      <span class="stat-chip">Сборка: <b>${meta.built ? new Date(meta.built).toLocaleDateString("ru-RU") : "—"}</b></span>
    `;
  } catch (error) {
    $("glossaryStats").textContent = `Не удалось прочитать глоссарий: ${error.message}`;
  }
}

async function save() {
  const values = collect();
  try {
    await ensureHostPermission(values.ltServer);
  } catch (error) {
    showSave(error.message, true);
    return false;
  }
  await chrome.storage.sync.set(values);

  const tabs = await chrome.tabs.query({ url: "https://wiki.hoyolab.com/*" });
  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs.sendMessage(tab.id, { type: "SETTINGS_CHANGED" }, () => void chrome.runtime.lastError);
    }
  }
  showSave("Сохранено");
  return true;
}

$("saveBtn").addEventListener(
  "click",
  hwgcSafe("save", () => {
    save().catch((error) => showSave(error.message, true));
  })
);

$("testBtn").addEventListener(
  "click",
  hwgcSafe("test", async () => {
    showTest("Проверяю…", "");
    let saved = false;
    try {
      saved = await save();
    } catch (error) {
      showTest(`Ошибка: ${error.message}`, "err");
      return;
    }
    if (!saved) {
      showTest("Сначала исправьте адрес сервера.", "err");
      return;
    }
    try {
      const response = await chrome.runtime.sendMessage({
        type: "LT_TEST",
        language: "ru-RU"
      });
      if (response && response.ok) {
        showTest(
          `Соединение работает. LanguageTool нашёл ${response.matches.length} замечаний в тестовой фразе.`,
          "ok"
        );
      } else {
        showTest(`Ошибка: ${(response && response.error) || "нет ответа"}`, "err");
      }
    } catch (error) {
      showTest(`Ошибка: ${error.message}`, "err");
    }
  })
);

$("resetBtn").addEventListener(
  "click",
  hwgcSafe("reset", async () => {
    await chrome.storage.sync.set(DEFAULT_SETTINGS);
    fill(DEFAULT_SETTINGS);
    showSave("Настройки сброшены");
  })
);

$("dictAddBtn").addEventListener(
  "click",
  hwgcSafe("dictionary-add", () => {
    addDictionaryEntry().catch((error) => showSave(error.message, true));
  })
);

$("dictInput").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    addDictionaryEntry().catch((error) => showSave(error.message, true));
  }
});

$("dictList").addEventListener(
  "click",
  hwgcSafe("dictionary-remove", async (event) => {
    const button = event.target.closest(".dict-remove");
    if (!button) return;
    const id = button.getAttribute("data-id");
    userDictionary = userDictionary.filter((entry) => entry.id !== id);
    await saveDictionary();
    showSave("Удалено из словаря");
  })
);

$("dictClear").addEventListener(
  "click",
  hwgcSafe("dictionary-clear", async () => {
    if (!userDictionary.length) return;
    if (!confirm("Удалить все слова из личного словаря?")) return;
    userDictionary = [];
    await saveDictionary();
    showSave("Словарь очищен");
  })
);

// ------------------------------------------------------------------ //
// Section choices made in the reward panel (content/reward.js,
// SECTION_CHOICES_KEY).  Keys are "language|category|heading".
// ------------------------------------------------------------------ //

const SECTION_CHOICES_KEY = "hwgcSectionChoices";
// Labels of the kinds in content/reward.js (RESOURCE_SECTION_OPTIONS).
const SECTION_KIND_LABELS = {
  merge: "Часть раздела выше",
  none: "Не оплачивается",
  relationships: "Relationships",
  quests: "Quest descriptions",
  source: "Obtaining",
  methods: "Ways to Obtain",
  other: "Other Ways",
  merchant: "Purchases",
  exchange: "Exchange / Shop",
  usage: "Usage",
  location: "Location",
  related: "Related Items",
  weaponAsc: "Weapon Ascension",
  charAsc: "Character Ascension",
  talentAsc: "Talent Ascension",
  forging: "Crafting / Forging",
  cooking: "Cooking",
  alchemy: "Alchemy",
  transmute: "Transmutation",
  conversion: "Conversion",
  decor: "Furnishing Crafting",
  stardust: "Stardust Exchange",
  starglitter: "Starglitter Exchange",
  genesis: "Genesis Crystal Exchange",
  available: "Available Items",
  tutorial: "Tutorials",
  exploration: "Exploration Potential",
  explorationAbility: "Exploration Ability",
  event: "Event",
  rewards: "Rewards"
};

let sectionChoices = {};

function sectionChoiceEntries() {
  return Object.entries(sectionChoices)
    .map(([key, kind]) => {
      const [lang, category, ...title] = key.split("|");
      return { key, lang, category, title: title.join("|"), kind, label: SECTION_KIND_LABELS[kind] || kind };
    })
    .sort((a, b) => `${a.lang}${a.category}${a.title}`.localeCompare(`${b.lang}${b.category}${b.title}`));
}

function renderSectionChoices() {
  const entries = sectionChoiceEntries();
  $("sectionChoiceCount").textContent = `Разделов: ${entries.length}`;
  $("sectionChoiceList").innerHTML = entries
    .map(
      (entry) => `
        <div class="dict-entry">
          <span class="dict-text">«${escapeHtml(entry.title)}» → <b>${escapeHtml(entry.label)}</b>
            <small>${escapeHtml(entry.category)}</small></span>
          <span class="dict-lang">${escapeHtml(entry.lang)}</span>
          <button class="dict-remove" data-key="${escapeHtml(entry.key)}" title="Удалить">×</button>
        </div>`
    )
    .join("");
}

async function loadSectionChoices() {
  const stored = await chrome.storage.local.get(SECTION_CHOICES_KEY);
  const value = stored[SECTION_CHOICES_KEY];
  sectionChoices = value && typeof value === "object" ? value : {};
  renderSectionChoices();
}

async function saveSectionChoices() {
  await chrome.storage.local.set({ [SECTION_CHOICES_KEY]: sectionChoices });
  renderSectionChoices();
}

$("sectionChoiceList").addEventListener(
  "click",
  hwgcSafe("section-choice-remove", async (event) => {
    const button = event.target.closest(".dict-remove");
    if (!button) return;
    const next = { ...sectionChoices };
    delete next[button.getAttribute("data-key")];
    sectionChoices = next;
    await saveSectionChoices();
    showSave("Выбор удалён");
  })
);

$("sectionChoiceClear").addEventListener(
  "click",
  hwgcSafe("section-choice-clear", async () => {
    if (!Object.keys(sectionChoices).length) return;
    if (!confirm("Удалить все выбранные разделы?")) return;
    sectionChoices = {};
    await saveSectionChoices();
    showSave("Выбранные разделы удалены");
  })
);

$("sectionChoiceCopy").addEventListener(
  "click",
  hwgcSafe("section-choice-copy", async () => {
    const text = sectionChoiceEntries()
      .map((entry) => `${entry.lang}\t${entry.category}\t${entry.title}\t${entry.label}`)
      .join("\n");
    if (!text) return;
    await navigator.clipboard.writeText(text);
    showSave("Список скопирован");
  })
);

loadSectionChoices().catch((error) => hwgcWarn("section-choices", error));

chrome.storage.onChanged.addListener((changes, area) => {
  try {
    if (area === "local" && changes[SECTION_CHOICES_KEY]) {
      const value = changes[SECTION_CHOICES_KEY].newValue;
      sectionChoices = value && typeof value === "object" ? value : {};
      renderSectionChoices();
    }
    if (area === "local" && changes.userDictionary) {
      userDictionary = Array.isArray(changes.userDictionary.newValue)
        ? changes.userDictionary.newValue
        : [];
      renderDictionary();
    }
  } catch (error) {
    hwgcWarn("storage", error);
  }
});

load().catch((error) => showSave(`Ошибка загрузки: ${error.message}`, true));
