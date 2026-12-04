import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "901104";

const pageHtml = `<!doctype html><html lang="ru"><head><title>Фруд</title></head>
<body><main class="genshin-entry-page"><h1>Фруд</h1></main></body></html>`;
const apiPage = {
  id: entryId,
  name: "Фруд",
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  filter_values: {},
  modules: []
};

const { context, worker } = await launchExtension({
  name: "empty-article",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(2500);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const number = (value) => Number(value) || 0;
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
    cls: node.className,
    value: number(node.getAttribute("data-rw-min"))
  }));
  return {
    original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
    localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
    modules: [...root.querySelectorAll(".hwgc-rw-mod")].map(
      (card) => card.querySelector(".hwgc-rw-mod-title")?.innerText || ""
    )
  };
});

console.log("EMPTY ARTICLE", JSON.stringify(result));
assert.equal(result.original, 0, `name-only article must cost 0: ${JSON.stringify(result)}`);
assert.equal(result.localization, 0, `name-only article localization must be 0: ${JSON.stringify(result)}`);
assert.deepEqual(
  result.modules,
  [],
  `name-only article must not show empty modules: ${JSON.stringify(result.modules)}`
);

await context.close();
console.log("empty article OK");
