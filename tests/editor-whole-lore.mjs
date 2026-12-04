import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-whole-lore-"));
const entryId = "909997";

const words = (count, prefix) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`).join(" ");
const loreText = words(100, "loreword");
const eventText = words(50, "eventword");

const editorHtml = `<!doctype html><html lang="en"><body>
  <div class="et-menu-type-value">Definitions / New Lore Article</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="95_customize">
      <div class="ed-module-top">
        <div class="ed-module-title">Lore</div>
        <div class="ed-module-btn-edit">✎</div>
        <div class="ed-module-btn"><div level="1" class="et-button">Confirm</div></div>
      </div>
      <div class="ed-module-content"><div class="ProseMirror">${loreText}</div></div>
    </div>
    <div class="ed-module" id="73_customize">
      <div class="ed-module-top">
        <div class="ed-module-title">Events</div>
        <div class="ed-module-btn-edit">✎</div>
        <div class="ed-module-btn"><div level="1" class="et-button">Confirm</div></div>
      </div>
      <div class="ed-module-content"><div class="ProseMirror">${eventText}</div></div>
    </div>
    <div class="ed-module" id="10082_timeline">
      <div class="ed-module-top">
        <div class="ed-module-title">Timeline</div>
        <div class="ed-module-btn-edit">✎</div>
        <div class="ed-module-btn"><div level="1" class="et-button">Confirm</div></div>
      </div>
      <div class="ed-module-content"><div class="ProseMirror">Empty</div></div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "New Lore Article",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  author_uid: "237301566",
  modules: [
    { id: "95", name: "Lore", components: [] },
    { id: "73", name: "Events", components: [] },
    { id: "10082", name: "Timeline", components: [] }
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => document.querySelectorAll(".ed-module").length >= 3, {
  timeout: 30000
});
await page.waitForTimeout(2400);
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
await page.waitForFunction(
  () =>
    Boolean(
      document
        .querySelector("#hwgc-root")
        ?.shadowRoot?.querySelector("[data-rw-action='editor-total']")
    ),
  { timeout: 30000 }
);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-rw-action='editor-total']")?.click();
});
await page.waitForTimeout(800);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  return {
    total: number(root.querySelector(".hwgc-rw-total")?.innerText),
    modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    }))
  };
});
console.log("WHOLE LORE", JSON.stringify(result, null, 1));

const byTitle = (title) => result.modules.find((module) => module.title === title);
const timeline = byTitle("Timeline");
assert.ok(
  !timeline || timeline.rows.length === 0,
  `empty Timeline must not be rewarded: ${JSON.stringify(timeline)}`
);
assert.ok(
  result.modules.some((module) =>
    module.rows.some((row) => /ID 237301566/i.test(row.name) && row.points === 70)
  ),
  `Lore must be paid by English words (100 × 0.65 → 70): ${JSON.stringify(result)}`
);
assert.ok(
  result.modules.some((module) =>
    module.rows.some((row) => /ID 237301566/i.test(row.name) && row.points === 30)
  ),
  `Events must be paid as lore too (50 × 0.65 → 30): ${JSON.stringify(result)}`
);
assert.ok(
  result.modules.some((module) =>
    module.rows.some((row) => row.points === 70 && row.loc === 50)
  ),
  `localization must be 70% of the original: ${JSON.stringify(result)}`
);
assert.equal(result.total, 100, `whole article total must be 70 + 30: ${JSON.stringify(result)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor whole lore OK");
