import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-npc-shop-"));
const entryId = "901106";

const itemRow = (index) => `<tr><td><custom-entry name="Item ${index}" epid="${index}" amount="0"></custom-entry></td><td>100</td><td>1</td></tr>`;
const table = (heading, from, to) => `
  <h3>${heading}</h3>
  <table><tbody>
    <tr><td>Item</td><td>Cost</td><td>Stock</td></tr>
    ${Array.from({ length: to - from + 1 }, (_, index) => itemRow(from + index)).join("")}
  </tbody></table>`;

// 4 tables, 8 item rows in total.  Four column-name rows must not count.
const smallShopHtml = [
  table("Dishes", 1, 1),
  table("Ingredients", 2, 4),
  table("Local Specialties", 5, 5),
  table("Recipes", 6, 8)
].join("");

// 31 items: 15 recipes + 16 food/ingredients.  A shop this large is paid as
// two separate shops.
const largeShopHtml = [
  table("Dishes", 101, 110),
  table("Ingredients", 111, 116),
  table("Recipes", 201, 215)
].join("");

const adventureHtml = `
  <h3>Adventure Challenge: Test</h3>
  <table><tbody>
    <tr><td>Challenge Objective(s)</td><td>Reward</td></tr>
    <tr><td>Achieve victory</td><td>100</td></tr>
  </tbody></table>
  <h3>Guest Challenge: Test Host</h3>
  <p>Guest challenge introduction.</p>`;

const pageHtml = `<!doctype html><html lang="en"><head><title>Ms. Bai</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / NPC Archive / Ms. Bai</div>
  <div class="detail-header-common-describe">An NPC with a shop.</div>
  <div class="genshin-entry-child-page-module" id="36_customize">
    <div class="entry-common-module-title">Shop</div>
    <div class="et-custom-editor">${smallShopHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="68_customize">
    <div class="entry-common-module-title">Shop</div>
    <div class="et-custom-editor">${largeShopHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="93_customize">
    <div class="entry-common-module-title">Adventure Challenge</div>
    <div class="et-custom-editor">${adventureHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Ms. Bai",
  menu_name: "NPC Archive",
  desc: "<p>An NPC with a shop.</p>",
  version: "1",
  modules: [
    {
      id: "36",
      name: "Shop",
      components: [{ component_id: "customize", data: JSON.stringify({ data: smallShopHtml }) }]
    },
    {
      id: "68",
      name: "Shop",
      components: [{ component_id: "customize", data: JSON.stringify({ data: largeShopHtml }) }]
    },
    {
      id: "93",
      name: "Adventure Challenge",
      components: [{ component_id: "customize", data: JSON.stringify({ data: adventureHtml }) }]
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
await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);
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
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=en-us`, {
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
await page.waitForTimeout(3000);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  return {
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
      points: number(row.querySelector(".hwgc-rw-points")?.innerText),
      loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
    }))
  };
});

console.log("NPC SHOP", JSON.stringify(result));
const shop = result.rows.find((row) => row.name === "Shop");
assert.ok(shop, `Shop row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(shop.qty, "8", `8 item rows across 4 tables: ${JSON.stringify(shop)}`);
assert.equal(shop.points, 100, `6-10 items must cost 100: ${JSON.stringify(shop)}`);
assert.equal(shop.loc, 70, `6-10 items localization must be 70: ${JSON.stringify(shop)}`);

const recipes = result.rows.find((row) => row.name === "Shop (Recipes)");
assert.ok(recipes, `large shop recipes row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(recipes.qty, "15", `15 recipes: ${JSON.stringify(recipes)}`);
assert.equal(recipes.points, 150, `11-15 recipes must cost 150: ${JSON.stringify(recipes)}`);
assert.equal(recipes.loc, 100, `11-15 recipes localization: ${JSON.stringify(recipes)}`);

const food = result.rows.find((row) => row.name === "Shop (Food & Ingredients)");
assert.ok(food, `large shop food row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(food.qty, "16", `16 food/ingredient rows: ${JSON.stringify(food)}`);
assert.equal(food.points, 200, `16+ food rows must cost 200: ${JSON.stringify(food)}`);
assert.equal(food.loc, 140, `16+ food rows localization: ${JSON.stringify(food)}`);

const challenge = result.rows.find((row) => /Genius Invokation|Adventure Challenge/i.test(row.name));
assert.ok(challenge, `Adventure Challenge row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(challenge.points, 80, `Adventure Challenge must cost 80: ${JSON.stringify(challenge)}`);
assert.equal(challenge.loc, 50, `Adventure Challenge localization must be 50: ${JSON.stringify(challenge)}`);

const guest = result.rows.find((row) => /Guest Challenge/i.test(row.name));
assert.ok(guest, `Guest Challenge row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(guest.points, 150, `Guest Challenge must cost 150: ${JSON.stringify(guest)}`);
assert.equal(guest.loc, 100, `Guest Challenge localization must be 100: ${JSON.stringify(guest)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("npc shop OK");
