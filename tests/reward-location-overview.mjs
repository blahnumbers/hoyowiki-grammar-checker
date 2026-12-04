import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-location-overview-"));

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

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  viewport: { width: 1440, height: 1000 },
  args: [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
    "--no-first-run",
    "--no-default-browser-check"
  ]
});
let worker = context.serviceWorkers()[0];
if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
await worker.evaluate(async () => {
  await chrome.storage.sync.set({ autoCheck: false, grammar: false, spelling: false, terms: false });
});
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

async function openReward(entryId) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForTimeout(2000);
  return { page, errors };
}

async function read(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    if (!root) return null;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.innerText)
    }));
    const details = [...root.querySelectorAll(".hwgc-rw-mod")].find(
      (card) => (card.querySelector(".hwgc-rw-mod-title")?.innerText || "").trim() === "Подробности"
    );
    return {
      original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
      localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
      details: details
        ? {
            points: number(details.querySelector(".hwgc-rw-points")?.innerText),
            pointsText: (details.querySelector(".hwgc-rw-points")?.innerText || "").trim(),
            loc: number(details.querySelector(".hwgc-rw-loc")?.innerText),
            rows: [...details.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
              name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
              qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
              points: number(row.querySelector(".hwgc-rw-points")?.innerText),
              loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
            }))
          }
        : null
    };
  });
}

// Location definition: 3 tables -> 20 / 10 each.
{
  const { page, errors } = await openReward(placeId);
  const result = await read(page);
  console.log("PLACE", JSON.stringify(result));
  assert.ok(result?.details, "нет модуля Подробности");
  assert.equal(result.details.points, 60, `3 таблицы должны стоить 60: ${result.details.points}`);
  assert.equal(result.details.loc, 30, `локализация 3 таблиц должна быть 30: ${result.details.loc}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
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
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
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
  assert.ok(
    result.details.rows.some((row) => /Overview/i.test(row.name) && row.qty === "3"),
    `нет строки Overview с количеством 3: ${JSON.stringify(result.details.rows)}`
  );
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await page.close();
}

await context.close();
console.log("location overview OK");
