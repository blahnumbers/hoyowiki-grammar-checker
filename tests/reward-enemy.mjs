import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-enemy-"));
const entryId = "903001";

const tutorialRows = Array.from(
  { length: 4 },
  (_, index) => `<tr><td>Move ${index + 1}: dodge the attack.</td></tr>`
).join("");

const achievementsRows = Array.from(
  { length: 2 },
  (_, index) =>
    `<tr><td>Achievement ${index + 1}</td><td>Defeat the enemy.</td><td>5 Primogems</td></tr>`
).join("");

const propertiesHtml = `
  <table><tbody><tr><td><h3>Tutorial</h3></td></tr></tbody></table>
  <table><tbody>${tutorialRows}</tbody></table>
  <table><tbody><tr><td><h3>Location</h3></td></tr></tbody></table>
  <table><tbody><tr><td>Location map</td></tr></tbody></table>
  <table><tbody><tr><td><h3>Achievements</h3></td></tr></tbody></table>
  <table><tbody>
    <tr><td>Achievement</td><td>Description</td><td>Reward</td></tr>
    ${achievementsRows}
  </tbody></table>
  <table><tbody><tr><td><h3>Animations</h3></td></tr></tbody></table>
  <table><tbody><tr><td>
    <custom-image url="https://example.com/move-1.gif"></custom-image>
    <custom-image url="https://example.com/move-2.gif"></custom-image>
  </td></tr></tbody></table>`;

// A normal Media section whose content table contains its own sub-heading, and
// a Tutorial that contains only images/gifs plus a HoYoLab banner.  Both are
// priced as Media (50 / 40).
const mediaPropertiesHtml = `
  <table><tbody><tr><td><h3>Media</h3></td></tr></tbody></table>
  <table><tbody>
    <tr><td><h3>Version Trailer</h3></td></tr>
    <tr><td>
      <custom-image url="https://example.com/trailer.png"></custom-image>
      <p>December 20, 2024 — version trailer description.</p>
    </td></tr>
  </tbody></table>
  <table><tbody><tr><td><h3>Tutorial</h3></td></tr></tbody></table>
  <table><tbody><tr><td>
    <custom-image url="https://example.com/boss-1.gif"></custom-image>
    <custom-image url="https://example.com/boss-2.gif"></custom-image>
    <div class="custom-post-item">HoYoLAB banner</div>
  </td></tr></tbody></table>`;

const pageHtml = `<!doctype html><html lang="en"><head><title>Cryo Hypostasis</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Enemies and Monsters / Cryo Hypostasis</div>
  <div class="detail-header-common-describe">An enemy.</div>
  <div class="genshin-entry-child-page-module" id="11_baseInfo">
    <div class="entry-common-module-title">Attributes</div>
    <div class="et-custom-editor">Elemental creature.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="12_drop_material">
    <div class="entry-common-module-title">Loot</div>
    <div class="et-custom-editor">Mora and crystal drops.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="30_textual_research">
    <div class="entry-common-module-title">Additional Information</div>
    <div class="et-custom-editor">Extra enemy notes.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="82_gallery_character">
    <div class="entry-common-module-title">Gallery</div>
    <div class="et-custom-editor"><img src="https://example.com/enemy.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="37_customize">
    <div class="entry-common-module-title">Properties</div>
    <div class="et-custom-editor">${propertiesHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="38_customize">
    <div class="entry-common-module-title">Properties</div>
    <div class="et-custom-editor">${mediaPropertiesHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Cryo Hypostasis",
  menu_name: "Enemies and Monsters",
  desc: "<p>An enemy.</p>",
  version: "1",
  modules: [
    {
      id: "11",
      name: "Attributes",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "12",
      name: "Loot",
      components: [
        { component_id: "drop_material", data: JSON.stringify({ list: [] }) }
      ]
    },
    {
      id: "30",
      name: "Additional Information",
      components: [
        {
          component_id: "textual_research",
          data: JSON.stringify({ list: [{ title: "Notes", desc: "Extra enemy notes." }] })
        }
      ]
    },
    {
      id: "82",
      name: "Gallery",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/enemy.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "37",
      name: "Properties",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: propertiesHtml }) }
      ]
    },
    {
      id: "38",
      name: "Properties",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: mediaPropertiesHtml }) }
      ]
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

console.log("ENEMY", JSON.stringify(result));
const row = (name) => result.rows.find((item) => item.name === name);

assert.equal(row("Loot")?.points, 20, `Loot costs 20: ${JSON.stringify(result.rows)}`);
assert.equal(
  row("Additional Information")?.points,
  20,
  `Additional Information costs 20: ${JSON.stringify(result.rows)}`
);
assert.equal(
  row("Guide")?.points,
  100,
  `a single Tutorial table with 4 rows is a Guide: ${JSON.stringify(result.rows)}`
);
assert.equal(row("Guide")?.loc, 70, `Guide localization is 70: ${JSON.stringify(result.rows)}`);
assert.equal(row("Location")?.points, 20, `Location costs 20: ${JSON.stringify(result.rows)}`);
assert.equal(
  row("Achievements")?.points,
  20,
  `Achievements costs 20: ${JSON.stringify(result.rows)}`
);
assert.equal(
  row("Achievements")?.loc,
  10,
  `Achievements localization is 10: ${JSON.stringify(result.rows)}`
);
assert.equal(
  row("Animations")?.qty,
  "2",
  `two gifs: ${JSON.stringify(result.rows)}`
);
assert.equal(
  row("Animations")?.points,
  20,
  `2 gifs × 10: ${JSON.stringify(result.rows)}`
);
assert.equal(
  row("Animations")?.loc,
  10,
  `2 gifs × 5 localization: ${JSON.stringify(result.rows)}`
);

const mediaRows = result.rows.filter((item) => item.name === "Media");
assert.equal(
  mediaRows.length,
  2,
  `normal Media and image/gif Tutorial are two Media rows: ${JSON.stringify(result.rows)}`
);
assert.equal(
  mediaRows.reduce((sum, item) => sum + item.points, 0),
  100,
  `two Media rows × 50: ${JSON.stringify(mediaRows)}`
);
assert.equal(
  mediaRows.reduce((sum, item) => sum + item.loc, 0),
  80,
  `two Media rows × 40 localization: ${JSON.stringify(mediaRows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("enemy rewards OK");
