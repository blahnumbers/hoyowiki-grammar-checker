(() => {
  const uiLanguage =
    (globalThis.chrome && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) ||
    navigator.language ||
    "";
  const russian = /^ru\b/i.test(uiLanguage);
  globalThis.HWGC_PAGE_RU = russian;
  globalThis.tr = (ru, en) => (russian ? ru : en);
  if (russian) return;
  document.documentElement.lang = "en";
  for (const element of document.querySelectorAll("[data-en]")) {
    element.textContent = element.getAttribute("data-en");
  }
  for (const element of document.querySelectorAll("[data-en-title]")) {
    element.title = element.getAttribute("data-en-title");
  }
  for (const element of document.querySelectorAll("[data-en-placeholder]")) {
    element.placeholder = element.getAttribute("data-en-placeholder");
  }
})();
