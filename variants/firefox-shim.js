/*
 * Firefox shim: chrome.sidePanel does not exist in Gecko.
 *
 * background.js uses a small part of the Side Panel API: open, close through
 * setOptions({enabled:false}) and setPanelBehavior.  This file maps those calls
 * to sidebarAction so the toolbar button and the ⤢ toggle keep working.
 *
 * sidebarAction.open() may only run from a user gesture.  When the in-page
 * button asks the background to open the sidebar, Firefox can reject the call;
 * the content script then falls back to the floating window, which is the same
 * behaviour as before the side panel existed.
 */
(function () {
  if (typeof browser === "undefined" || !browser.sidebarAction) return;

  const panel = {
    open: () => browser.sidebarAction.open(),
    close: () =>
      typeof browser.sidebarAction.close === "function"
        ? browser.sidebarAction.close()
        : Promise.resolve(),
    setOptions: (options) => {
      if (options && options.enabled === false) return panel.close();
      return Promise.resolve();
    },
    setPanelBehavior: () => Promise.resolve()
  };

  try {
    if (!chrome.sidePanel) chrome.sidePanel = panel;
  } catch (_) {
    /* chrome may be frozen; the floating window stays the fallback */
  }
})();
