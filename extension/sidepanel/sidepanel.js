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

  function hwgcWarn(label, error) {
    try {
      console.debug("HWGC side panel: " + label, error);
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

  // Chrome APIs may be unavailable in an unusual side-panel context (or one
  // listener may be missing).  A failed registration must not stop the panel
  // from booting and rendering its notice instead of staying blank.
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
    .hwgc-panel > .hwgc-views,
    .hwgc-panel > .hwgc-foot { flex: 0 0 auto; }
    .hwgc-panel [data-action="close"] { display: none !important; }
    .hwgc-panel [data-action="dock"] { display: none !important; }
    .hwgc-panel { resize: none !important; }
    .hwgc-panel .hwgc-head { cursor: default !important; }
    .side-popout {
      flex: 0 0 auto;
      margin-left: auto;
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

  // The panel follows the article language, not the browser UI language: an
  // English article must not show Russian tooltips or notices.
  let isRussian = /^ru\b/i.test(navigator.language || "");
  let sideLang = isRussian ? "ru-ru" : "en-us";

  // The side panel is a separate extension page, so it cannot read the
  // content-script dictionary directly.  Keep its few strings here, in every
  // language the extension supports.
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
    "zh-cn": {
      notReady: "面板尚未就绪。请刷新页面后重试。",
      openArticle: "请打开 HoYoWiki 条目或 Google 文档。面板会自动连接到当前标签页。",
      refresh: "刷新",
      loading: "加载中…",
      openWindow: "以窗口打开",
      renderFail: "无法渲染面板。",
      checking: "正在检查…"
    },
    "zh-tw": {
      notReady: "面板尚未就緒。請重新整理頁面後重試。",
      openArticle: "請開啟 HoYoWiki 條目或 Google 文件。面板會自動連線到目前分頁。",
      refresh: "重新整理",
      loading: "載入中…",
      openWindow: "以視窗開啟",
      renderFail: "無法顯示面板。",
      checking: "檢查中…"
    },
    "de-de": {
      notReady: "Das Panel ist noch nicht bereit. Laden Sie die Seite neu und versuchen Sie es erneut.",
      openArticle:
        "Öffnen Sie einen HoYoWiki-Artikel oder ein Google-Docs-Dokument. Das Panel verbindet sich automatisch mit dem aktiven Tab.",
      refresh: "Aktualisieren",
      loading: "Wird geladen…",
      openWindow: "Als Fenster öffnen",
      renderFail: "Das Panel konnte nicht dargestellt werden.",
      checking: "Prüfe…"
    },
    "es-es": {
      notReady: "El panel aún no está listo. Recarga la página e inténtalo de nuevo.",
      openArticle:
        "Abre un artículo de HoYoWiki o un documento de Google Docs. El panel se conectará a la pestaña activa automáticamente.",
      refresh: "Actualizar",
      loading: "Cargando…",
      openWindow: "Abrir como ventana",
      renderFail: "No se pudo mostrar el panel.",
      checking: "Comprobando…"
    },
    "fr-fr": {
      notReady: "Le panneau n’est pas encore prêt. Rechargez la page et réessayez.",
      openArticle:
        "Ouvrez un article HoYoWiki ou un document Google Docs. Le panneau se connectera automatiquement à l’onglet actif.",
      refresh: "Actualiser",
      loading: "Chargement…",
      openWindow: "Ouvrir dans une fenêtre",
      renderFail: "Impossible d’afficher le panneau.",
      checking: "Vérification…"
    },
    "it-it": {
      notReady: "Il pannello non è ancora pronto. Ricarica la pagina e riprova.",
      openArticle:
        "Apri un articolo HoYoWiki o un documento Google Docs. Il pannello si collegherà automaticamente alla scheda attiva.",
      refresh: "Aggiorna",
      loading: "Caricamento…",
      openWindow: "Apri come finestra",
      renderFail: "Impossibile mostrare il pannello.",
      checking: "Controllo…"
    },
    "pt-pt": {
      notReady: "O painel ainda não está pronto. Recarregue a página e tente novamente.",
      openArticle:
        "Abra um artigo HoYoWiki ou um documento Google Docs. O painel liga-se automaticamente ao separador ativo.",
      refresh: "Atualizar",
      loading: "A carregar…",
      openWindow: "Abrir como janela",
      renderFail: "Não foi possível mostrar o painel.",
      checking: "A verificar…"
    },
    "id-id": {
      notReady: "Panel belum siap. Muat ulang halaman dan coba lagi.",
      openArticle:
        "Buka artikel HoYoWiki atau dokumen Google Docs. Panel akan terhubung ke tab aktif secara otomatis.",
      refresh: "Muat ulang",
      loading: "Memuat…",
      openWindow: "Buka sebagai jendela",
      renderFail: "Panel tidak dapat ditampilkan.",
      checking: "Memeriksa…"
    },
    "ja-jp": {
      notReady: "パネルの準備ができていません。ページを再読み込みして再試行してください。",
      openArticle:
        "HoYoWiki の記事または Google ドキュメントを開いてください。パネルはアクティブなタブに自動で接続します。",
      refresh: "更新",
      loading: "読み込み中…",
      openWindow: "ウィンドウで開く",
      renderFail: "パネルを表示できませんでした。",
      checking: "確認中…"
    },
    "ko-kr": {
      notReady: "패널이 아직 준비되지 않았습니다. 페이지를 새로 고치고 다시 시도하세요.",
      openArticle:
        "HoYoWiki 문서 또는 Google Docs 문서를 여세요. 패널이 활성 탭에 자동으로 연결됩니다.",
      refresh: "새로 고침",
      loading: "불러오는 중…",
      openWindow: "창으로 열기",
      renderFail: "패널을 표시할 수 없습니다.",
      checking: "확인 중…"
    },
    "th-th": {
      notReady: "แผงยังไม่พร้อม โหลดหน้าใหม่แล้วลองอีกครั้ง",
      openArticle:
        "เปิดบทความ HoYoWiki หรือเอกสาร Google Docs แผงจะเชื่อมต่อกับแท็บที่ใช้งานอยู่โดยอัตโนมัติ",
      refresh: "รีเฟรช",
      loading: "กำลังโหลด…",
      openWindow: "เปิดเป็นหน้าต่าง",
      renderFail: "แสดงแผงไม่ได้",
      checking: "กำลังตรวจ…"
    },
    "vi-vn": {
      notReady: "Bảng chưa sẵn sàng. Tải lại trang và thử lại.",
      openArticle:
        "Hãy mở một bài HoYoWiki hoặc tài liệu Google Docs. Bảng sẽ tự động kết nối với tab đang hoạt động.",
      refresh: "Làm mới",
      loading: "Đang tải…",
      openWindow: "Mở dưới dạng cửa sổ",
      renderFail: "Không thể hiển thị bảng.",
      checking: "Đang kiểm tra…"
    },
    "tr-tr": {
      notReady: "Panel henüz hazır değil. Sayfayı yenileyip yeniden deneyin.",
      openArticle:
        "Bir HoYoWiki makalesi veya Google Docs belgesi açın. Panel etkin sekmeye otomatik olarak bağlanır.",
      refresh: "Yenile",
      loading: "Yükleniyor…",
      openWindow: "Pencere olarak aç",
      renderFail: "Panel görüntülenemedi.",
      checking: "Denetleniyor…"
    }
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
          /* focus can fail for detached nodes */
        }
      }
    }
  }

  function addPopoutButton() {
    // Put the button into the panel header, in the slot of the panel's own
    // close button (hidden in the side panel), so it sits next to the browser
    // window controls instead of floating over the title bar.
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
    button.innerHTML = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h5v5"/><path d="M14 2 8 8"/><path d="M13 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4"/></svg>`;
    button.title = sideText("openWindow");
    button.addEventListener("click", async () => {
      try {
        await sendToTab({ type: "SIDE_POPOUT" });
      } catch (_) {
        /* the tab may be gone */
      }
      let windowId = null;
      try {
        const win = await chrome.windows.getCurrent();
        windowId = win && win.id ? win.id : null;
      } catch (_) {
        /* the window may be gone */
      }
      try {
        await chrome.runtime.sendMessage({
          type: "CLOSE_SIDE_PANEL",
          tabId: activeTabId,
          windowId
        });
      } catch (_) {
        /* no Side Panel API */
      }
      // Last resort for Chrome versions where the background close fails.
      try {
        if (chrome.sidePanel && chrome.sidePanel.close) {
          await chrome.sidePanel.close(
            activeTabId ? { tabId: activeTabId } : windowId ? { windowId } : {}
          );
        }
      } catch (_) {
        /* the panel is already closed */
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
      return sendToTab({ type: "GET_STATUS" }, 5000);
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
    if (refreshing) {
      // A tab switch or SPA navigation arrived while the previous render was
      // still running.  Queue one more render instead of dropping the update.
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

  // Show progress immediately: SIDE_EVENT waits for the whole check, so
  // without this the button would look dead until the result arrives.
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
      /* the tab is navigating or the content script is reloading */
    }
  }, 2500);

  window.addEventListener("pagehide", () => {
    if (!activeTabId) return;
    try {
      chrome.tabs
        .sendMessage(activeTabId, { type: "SIDE_HIDDEN" })
        .catch(() => {});
    } catch (_) {
      /* the tab or the content script is gone */
    }
  });

  // Heartbeat: while the side panel is open, keep the page button hidden.  When
  // the panel is closed the pings stop and the content script shows the button.
  setInterval(
    hwgcSafe("heartbeat", () => {
      if (!activeTabId || document.visibilityState !== "visible") return;
      try {
        chrome.tabs
          .sendMessage(activeTabId, { type: "SIDE_PING" })
          .catch(() => {});
      } catch (_) {
        /* the tab is gone */
      }
    }),
    4000
  );

  hwgcSafe("init", () => refresh(true))();

  // If the document did load but nothing rendered (a race during SPA
  // navigation), show a recoverable notice instead of a blank white panel.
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
