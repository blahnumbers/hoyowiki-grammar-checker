import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-cardbox-"));
const entryId = "901103";

const detailsHtml = `
  <h3>Source</h3>
  <h3>Card Shop (Nod-Krai)</h3>
  <table><tbody><tr><td>Item</td><td>Price</td></tr><tr><td>Card</td><td>1000</td></tr></tbody></table>
  <h3>Soundtracks</h3>
  <p>Nod-Krai OST</p>`;

const pageHtml = `<!doctype html><html lang="en"><head><title>Card Box</title></head>
<body><main class="genshin-entry-page">
  <div class="detail-header-common-describe">Card box description.</div>
  <div class="breadcrumb">Home / Card Box / Nod-Krai</div>
  <div class="genshin-entry-child-page-module" id="10151_baseInfo">
    <div class="entry-common-module-title">Attributes</div>
    <div class="et-custom-editor">Card box attributes.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10152_gallery_character">
    <div class="entry-common-module-title">Gallery</div>
    <div class="et-custom-editor"><img src="https://example.com/box.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10153_customize">
    <div class="entry-common-module-title">Properties</div>
    <div class="et-custom-editor">${detailsHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Nod-Krai",
  menu_name: "Card Box",
  desc: "<p>Card box description.</p>",
  version: "1",
  filter_values: {},
  modules: [
    {
      id: "10151",
      name: "Attributes",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [{ key: "Name", value: ["Nod-Krai"] }] }) }]
    },
    {
      id: "10152",
      name: "Gallery",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({ list: [{ key: "A", img: "https://example.com/box.png", imgDesc: "" }] })
        }
      ]
    },
    {
      id: "10153",
      name: "Properties",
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
await page.waitForTimeout(2500);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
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

console.log("CARD BOX", JSON.stringify(result));
assert.equal(result.original, 70, `Card Box total must be 70: ${JSON.stringify(result)}`);
assert.equal(result.localization, 50, `Card Box localization must be 50: ${JSON.stringify(result)}`);
assert.equal(
  result.rows.filter((row) => /Gallery/i.test(row.name)).length,
  1,
  `Gallery must not be counted twice: ${JSON.stringify(result.rows)}`
);
assert.ok(
  result.rows.some((row) => /Shop/i.test(row.name) && row.points === 20 && row.loc === 10),
  `Shop must be 20 / 10: ${JSON.stringify(result.rows)}`
);
assert.ok(
  result.rows.some((row) => /Soundtrack/i.test(row.name) && row.points === 20 && row.loc === 10),
  `Soundtrack must be 20 / 10: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("card box OK");
