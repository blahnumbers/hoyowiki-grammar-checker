(() => {
  const root = document.getElementById("side-root");
  if (!root) return;
  const shadow = root.attachShadow({ mode: "open" });

  function hwgcWarn(label, error) {
    try {
      console.debug("HWGC side panel: " + label, error);
    } catch (_) {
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

  function addChromeListener(event, label, handler) {
    try {
      if (event && typeof event.addListener === "function") {
        event.addListener(hwgcSafe(label, handler));
      }
    } catch (error) {
      hwgcWarn(label, error);
    }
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

  const SUPPORTED_URL = (url) =>
    /^https:\/\/wiki\.hoyolab\.com\//.test(url || "") ||
    /^https:\/\/docs\.google\.com\/document\//.test(url || "");

  const FIT_CSS = `
    :host { all: initial; }
    .hwgc-panel {
      position: static !important;
      inset: auto !important;
      width: 100% !important;
      max-width: none !important;
      max-height: none !important;
      height: 100% !important;
      border-radius: 0 !important;
      border: 0 !important;
      box-shadow: none !important;
      display: flex !important;
      flex-direction: column !important;
      overflow: hidden !important;
      z-index: auto !important;
    }
    .hwgc-panel > .hwgc-head,
    .hwgc-panel > .hwgc-views { flex: 0 0 auto; }
    .hwgc-panel [data-action="close"] { display: none !important; }
    .hwgc-panel [data-action="dock"] { display: none !important; }
    .hwgc-panel { resize: none !important; }
    .hwgc-panel .hwgc-head { cursor: default !important; }
    .side-popout {
      flex: 0 0 auto;
      margin-left: auto;
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      border: 1px solid rgba(255, 255, 255, 0.28);
      border-radius: 6px;
      background: #6d82ed;
      color: #fff;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
      cursor: pointer;
      padding: 0;
      line-height: 0;
    }
    .side-popout svg { display: block; margin: 0; }
    .side-popout:hover { background: #8ea6ff; }
  `;

  const NOTICE_CSS = `
    :host { all: initial; }
    .side-notice {
      height: 100%;
      padding: 22px 18px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 10px;
      color: #e9eef8;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      background: radial-gradient(900px 400px at 100% -10%, rgba(109,130,237,.14), transparent 60%), #0c1220;
    }
    .side-notice h1 { margin: 0; font-size: 16px; }
    .side-notice p { margin: 0; color: #9fb0c8; }
    .side-notice small { color: #7f8ca3; overflow-wrap: anywhere; }
    .side-notice button {
      align-self: flex-start;
      margin-top: 4px;
      border: 0;
      cursor: pointer;
      padding: 7px 11px;
      border-radius: 8px;
      color: #1a2130;
      background: linear-gradient(135deg, #9db4ff, #6d82ed);
      font: inherit;
      font-weight: 700;
    }
  `;

  const SCROLL_SELECTORS = [
    ".hwgc-issues",
    ".hwgc-rw-list",
    ".hwgc-panel"
  ];

  let activeTabId = null;
  let currentView = "reward";
  let pending = false;
  let refreshing = false;
  let refreshQueued = false;
  let refreshQueuedForce = false;
  let lastStatusKey = "";
  let queue = Promise.resolve();
  let inputTimer = null;
  let pendingInput = null;

  let isRussian = /^ru\b/i.test(navigator.language || "");
  let sideLang = isRussian ? "ru-ru" : "en-us";

  const SIDE_TEXT = {
    "en-us": {
      notReady: "The panel is not ready yet. Reload the page and try again.",
      openArticle:
        "Open a HoYoWiki article or a Google Docs document. The panel will connect to the active tab automatically.",
      refresh: "Refresh",
      loading: "Loading…",
      openWindow: "Open as a window",
      renderFail: "Could not render the panel.",
      checking: "Checking…"
    },
    "ru-ru": {
      notReady: "Панель ещё не готова. Обновите страницу и попробуйте снова.",
      openArticle:
        "Откройте статью HoYoWiki или документ Google Docs. Панель подключится к активной вкладке автоматически.",
      refresh: "Обновить",
      loading: "Загрузка…",
      openWindow: "Открыть как окно",
      renderFail: "Не удалось отрисовать панель.",
      checking: "Проверяю…"
    },
  };

  function sideText(key) {
    const dict = SIDE_TEXT[sideLang] || SIDE_TEXT["en-us"];
    return (dict && dict[key]) || SIDE_TEXT["en-us"][key] || "";
  }

  function readableError(value) {
    const text = String(value == null ? "" : value);
    if (/Cannot read properties of (null|undefined)/i.test(text)) {
      return sideText("notReady");
    }
    return text;
  }

  function noticeText(error) {
    const title = "HoYoWiki / Google Docs";
    const text = sideText("openArticle");
    const button = sideText("refresh");
    return { title, text, button, error: readableError(error) };
  }

  function showNotice(error) {
    const text = noticeText(error);
    shadow.innerHTML = `<style>${NOTICE_CSS}</style>
      <div class="side-notice">
        <h1>${text.title}</h1>
        <p>${text.text}</p>
        ${text.error ? `<small>${escapeHtml(text.error)}</small>` : ""}
        <button data-side-action="refresh">${text.button}</button>
      </div>`;
  }

  function showLoading() {
    const text = sideText("loading");
    shadow.innerHTML = `<style>${NOTICE_CSS}</style>
      <div class="side-notice"><p>${text}</p></div>`;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pathOf(element, panel) {
    if (!element || !panel || element === panel) return "";
    const parts = [];
    let node = element;
    while (node && node !== panel) {
      const parent = node.parentElement;
      if (!parent) return "";
      parts.unshift(Array.prototype.indexOf.call(parent.children, node));
      node = parent;
    }
    return node === panel ? parts.join(".") : "";
  }

  function elementAtPath(panel, path) {
    if (!panel) return null;
    if (!path) return panel;
    let node = panel;
    for (const part of String(path).split(".")) {
      const index = Number(part);
      if (!Number.isInteger(index) || index < 0) return null;
      node = node.children[index];
      if (!node) return null;
    }
    return node;
  }

  function snapshotUi(panel) {
    const active = shadow.activeElement;
    const focusPath = active && panel.contains(active) ? pathOf(active, panel) : "";
    const selection =
      active && "selectionStart" in active && typeof active.selectionStart === "number"
        ? { start: active.selectionStart, end: active.selectionEnd }
        : null;
    const scrolls = {};
    for (const selector of SCROLL_SELECTORS) {
      const element = shadow.querySelector(selector);
      if (element) scrolls[selector] = element.scrollTop;
    }
    const details = [...shadow.querySelectorAll("details")]
      .filter((element) => element.open)
      .map((element) => pathOf(element, panel))
      .filter(Boolean);
    return { focusPath, selection, scrolls, details };
  }

  function restoreUi(panel, snapshot) {
    if (!panel) return;
    for (const [selector, top] of Object.entries(snapshot.scrolls || {})) {
      const element = shadow.querySelector(selector);
      if (element) element.scrollTop = top;
    }
    for (const path of snapshot.details || []) {
      const element = elementAtPath(panel, path);
      if (element && element.tagName === "DETAILS") element.open = true;
    }
    if (snapshot.focusPath) {
      const element = elementAtPath(panel, snapshot.focusPath);
      if (element && typeof element.focus === "function") {
        try {
          element.focus({ preventScroll: true });
          if (snapshot.selection && "setSelectionRange" in element) {
            element.setSelectionRange(snapshot.selection.start, snapshot.selection.end);
          }
        } catch (_) {
        }
      }
    }
  }

  function addPopoutButton() {
    const panel = shadow.querySelector(".hwgc-panel");
    if (!panel) return;
    const head = panel.querySelector(".hwgc-head");
    if (!head) return;
    const existing = head.querySelector(".side-popout");
    if (existing) {
      existing.title = sideText("openWindow");
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "side-popout";
    button.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h5v5"/><path d="M14 2 8 8"/><path d="M13 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4"/></svg>`;
    button.title = sideText("openWindow");
    button.addEventListener("click", async () => {
      try {
        await sendToTab({ type: "SIDE_POPOUT" });
      } catch (_) {
      }
      let windowId = null;
      try {
        const win = await chrome.windows.getCurrent();
        windowId = win && win.id ? win.id : null;
      } catch (_) {
      }
      try {
        await chrome.runtime.sendMessage({
          type: "CLOSE_SIDE_PANEL",
          tabId: activeTabId,
          windowId
        });
      } catch (_) {
      }
      try {
        if (chrome.sidePanel && chrome.sidePanel.close) {
          await chrome.sidePanel.close(
            activeTabId ? { tabId: activeTabId } : windowId ? { windowId } : {}
          );
        }
      } catch (_) {
      }
    });
    const close = head.querySelector('[data-action="close"]');
    if (close) head.insertBefore(button, close);
    else head.appendChild(button);
  }

  function renderPanel(payload) {
    const previousPanel = shadow.querySelector(".hwgc-panel");
    const snapshot = previousPanel ? snapshotUi(previousPanel) : { scrolls: {}, details: [] };
    shadow.innerHTML = `<style>${payload.css || ""}${FIT_CSS}</style>${payload.html || ""}`;
    const panel = shadow.querySelector(".hwgc-panel");
    if (!panel) {
      showNotice(sideText("renderFail"));
      return;
    }
    panel.hidden = false;
    panel.removeAttribute("hidden");
    if (payload.view) currentView = payload.view;
    if (payload.lang) {
      sideLang = String(payload.lang).toLowerCase();
      isRussian = /^ru/i.test(payload.lang);
    }
    restoreUi(panel, snapshot);
    addPopoutButton();
    const title = panel.querySelector(".hwgc-title");
    const label = title && (title.dataset.title || title.textContent);
    if (label) document.title = label;
  }

  function sendToTab(message, timeoutMs = 0) {
    if (!activeTabId) return Promise.reject(new Error("No active tab"));
    const request = chrome.tabs.sendMessage(activeTabId, message);
    if (!timeoutMs) return request;
    return Promise.race([
      request,
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error("The page did not respond in time.")), timeoutMs);
      })
    ]);
  }

  async function ensureContentScript() {
    try {
      return await sendToTab({ type: "GET_STATUS", sidePanel: true }, 5000);
    } catch (_) {
      await chrome.scripting
        .insertCSS({ target: { tabId: activeTabId }, files: ["content/content.css"] })
        .catch(() => {});
      const scripts = chrome.runtime
        .getManifest()
        .content_scripts.find((entry) => !entry.world && (entry.js || []).includes("content/reward.js"));
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        files: scripts.js
      });
      await new Promise((resolve) => setTimeout(resolve, 350));
      return sendToTab({ type: "GET_STATUS" }, 5000);
    }
  }

  async function pickTab() {
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (active && SUPPORTED_URL(active.url)) return active;
    const extensionPage = !active || /^chrome-extension:\/\//.test(active.url || "");
    if (!extensionPage) return active;
    const pages = await chrome.tabs
      .query({
        url: ["https://wiki.hoyolab.com/*", "https://docs.google.com/document/*"]
      })
      .catch(() => []);
    if (pages.length) {
      pages.sort(
        (a, b) => (b.lastAccessed || b.id || 0) - (a.lastAccessed || a.id || 0)
      );
      return pages[0];
    }
    const all = await chrome.tabs.query({}).catch(() => []);
    const supported = all.filter((tab) => SUPPORTED_URL(tab.url));
    if (supported.length) return supported[0];
    return active || null;
  }

  async function refresh(force = false) {
    if (refreshing) {
      refreshQueued = true;
      refreshQueuedForce = refreshQueuedForce || force;
      return;
    }
    refreshing = true;
    if (force && !shadow.querySelector(".hwgc-panel")) showLoading();
    try {
      const tab = await pickTab();
      if (!tab || !SUPPORTED_URL(tab.url)) {
        activeTabId = null;
        showNotice();
        return;
      }
      if (tab.id !== activeTabId) {
        activeTabId = tab.id;
        currentView = "reward";
        lastStatusKey = "";
      }
      await ensureContentScript();
      const response = await sendToTab({ type: "SIDE_RENDER", view: currentView }, 10000);
      if (response && response.ok) {
        renderPanel(response);
      } else {
        showNotice(response && response.error ? response.error : "");
      }
    } catch (error) {
      activeTabId = null;
      showNotice(error && error.message ? error.message : String(error));
    } finally {
      refreshing = false;
      if (refreshQueued) {
        const nextForce = refreshQueuedForce;
        refreshQueued = false;
        refreshQueuedForce = false;
        refresh(nextForce);
      }
    }
  }

  function enqueueEvent(payload) {
    queue = queue
      .then(async () => {
        if (!activeTabId) return;
        pending = true;
        try {
          const response = await sendToTab({ type: "SIDE_EVENT", ...payload });
          if (response && response.ok) {
            renderPanel(response);
          } else if (response && response.error === "element-not-found") {
            await refresh(false);
          }
        } finally {
          pending = false;
        }
      })
      .catch(() => {});
    return queue;
  }

  function eventPayload(type, element) {
    const panel = shadow.querySelector(".hwgc-panel");
    const path = pathOf(element, panel);
    if (!path) return null;
    return {
      event: type,
      path,
      value: element.value,
      checked: element.checked
    };
  }

  function scheduleEvent(type, element, delay = 0) {
    const payload = eventPayload(type, element);
    if (!payload) return;
    if (!delay) {
      enqueueEvent(payload);
      return;
    }
    pendingInput = payload;
    clearTimeout(inputTimer);
    inputTimer = setTimeout(() => {
      inputTimer = null;
      const next = pendingInput;
      pendingInput = null;
      if (next) enqueueEvent(next);
    }, delay);
  }

  function flushPendingInput() {
    if (!pendingInput) return;
    const next = pendingInput;
    pendingInput = null;
    clearTimeout(inputTimer);
    inputTimer = null;
    enqueueEvent(next);
  }

  function setButtonChecking(button) {
    if (!button) return;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.innerHTML = `<span class="hwgc-spinner" aria-hidden="true"></span>${
      sideText("checking")
    }`;
  }

  shadow.addEventListener(
    "click",
    hwgcSafe("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const sideAction = target.closest("[data-side-action]");
      if (sideAction) {
        if (sideAction.getAttribute("data-side-action") === "refresh") refresh(true);
        return;
      }
      if (target.closest("input, select, textarea, label, summary")) return;
      const action = target.closest(
        "[data-action], [data-rw-action], [data-rw-mode], .hwgc-tab, .hwgc-issue, .hwgc-sugg"
      );
      if (!action) return;
      if (action.getAttribute("data-action") === "close") {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      flushPendingInput();
      const actionName = action.getAttribute("data-action");
      if (actionName === "check" || actionName === "paste-check") {
        setButtonChecking(action);
      }
      scheduleEvent("click", action);
    })
  );

  shadow.addEventListener(
    "input",
    hwgcSafe("input", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLTextAreaElement)) return;
      if (target.type === "checkbox" || target.type === "radio") return;
      scheduleEvent("input", target, 180);
    })
  );

  shadow.addEventListener(
    "change",
    hwgcSafe("change", (event) => {
      const target = event.target;
      if (target instanceof HTMLSelectElement) {
        flushPendingInput();
        scheduleEvent("change", target);
        return;
      }
      if (!(target instanceof HTMLInputElement)) return;
      if (target.type === "checkbox" || target.type === "radio") {
        flushPendingInput();
        scheduleEvent("change", target);
      } else {
        flushPendingInput();
      }
    })
  );

  addChromeListener(chrome.tabs && chrome.tabs.onActivated, "tab-activated", () =>
    refresh(true)
  );
  addChromeListener(chrome.tabs && chrome.tabs.onUpdated, "tab-updated", (tabId, changeInfo) => {
    if (changeInfo.url && tabId === activeTabId) refresh(true);
  });
  addChromeListener(
    chrome.runtime && chrome.runtime.onMessage,
    "message",
    (message) => {
      if (message && message.type === "HWGC_REWARD_UPDATED") refresh(false);
    }
  );
  try {
    document.addEventListener(
      "visibilitychange",
      hwgcSafe("visibility", () => {
        if (document.visibilityState === "visible") refresh(true);
      })
    );
  } catch (error) {
    hwgcWarn("visibility-listener", error);
  }

  setInterval(async () => {
    if (!activeTabId || pending || refreshing || document.visibilityState !== "visible") return;
    const active = shadow.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    try {
      const status = await sendToTab({ type: "GET_STATUS", sidePanel: true });
      if (!status || !status.ok) return;
      const key = [
        status.lastCheckAt,
        status.issues,
        status.running,
        status.view,
        status.pageKind,
        status.rewardRevision
      ].join("|");
      if (key !== lastStatusKey) {
        lastStatusKey = key;
        refresh(false);
      }
    } catch (_) {
    }
  }, 2500);

  window.addEventListener("pagehide", () => {
    if (!activeTabId) return;
    try {
      chrome.tabs
        .sendMessage(activeTabId, { type: "SIDE_HIDDEN" })
        .catch(() => {});
    } catch (_) {
    }
  });

  setInterval(
    hwgcSafe("heartbeat", () => {
      if (!activeTabId || document.visibilityState !== "visible") return;
      try {
        chrome.tabs
          .sendMessage(activeTabId, { type: "SIDE_PING" })
          .catch(() => {});
      } catch (_) {
      }
    }),
    4000
  );

  hwgcSafe("init", () => refresh(true))();

  setTimeout(
    hwgcSafe("watchdog", () => {
      if (
        !shadow.querySelector(".hwgc-panel") &&
        !shadow.querySelector(".side-notice")
      ) {
        showNotice();
        refresh(true);
      }
    }),
    2500
  );
})();
