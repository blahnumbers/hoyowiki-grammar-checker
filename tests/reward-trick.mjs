import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-trick-"));
const entryId = "902701";

const shopHtml = `
  <h3>Thespian Tricks ()</h3>
  <table><tbody>
    <tr><td>Item</td><td>Cost</td></tr>
    <tr><td>Chore Time</td><td>Toy Medals</td></tr>
  </tbody></table>
  <table><tbody>
    <tr><td>Item</td><td>Cost</td></tr>
    <tr><td>Another trick</td><td>Toy Medals</td></tr>
  </tbody></table>`;

const pageHtml = `<!doctype html><html lang="en"><head><title>Chore Time</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Thespian Tricks / Chore Time</div>
  <div class="detail-header-common-describe">A Thespian Trick.</div>
  <div class="genshin-entry-child-page-module" id="10107_baseInfo">
    <div class="entry-common-module-title">Attributes</div>
    <div class="et-custom-editor">Thespian Trick.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10108_gallery_character">
    <div class="entry-common-module-title">Gallery</div>
    <div class="et-custom-editor"><img src="https://example.com/trick.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10110_customize">
    <div class="entry-common-module-title">Properties</div>
    <div class="et-custom-editor">${shopHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Chore Time",
  menu_name: "Thespian Tricks",
  desc: "<p>A Thespian Trick.</p>",
  version: "1",
  modules: [
    {
      id: "10107",
      name: "Attributes",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "10108",
      name: "Gallery",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/trick.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "10110",
      name: "Properties",
      components: [{ component_id: "customize", data: JSON.stringify({ data: shopHtml }) }]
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

console.log("TRICK", JSON.stringify(result));
const shop = result.rows.find((row) => row.name === "Shop");
assert.ok(shop, `Shop row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(shop.qty, "1", `Thespian Tricks shop is one module, not per table: ${JSON.stringify(shop)}`);
assert.equal(shop.points, 20, `Thespian Tricks shop costs 20: ${JSON.stringify(shop)}`);
assert.equal(shop.loc, 10, `Thespian Tricks shop localization is 10: ${JSON.stringify(shop)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("thespian trick rewards OK");
