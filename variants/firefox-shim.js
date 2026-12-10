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
  }
})();
