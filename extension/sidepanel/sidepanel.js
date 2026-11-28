/*
 * Chrome Side Panel UI.
 *
 * The panel is a remote view of the in-page panel: the content script renders
 * its shadow DOM, serialises it, and this page mirrors it.  Clicks and input
 * events are sent back by element path, so the reward, audit, editor and
 * grammar views all keep their existing behaviour and localisation.
 */
(() => {
  const root = document.getElementById("side-root");
  if (!root) return;
  const shadow = root.attachShadow({ mode: "open" });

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
    .hwgc-panel > .hwgc-views,
    .hwgc-panel > .hwgc-foot { flex: 0 0 auto; }
    .hwgc-panel [data-action="close"] { display: none !important; }
    .side-popout {
      position: fixed;
      top: 12px;
      right: 32px;
      z-index: 2147483647;
      width: 20px;
      height: 20px;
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
      font-size: 13px;
      line-height: 1.5;
      background: radial-gradient(900px 400px at 100% -10%, rgba(109,130,237,.14), transparent 60%), #0c1220;
    }
    .side-notice h1 { margin: 0; font-size: 15px; }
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
    ".hwgc-panel",
    ".hwgc-rw-bonus-body"
  ];

  let activeTabId = null;
  let currentView = "reward";
  let pending = false;
  let refreshing = false;
  let lastStatusKey = "";
  let queue = Promise.resolve();
  let inputTimer = null;
  let pendingInput = null;

  const isRussian = /^ru\b/i.test(navigator.language || "");

  function noticeText(error) {
    const title = "HoYoWiki / Google Docs";
    const text = isRussian
      ? "Откройте статью HoYoWiki или документ Google Docs. Панель подключится к активной вкладке автоматически."
      : "Open a HoYoWiki article or a Google Docs document. The panel will attach to the active tab automatically.";
    const button = isRussian ? "Обновить" : "Refresh";
    return { title, text, button, error: error || "" };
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
    const text = isRussian ? "Загрузка…" : "Loading…";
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
          /* focus can fail for detached nodes */
        }
      }
    }
  }

  function addPopoutButton() {
    if (shadow.querySelector(".side-popout")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "side-popout";
    button.innerHTML = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h5v5"/><path d="M14 2 8 8"/><path d="M13 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4"/></svg>`;
    button.title = isRussian ? "Открыть как окно" : "Open as a window";
    button.addEventListener("click", async () => {
      try {
        await sendToTab({ type: "SIDE_POPOUT" });
      } catch (_) {
        /* the tab may be gone */
      }
      try {
        await chrome.runtime.sendMessage({
          type: "CLOSE_SIDE_PANEL",
          tabId: activeTabId
        });
      } catch (_) {
        /* no Side Panel API */
      }
    });
    shadow.appendChild(button);
  }

  function renderPanel(payload) {
    const previousPanel = shadow.querySelector(".hwgc-panel");
    const snapshot = previousPanel ? snapshotUi(previousPanel) : { scrolls: {}, details: [] };
    shadow.innerHTML = `<style>${payload.css || ""}${FIT_CSS}</style>${payload.html || ""}`;
    const panel = shadow.querySelector(".hwgc-panel");
    if (!panel) {
      showNotice(isRussian ? "Не удалось отрисовать панель." : "Could not render the panel.");
      return;
    }
    panel.hidden = false;
    panel.removeAttribute("hidden");
    if (payload.view) currentView = payload.view;
    restoreUi(panel, snapshot);
    addPopoutButton();
    const title = panel.querySelector(".hwgc-title");
    const label = title && (title.dataset.title || title.textContent);
    if (label) document.title = label;
  }

  function sendToTab(message) {
    if (!activeTabId) return Promise.reject(new Error("No active tab"));
    return chrome.tabs.sendMessage(activeTabId, message);
  }

  async function ensureContentScript() {
    try {
      return await sendToTab({ type: "GET_STATUS", sidePanel: true });
    } catch (_) {
      await chrome.scripting
        .insertCSS({ target: { tabId: activeTabId }, files: ["content/content.css"] })
        .catch(() => {});
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        files: [
          "vendor/nspell.bundle.js",
          "content/i18n.js",
          "content/content.js",
          "content/reward.js"
        ]
      });
      await new Promise((resolve) => setTimeout(resolve, 350));
      return sendToTab({ type: "GET_STATUS" });
    }
  }

  async function pickTab() {
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (active && SUPPORTED_URL(active.url)) return active;
    // When the side panel is opened as a normal tab (tests, debugging), the
    // active tab is the extension page itself.  In that case find a wiki tab.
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
    if (refreshing) return;
    refreshing = true;
    if (force) showLoading();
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
      const response = await sendToTab({ type: "SIDE_RENDER", view: currentView });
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

  shadow.addEventListener("click", (event) => {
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
    scheduleEvent("click", action);
  });

  shadow.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLTextAreaElement)) return;
    if (target.type === "checkbox" || target.type === "radio") return;
    scheduleEvent("input", target, 180);
  });

  shadow.addEventListener("change", (event) => {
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
  });

  chrome.tabs.onActivated.addListener(() => refresh(true));
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.url && tabId === activeTabId) refresh(true);
  });
  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === "HWGC_REWARD_UPDATED") refresh(false);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh(true);
  });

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
      /* the tab is navigating or the content script is reloading */
    }
  }, 2500);

  refresh(true);
})();
