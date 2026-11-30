import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-overview-auto-"));
const entryId = "900951";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Definitions / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="72_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Сведения</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="overview-content"></div></div>
      </div>
    </div>
  </div></div>
  <div class="ed-bottom"><div class="ed-bottom-btn">
    <div class="et-button">Сохранить черновик</div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Крылатый пик",
  menu_name: "Definitions",
  desc: "",
  version: "1",
  modules: [
    {
      id: "72",
      name: "Сведения",
      components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }]
    }
  ]
};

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

await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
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
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(2600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1600);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.innerText)
    }));
    return {
      original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
      localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });

assert.equal((await read()).original, 0, "до правки награда должна быть 0");

await page.evaluate(() => {
  document.querySelector("[id='72_customize'] .ed-module-btn-edit")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const content = document.querySelector("#overview-content");
  for (let i = 1; i <= 3; i += 1) {
    const heading = document.createElement("h3");
    heading.textContent = `Раздел ${i}`;
    const table = document.createElement("table");
    table.innerHTML = `<tbody><tr><td>Заголовок ${i}</td></tr><tr><td><div class="custom-entry-wrapper" data-epid="${i}">Запись ${i}</div></td></tr></tbody>`;
    content.appendChild(heading);
    content.appendChild(table);
  }
  // Editor-only placeholders and the map button must not inflate the count.
  for (let i = 1; i <= 2; i += 1) {
    const heading = document.createElement("h3");
    heading.textContent = `Пустой раздел ${i}`;
    const table = document.createElement("table");
    table.innerHTML =
      '<tbody><tr><td><div class="custom-entry-wrapper"><div class="et-mce">Добавить запись</div></div></td></tr></tbody>';
    content.appendChild(heading);
    content.appendChild(table);
  }
  const mapHeading = document.createElement("h3");
  mapHeading.textContent = "Карта";
  const mapTable = document.createElement("table");
  mapTable.innerHTML =
    '<tbody><tr><td><div class="custom-map-wrapper"><span>Подробнее</span></div></td></tr></tbody>';
  content.appendChild(mapHeading);
  content.appendChild(mapTable);
  document.querySelector("[id='72_customize'] .et-button[level='1']")?.click();
});
await page.waitForTimeout(2400);

const result = await read();
console.log("OVERVIEW AUTO", JSON.stringify(result));
assert.equal(
  result.original,
  80,
  `три записи и карта должны дать 80: ${result.original}`
);
assert.equal(
  result.localization,
  40,
  `локализация четырёх строк должна быть 40: ${result.localization}`
);
assert.ok(
  result.rows.some((row) => /Overview/i.test(row.name) && row.qty === "4"),
  `нет строки Overview с количеством 4: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

const header = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const card = root?.querySelector(".hwgc-rw-mod");
  return {
    head: (card?.querySelector(".hwgc-rw-mod-head")?.innerText || "").trim(),
    counts: (card?.querySelector(".hwgc-rw-counts")?.innerText || "").trim()
  };
});
assert.equal(
  header.head,
  "Сведения",
  `в заголовке модуля не должно быть изменений: ${header.head}`
);
assert.ok(header.counts, "строка изменений под заголовком пропала");

await context.close();
console.log("editor overview auto OK");
