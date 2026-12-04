import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-lore-en-"));
const entryId = "909998"; // deliberately absent from the check list

const moduleHtml = (id, title, textId) => `
  <div class="ed-module" id="${id}_customize">
    <div class="ed-module-wrapper">
      <div class="ed-module-top">
        <div class="ed-module-title">${title}</div>
        <div class="ed-module-btn-edit">✎</div>
        <div class="ed-module-btn"><div level="1" class="et-button">Confirm</div></div>
      </div>
      <div class="ed-module-content"><div class="ProseMirror" id="${textId}"></div></div>
    </div>
  </div>`;

const editorHtml = `<!doctype html><html lang="en"><body>
  <div class="et-menu-type-value">Definitions / New Lore Article</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    ${moduleHtml("95", "Lore", "lore-text")}
    ${moduleHtml("73", "Events", "events-text")}
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "New Lore Article",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  modules: [
    { id: "95", name: "Lore", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] },
    { id: "73", name: "Events", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] }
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
await page.waitForFunction(() => document.querySelectorAll(".ed-module").length >= 2, { timeout: 30000 });
await page.waitForTimeout(2600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(250);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1500);

const words = (count) => Array.from({ length: count }, (_, index) => `word${index + 1}`).join(" ");
await page.evaluate((text) => {
  document.querySelector("[id='95_customize'] .ed-module-btn-edit")?.click();
  document.getElementById("lore-text").textContent = text;
  document.querySelector("[id='95_customize'] .et-button[level='1']")?.click();
}, words(100));
await page.waitForTimeout(2200);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    return {
      total: number(root?.querySelector(".hwgc-rw-total")?.innerText),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      })),
      counts: [...root.querySelectorAll(".hwgc-rw-mod .hwgc-rw-counts")].map((n) => n.innerText)
    };
  });

// Without the author icon the automatic detection is off: nothing is paid until
// the moderator turns on the word-based lore toggle.
const before = await read();
console.log("EN LORE BEFORE TOGGLE", JSON.stringify(before));
assert.equal(before.total, 0, `lore must wait for the toggle: ${JSON.stringify(before)}`);

await page.evaluate(() => {
  document
    .querySelector("#hwgc-root")
    ?.shadowRoot?.querySelector("[data-rw-kind='special-lore']")
    ?.click();
});
await page.waitForTimeout(1200);
const result = await read();
console.log("EN LORE AFTER TOGGLE", JSON.stringify(result));
assert.ok(result.total > 0, `English lore must be paid by words: ${JSON.stringify(result)}`);
assert.equal(result.total, 70, `100 words × 0.65 = 65 → 70: ${JSON.stringify(result)}`);
assert.ok(
  result.rows.some((row) => /ID 237301566/i.test(row.name)),
  `word-based label missing: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor lore words EN OK");
