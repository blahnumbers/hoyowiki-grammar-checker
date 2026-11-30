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

function setStatus(title, sub, kind) {
  const box = $("status");
  box.className = `status${kind ? ` ${kind}` : ""}`;
  $("statusTitle").textContent = title;
  $("statusSub").textContent = sub || "";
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
      reject(new Error("Нет активной вкладки"));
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
      setStatus("Нет ответа от страницы", "Обновите вкладку HoYoWiki/Google Docs и попробуйте снова.", "warn");
      return;
    }
    if (status.running) {
      setStatus("Идёт проверка…", "Подождите несколько секунд.", "");
      return;
    }
    const isDocs = status.pageKind === "gdocs";
    if (!status.hasResult) {
      setStatus(
        isDocs ? "Документ готов к проверке" : "Статья готова к проверке",
        isDocs
          ? "Нажмите «Проверить документ» — текст будет получен из Google Docs."
          : "Нажмите «Проверить статью» или используйте Alt+Shift+G.",
        ""
      );
      return;
    }
    const severity = status.severity || { error: 0, warning: 0, info: 0 };
    $("stats").hidden = false;
    $("statErrors").textContent = severity.error || 0;
    $("statWarnings").textContent = severity.warning || 0;
    $("statInfo").textContent = severity.info || 0;

    if (status.error) {
      setStatus("Проверка завершена с замечанием", status.error, "warn");
    } else if (status.issues === 0) {
      setStatus("Проблем не найдено", "Грамматика, орфография и термины в порядке.", "ok");
    } else {
      setStatus(
        `Найдено проблем: ${status.issues}`,
        `Грамматика: ${status.grammar} · Термины: ${status.terms} · Орфография: ${status.spelling}`,
        "warn"
      );
    }
  } catch (error) {
    setStatus(
      "Скрипт проверки не загружен",
      "Обновите вкладку HoYoWiki (F5) или перезагрузите расширение.",
      "warn"
    );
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

  const heading = document.querySelector(".head-text h1");
  if (heading) {
    heading.textContent = isDocs ? "Google Docs Проверка" : "HoYoWiki Проверка";
  }
  $("checkBtn").textContent = isDocs ? "Проверить документ" : "Проверить статью";
  $("rewardBtn").hidden = !isWiki;
  const autoRow = $("autoCheck").closest(".switch-row");
  if (autoRow) autoRow.hidden = isDocs;

  if (!supported) {
    setStatus(
      "Откройте HoYoWiki или Google Docs",
      "Расширение работает на wiki.hoyolab.com и в редакторе Google Docs.",
      "warn"
    );
    $("checkBtn").disabled = true;
    $("rewardBtn").disabled = true;
    $("stats").hidden = true;
    return;
  }

  await refreshStatus();
}

$("checkBtn").addEventListener("click", async () => {
  if (!supported) return;
  $("checkBtn").disabled = true;
  setStatus("Запускаю проверку…", "Панель результатов откроется на странице.", "");
  try {
    await ensureContentScript();
    await sendToTab({ type: "RUN_CHECK", openPanel: true });
    window.close();
  } catch (error) {
    $("checkBtn").disabled = false;
    setStatus("Не удалось запустить", "Обновите вкладку HoYoWiki и повторите.", "err");
  }
});

$("rewardBtn").addEventListener("click", async () => {
  if (!supported) return;
  $("rewardBtn").disabled = true;
  setStatus("Открываю оценку награды…", "Расчёт появится на странице статьи.", "");
  try {
    await sendToTab({ type: "SHOW_REWARD" });
    window.close();
  } catch (error) {
    $("rewardBtn").disabled = false;
    setStatus("Не удалось открыть", "Обновите вкладку HoYoWiki и повторите.", "err");
  }
});

$("optionsBtn").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("optionsLink").addEventListener("click", () => chrome.runtime.openOptionsPage());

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
            setStatus("Автопроверка включена", "Статья будет проверяться после загрузки.", "ok");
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
  setStatus("Ошибка расширения", error.message, "err");
});
