import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { asAttributes, nodeRoutes, panelRows } from "./helpers/node-article.mjs";

const entryId = "11163";

const entryHtml = (index) => `
  <table><tbody><tr>
    <td><img src="https://example.com/${index}.png"></td>
    <td>
      <h3>Media entry ${index}</h3>
      <p>3 августа 2026. Short description of the media entry number ${index}.</p>
      <a href="https://www.hoyolab.com/article/${index}">HoYoLab</a>
    </td>
  </tr></tbody></table>`;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Тест - HoYoWiki</title></head>
<body><main>
  <div class="genshin-entry-child-page-module" id="96_customize">
    <div class="entry-common-module-title">Blank</div>
    <div class="et-custom-editor">${entryHtml(1)}${entryHtml(2)}</div>
  </div>
</main></body></html>`;

const apiPage = (name) => ({
  id: entryId,
  name: "Одетта",
  menu_name: "Галерея персонажей",
  desc: "",
  version: "1",
  filter_values: {},
  modules: [
    {
      id: "96",
      name,
      components: [
        { component_id: "customize", data: JSON.stringify({ data: `${entryHtml(1)}${entryHtml(2)}` }) }
      ]
    }
  ]
});

const context = nodeRoutes();
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/11163**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload = { retcode: 0, message: "OK", data: {} };
  if (url.pathname.endsWith("/entry_page_v2")) {
    const lang = url.searchParams.get("lang") || "ru-ru";
    payload = {
      retcode: 0,
      message: "OK",
      data: { page: apiPage(lang.startsWith("en") ? "Media" : "Медиа") }
    };
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const read = await context.read(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`);
const result = (() => {
  const card = read.modules.find((module) => /^(Медиа|Media)$/i.test(module.title));
  const row = card && card.rows[0];
  return {
    original: read.original,
    localization: read.localization,
    card: card ? { title: card.title, points: row ? row.points : 0, loc: row ? row.loc : 0 } : null
  };
})();

console.log("MEDIA BLANK", JSON.stringify(result));
assert.ok(result?.card, "модуль Blank/Медиа не распознан как Медиа");
assert.equal(result.card.points, 100, `2 медиа-блока должны стоить 100: ${result.card.points}`);
assert.equal(result.card.loc, 80, `локализация 2 блоков должна быть 80: ${result.card.loc}`);

console.log("reward media blank OK");
