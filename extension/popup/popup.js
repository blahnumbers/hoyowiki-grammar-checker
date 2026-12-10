const DEFAULT_SETTINGS = {
  autoCheck: false,
  grammar: true,
  spelling: true,
  terms: true,
  language: "auto"
};

const $ = (id) => document.getElementById(id);

function hwgcWarn(label, error) {
  try {
    console.debug("HWGC popup: " + label, error);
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

let activeTabId = null;
let supported = false;

function setStatus(title, kind) {
  const box = $("status");
  box.className = `status${kind ? ` ${kind}` : ""}`;
  $("statusTitle").textContent = title;
}

function fillControls(settings) {
  $("language").value = settings.language || "auto";
  $("grammar").checked = settings.grammar !== false;
  $("spelling").checked = settings.spelling !== false;
  $("terms").checked = settings.terms !== false;
  $("autoCheck").checked = settings.autoCheck === true;
}

function sendToTab(message) {
  return new Promise((resolve, reject) => {
    if (!activeTabId) {
      reject(new Error(tr("Нет активной вкладки", "No active tab")));
      return;
    }
    chrome.tabs.sendMessage(activeTabId, message, (response) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(response);
    });
  });
}

async function ensureContentScript() {
  try {
    return await sendToTab({ type: "GET_STATUS" });
  } catch (firstError) {
    if (!activeTabId) throw firstError;
    // Tab may have been opened before the extension was installed/reloaded.
    try {
      await chrome.scripting.insertCSS({
        target: { tabId: activeTabId },
        files: ["content/content.css"]
      });
    } catch (_) {
      /* CSS may already be present */
    }
    await chrome.scripting.executeScript({
      target: { tabId: activeTabId },
      files: ["vendor/nspell.bundle.js", "content/content.js"]
    });
    await new Promise((resolve) => setTimeout(resolve, 350));
    return await sendToTab({ type: "GET_STATUS" });
  }
}

async function refreshStatus() {
  if (!supported) return;
  try {
    const status = await ensureContentScript();
    if (!status || !status.ok) {
      setStatus(tr("Нет ответа от страницы: обновите вкладку", "The page does not answer: reload the tab"), "warn");
      return;
    }
    if (status.running) {
      setStatus(tr("Идёт проверка…", "Checking…"), "");
      return;
    }
    if (!status.hasResult) {
      setStatus(tr("Готово к проверке", "Ready to check"), "");
      return;
    }
    if (status.error) setStatus(status.error, "warn");
    else if (status.issues === 0) setStatus(tr("Проблем не найдено", "No issues found"), "ok");
    else setStatus(`${tr("Найдено проблем", "Issues found")}: ${status.issues}`, "warn");
  } catch (error) {
    setStatus(tr("Обновите вкладку (F5) или перезагрузите расширение", "Reload the tab (F5) or the extension"), "warn");
  }
}

async function saveSetting(key, value) {
  await chrome.storage.sync.set({ [key]: value });
  try {
    await sendToTab({ type: "SETTINGS_CHANGED" });
  } catch (_) {
    /* the page may not have the content script yet */
  }
}

async function init() {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  fillControls(stored);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab && tab.id;
  const url = (tab && tab.url) || "";
  const isWiki = /^https:\/\/wiki\.hoyolab\.com\//.test(url);
  const isDocs = /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\//.test(url);
  supported = isWiki || isDocs;

  const heading = document.querySelector(".head h1");
  if (heading) heading.textContent = isDocs ? "Google Docs Check" : "HoYoWiki Reward Check";
  $("checkBtn").textContent = isDocs ? tr("Проверить документ", "Check document") : tr("Проверить статью", "Check entry");
  $("rewardBtn").hidden = !isWiki;
  const autoRow = $("autoCheck").closest(".switch-row");
  if (autoRow) autoRow.hidden = isDocs;

  if (!supported) {
    setStatus(tr("Откройте HoYoWiki или Google Docs", "Open HoYoWiki or Google Docs"), "warn");
    $("checkBtn").disabled = true;
    $("rewardBtn").disabled = true;
    return;
  }

  await refreshStatus();
}

$("checkBtn").addEventListener("click", async () => {
  if (!supported) return;
  $("checkBtn").disabled = true;
  setStatus(tr("Запускаю проверку…", "Starting the check…"), "");
  try {
    await ensureContentScript();
    await sendToTab({ type: "RUN_CHECK", openPanel: true });
    window.close();
  } catch (error) {
    $("checkBtn").disabled = false;
    setStatus(tr("Не удалось запустить: обновите вкладку", "Could not start: reload the tab"), "err");
  }
});

$("rewardBtn").addEventListener("click", async () => {
  if (!supported) return;
  $("rewardBtn").disabled = true;
  setStatus(tr("Открываю награду…", "Opening the reward…"), "");
  try {
    await sendToTab({ type: "SHOW_REWARD" });
    window.close();
  } catch (error) {
    $("rewardBtn").disabled = false;
    setStatus(tr("Не удалось открыть: обновите вкладку", "Could not open: reload the tab"), "err");
  }
});

$("optionsBtn").addEventListener("click", () => chrome.runtime.openOptionsPage());

$("language").addEventListener(
  "change",
  hwgcSafe("language", (event) => saveSetting("language", event.target.value))
);
for (const key of ["grammar", "spelling", "terms", "autoCheck"]) {
  $(key).addEventListener(
    "change",
    hwgcSafe(key, (event) => {
      saveSetting(key, event.target.checked)
        .then(() => {
          if (key === "autoCheck" && event.target.checked) {
            setStatus(tr("Автопроверка включена", "Check on open is on"), "ok");
          }
        })
        .catch((error) => hwgcWarn("setting", error));
    })
  );
}

chrome.storage.onChanged.addListener((changes, area) => {
  try {
    if (area !== "sync") return;
    const patch = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (changes[key]) patch[key] = changes[key].newValue;
    }
    if (Object.keys(patch).length) {
      chrome.storage.sync
        .get(DEFAULT_SETTINGS)
        .then(fillControls)
        .catch((error) => hwgcWarn("storage", error));
    }
  } catch (error) {
    hwgcWarn("storage", error);
  }
});

init().catch((error) => {
  setStatus(`${tr("Ошибка расширения", "Extension error")}: ${error.message}`, "err");
});
