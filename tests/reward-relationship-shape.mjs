import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-relationship-shape-"));
const entryId = "900960";

const table = `<h3>Жители Монштадта</h3>
<table><tbody>
  <tr><td><custom-entry name="Алия" epid="1" amount="0"></custom-entry></td><td>Друг и наставница.</td></tr>
  <tr><td><custom-entry name="Боб" epid="2" amount="0"></custom-entry></td><td>Коллега по гильдии.</td></tr>
</tbody></table>`;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Тест связей</title></head>
<body><main class="genshin-entry-page">
  <div class="genshin-entry-child-page-module" id="900_customize">
    <div class="entry-common-module-title">Жители</div>
    <div class="et-custom-editor">${table}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Тест связей",
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  modules: [
    {
      id: "900",
      name: "Жители",
      components: [{ component_id: "customize", data: JSON.stringify({ data: table }) }]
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
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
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

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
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
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  return {
    total: number(root?.querySelector(".hwgc-rw-total")?.innerText),
    rows: [...(root?.querySelectorAll(".hwgc-rw-rule") || [])].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
      points: number(row.querySelector(".hwgc-rw-points")?.innerText),
      loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
    }))
  };
});
console.log("RELATIONSHIP SHAPE", JSON.stringify(result));
assert.equal(
  result.rows[0]?.name,
  "Relationships",
  `two-column name/text table must be Relationships: ${JSON.stringify(result)}`
);
assert.equal(result.rows[0]?.qty, "2", `two relationship rows: ${JSON.stringify(result)}`);
assert.equal(result.rows[0]?.points, 60, `2 × 30 = 60: ${JSON.stringify(result)}`);
assert.equal(result.rows[0]?.loc, 40, `2 × 20 = 40: ${JSON.stringify(result)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("relationship shape OK");
