import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { nodeRoutes } from "./helpers/node-article.mjs";

const placeId = "13738";
const personId = "900039";
const placeholderId = "900040";

const plateHtml = (index) => `
  <h3>Раздел ${index}</h3>
  <table><tbody><tr><td><custom-entry name="Запись ${index}" epid="${index}" amount="0"></custom-entry></td></tr></tbody></table>`;

const placeHtml = (tables) =>
  Array.from({ length: tables }, (_, index) => plateHtml(index + 1)).join("");

// One table with a words-only title row and two entry rows, an empty editor
// placeholder inside a table wrapper and the "View Details" map button.  Only
// the two entry rows are functional.
const placeholderContent = `
  <h3>Раздел 1</h3>
  <table><tbody>
    <tr><td>Заголовок</td></tr>
    <tr><td><custom-entry name="Запись 1" epid="1" amount="0"></custom-entry></td></tr>
    <tr><td><custom-entry name="Запись 2" epid="2" amount="0"></custom-entry></td></tr>
  </tbody></table>
  <h3>Пустой раздел</h3>
  <div class="tableWrapper"><table><tbody><tr><td><div class="custom-entry-wrapper"><div class="et-mce">Добавить запись</div></div></td></tr></tbody></table></div>
  <h3>Карта</h3>
  <table><tbody><tr><td><div class="custom-map-wrapper"><span>Подробнее</span></div></td></tr></tbody></table>`;

const pageHtml = (tables, place, content) => `<!doctype html><html lang="ru"><head><title>Тест - HoYoWiki</title></head>
<body><main>
  <div class="breadcrumb">Home / Definitions / Тестовая статья</div>
  ${
    place
      ? `<div class="detail-header-common-tag"><div class="c-entry-tag-item active pc genshin">Название места</div></div>`
      : ""
  }
  <div class="genshin-entry-child-page-module" id="72_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${content != null ? content : placeHtml(tables)}</div>
  </div>
</main></body></html>`;

const filters = (place) => ({
  proper_noun_type: {
    key: null,
    value_types: place
      ? [{ enum_string: "", icon: "", id: "3022", mi18n_key: "filter_3022", value: "Название места" }]
      : [],
    values: []
  }
});

const apiPage = (id, tables, place, content) => ({
  id,
  name: place ? "Крылатый пик" : "Обычный термин",
  menu_name: "Definitions",
  desc: "",
  version: "1",
  filter_values: filters(place),
  modules: [
    {
      id: "72",
      name: "Подробности",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: content != null ? content : placeHtml(tables) })
        }
      ]
    }
  ]
});

const context = nodeRoutes();
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/13738**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: pageHtml(3, true)
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/900039**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: pageHtml(6, false)
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/900040**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: pageHtml(2, true, placeholderContent)
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload = { retcode: 0, message: "OK", data: {} };
  if (url.pathname.endsWith("/entry_page_v2")) {
    const entry = url.searchParams.get("entry_page_id");
    payload = {
      retcode: 0,
      message: "OK",
      data: {
        page:
          entry === personId
            ? apiPage(personId, 6, false)
            : entry === placeholderId
              ? apiPage(placeholderId, 2, true, placeholderContent)
              : apiPage(placeId, 3, true)
      }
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

// A page: the article's URL, scored when read.
async function openReward(entryId) {
  const page = { url: `https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, close: async () => {} };
  return { page, errors: [] };
}

async function read(page) {
  const article = await context.read(page.url);
  const details = article.modules.find((module) => module.title === "Подробности");
  return {
    original: article.original,
    localization: article.localization,
    details: details
      ? {
          // One row per section (Properties scored section by section).
          points: details.rows.reduce((sum, row) => sum + row.points, 0),
          loc: details.rows.reduce((sum, row) => sum + row.loc, 0),
          rows: details.rows.map((row) => ({ name: row.name, qty: String(row.qty), points: row.points, loc: row.loc }))
        }
      : null
  };
}

// Location definition: 3 tables -> 20 / 10 each.
{
  const { page, errors } = await openReward(placeId);
  const result = await read(page);
  console.log("PLACE", JSON.stringify(result));
  assert.ok(result?.details, "нет модуля Подробности");
  assert.equal(result.details.points, 60, `3 таблицы должны стоить 60: ${result.details.points}`);
  assert.equal(result.details.loc, 30, `локализация 3 таблиц должна быть 30: ${result.details.loc}`);
  await page.close();
}

// Overview now always pays 20 per functional table row, even without the
// place-name filter; the old 100/200 size tiers are cancelled.
{
  const { page, errors } = await openReward(personId);
  const result = await read(page);
  console.log("PERSON", JSON.stringify(result));
  assert.ok(result?.details, "нет модуля Подробности");
  assert.equal(
    result.details.points,
    120,
    `6 функциональных строк × 20 = 120: ${JSON.stringify(result.details)}`
  );
  assert.equal(
    result.details.loc,
    60,
    `локализация 6 × 10 = 60: ${JSON.stringify(result.details)}`
  );
  await page.close();
}

// A words-only row is a header; empty editor placeholders are ignored, while
// the Location Map button is a link and counts.  Two entry rows + the map = 3.
{
  const { page, errors } = await openReward(placeholderId);
  const result = await read(page);
  console.log("PLACEHOLDER", JSON.stringify(result));
  assert.ok(result?.details, "нет модуля Подробности");
  assert.equal(
    result.details.points,
    60,
    `две записи и карта должны стоить 60: ${result.details.points}`
  );
  assert.equal(
    result.details.loc,
    30,
    `локализация трёх строк должна быть 30: ${result.details.loc}`
  );
  assert.deepEqual(
    result.details.rows.map((row) => [row.name, row.qty]),
    [["Раздел 1", "2"], ["Карта", "1"]],
    `строки по разделам: ${JSON.stringify(result.details.rows)}`
  );
  await page.close();
}

console.log("location overview OK");
