import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { asAttributes, nodeRoutes, panelRows } from "./helpers/node-article.mjs";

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

const context = nodeRoutes();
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

const read = await context.read(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`);
const result = { original: read.original, localization: read.localization, modules: read.modules.map((module) => module.title) };

console.log("EMPTY ARTICLE", JSON.stringify(result));
assert.equal(result.original, 0, `name-only article must cost 0: ${JSON.stringify(result)}`);
assert.equal(result.localization, 0, `name-only article localization must be 0: ${JSON.stringify(result)}`);
assert.deepEqual(
  result.modules,
  [],
  `name-only article must not show empty modules: ${JSON.stringify(result.modules)}`
);

console.log("empty article OK");
