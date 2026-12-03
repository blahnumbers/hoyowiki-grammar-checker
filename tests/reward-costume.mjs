import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-costume-"));
const entryId = "902401";

const propertiesHtml = `
  <h3>Popularity Gift</h3>
  <table><tbody>
    <tr><td>Goal</td><td>Reward</td></tr>
    <tr><td>Reach 800 points</td><td>Hurlock Variations</td></tr>
  </tbody></table>
  <h3>Shop</h3>
  <table><tbody>
    <tr><td>Product</td><td>Price</td></tr>
    <tr><td>Hurlock Variations</td><td>1680 Genesis Crystals</td></tr>
  </tbody></table>`;

const titleTable = `
  <table><tbody>
    <tr><td><h3>Announcement</h3></td></tr>
  </tbody></table>`;

const mediaTable = (index) => `
  <table><tbody>
    <tr><td>
      <custom-image url="https://example.com/outfit-${index}.png"></custom-image>
      <p>June ${index + 1}, 2026 — outfit media announcement text for block ${index}.</p>
      <a href="https://example.com/outfit-article-${index}">Read more</a>
    </td></tr>
  </tbody></table>`;

const mediaHtml = `${titleTable}${mediaTable(1)}${mediaTable(2)}`;

const pageHtml = `<!doctype html><html lang="en"><head><title>Hurlock Variations</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Outfit / Hurlock Variations</div>
  <div class="detail-header-common-describe">An outfit.</div>
  <div class="genshin-entry-child-page-module" id="10009_baseInfo">
    <div class="entry-common-module-title">Attributes</div>
    <div class="et-custom-editor">Outfit.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10010_gallery_character">
    <div class="entry-common-module-title">Gallery</div>
    <div class="et-custom-editor"><img src="https://example.com/outfit.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10012_story">
    <div class="entry-common-module-title">Description</div>
    <div class="et-custom-editor">The story of the outfit.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10013_customize">
    <div class="entry-common-module-title">Properties</div>
    <div class="et-custom-editor">${propertiesHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10014_customize">
    <div class="entry-common-module-title">Media</div>
    <div class="et-custom-editor">${mediaHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Hurlock Variations",
  menu_name: "Outfit",
  desc: "<p>An outfit.</p>",
  version: "1",
  modules: [
    {
      id: "10009",
      name: "Attributes",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "10010",
      name: "Gallery",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/outfit.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "10012",
      name: "Description",
      components: [{ component_id: "story", data: JSON.stringify({ list: [{ text: "The story of the outfit." }] }) }]
    },
    {
      id: "10013",
      name: "Properties",
      components: [{ component_id: "customize", data: JSON.stringify({ data: propertiesHtml }) }]
    },
    {
      id: "10014",
      name: "Media",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mediaHtml }) }]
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

console.log("COSTUME", JSON.stringify(result));
for (const label of ["Event", "Shop"]) {
  const row = result.rows.find((item) => item.name === label);
  assert.ok(row, `${label} row is missing: ${JSON.stringify(result.rows)}`);
  assert.equal(row.qty, "1", `${label}: one table: ${JSON.stringify(row)}`);
  assert.equal(row.points, 20, `${label}: one table costs 20: ${JSON.stringify(row)}`);
  assert.equal(row.loc, 10, `${label}: one table localization is 10: ${JSON.stringify(row)}`);
}

const media = result.rows.find((row) => row.name === "Media");
assert.ok(media, `Media row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(media.qty, "2", `two rich media tables: ${JSON.stringify(media)}`);
assert.equal(media.points, 100, `2 media tables × 50: ${JSON.stringify(media)}`);
assert.equal(media.loc, 80, `2 media tables × 40 localization: ${JSON.stringify(media)}`);

const description = result.rows.find((row) => row.name === "Description");
assert.ok(description, `Description row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(description.points, 60, `Outfit Description costs 60: ${JSON.stringify(description)}`);
assert.equal(description.loc, 60, `Outfit Description localization is 60: ${JSON.stringify(description)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("costume rewards OK");
