import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-media-inline-"));
const entryId = "900901";

const entry = (index, image) => `
<table><tbody><tr>
  <td>${image ? `<img src="https://example.com/${image}.png">` : ""}</td>
  <td>
    <h3>Announcement ${index}</h3>
    <p>4 августа 2022. Short description of the media entry number ${index}.</p>
    <a href="https://www.hoyolab.com/article/${index}">HoYoLab</a>
  </td>
</tr></tbody></table>`;

const propertiesContent = `
<h3>Media</h3>
${entry(1, "a")}
${entry(2, "b")}
<table><tbody><tr><td><h3>Link only</h3><p>hoyolab.com/article/3</p></td></tr></tbody></table>
`;

const pageHtml = `<!doctype html><html><head><title>Test - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Home / Definitions / Test article</div>
<main>
  <div class="detail-header-common-describe">Short description of the article.</div>
  <div class="genshin-entry-child-page-module" id="72_properties">
    <div class="entry-common-module-title">Properties</div>
    <div class="et-custom-editor">${propertiesContent}</div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Test article",
  menu_name: "Definitions",
  desc: "<p>Short description of the article.</p>",
  version: "1",
  modules: [
    {
      id: "72",
      name: "Properties",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: propertiesContent }) }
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

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage } })
  })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(2200);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1800);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    totals: [...root.querySelectorAll(".hwgc-rw-total")].map((item) => item.innerText),
    modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: row.querySelector(".hwgc-rw-points")?.innerText || "",
        loc: row.querySelector(".hwgc-rw-loc")?.innerText || ""
      }))
    }))
  };
});
console.log("RESULT", JSON.stringify(result));
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

const properties = result.modules.find((module) => /Properties/i.test(module.title));
assert.ok(properties, "Properties module is missing");
const media = properties.rows.find((row) => /^Media$/i.test(row.name));
assert.ok(media, `Media row is missing: ${JSON.stringify(properties.rows)}`);
assert.equal(
  number(media.points),
  120,
  `2 image media entries (50) + 1 link-only (20) = 120: ${media.points}`
);
assert.equal(number(media.loc), 90, `localization 2×40 + 10 = 90: ${media.loc}`);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("inline media OK");
