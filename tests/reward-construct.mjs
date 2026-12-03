import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-construct-"));
const entryId = "902901";

const detailsHtml = `
  <table><tbody>
    <tr><td>Level</td><td>Reward</td></tr>
    <tr><td>5</td><td>50 Primogems and the appearance</td></tr>
  </tbody></table>
  <table><tbody>
    <tr><td>Level</td><td>Reward</td></tr>
    <tr><td>6</td><td>Decoration</td></tr>
  </tbody></table>`;

const pageHtml = `<!doctype html><html lang="en"><head><title>Construct Appearance: The Tides</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Prime Ice Construct Appearance / Construct Appearance: The Tides</div>
  <div class="detail-header-common-describe">A construct appearance.</div>
  <div class="genshin-entry-child-page-module" id="10166_baseInfo">
    <div class="entry-common-module-title">Attributes</div>
    <div class="et-custom-editor">Appearance.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10167_gallery_character">
    <div class="entry-common-module-title">Gallery</div>
    <div class="et-custom-editor"><img src="https://example.com/construct.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10168_customize">
    <div class="entry-common-module-title">Details</div>
    <div class="et-custom-editor">${detailsHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Construct Appearance: The Tides",
  menu_name: "Prime Ice Construct Appearance",
  desc: "<p>A construct appearance.</p>",
  version: "1",
  modules: [
    {
      id: "10166",
      name: "Attributes",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "10167",
      name: "Gallery",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/construct.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "10168",
      name: "Details",
      components: [{ component_id: "customize", data: JSON.stringify({ data: detailsHtml }) }]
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

console.log("CONSTRUCT", JSON.stringify(result));
const shop = result.rows.find((row) => row.name === "Shop");
assert.ok(shop, `Shop row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(shop.qty, "1", `Details is one block, not per table: ${JSON.stringify(shop)}`);
assert.equal(shop.points, 20, `Details costs 20: ${JSON.stringify(shop)}`);
assert.equal(shop.loc, 10, `Details localization is 10: ${JSON.stringify(shop)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("construct appearance rewards OK");
