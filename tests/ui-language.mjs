import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-ui-language-"));
const entryId = "900801";

const pageHtml = `<!doctype html><html><head><title>Test article - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Home / Books / Test article</div>
<main>
  <div class="detail-header-common-describe">Short English description of the article.</div>
  <div class="genshin-entry-child-page-module" id="18_body">
    <div class="entry-common-module-title">Text</div>
    <div class="et-custom-editor"><p>This is the English body of the article.</p></div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Test article",
  menu_name: "Books",
  desc: "<p>Short English description of the article.</p>",
  version: "1",
  modules: [
    {
      id: "18",
      name: "Text",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>This is the English body of the article.</p>" })
        }
      ]
    }
  ]
};

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  locale: "ru-RU",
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
await context.addCookies([
  { name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }
]);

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
await page.waitForTimeout(1600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);

const text = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  if (!root) return "";
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let value = "";
  while (walker.nextNode()) {
    const parent = walker.currentNode.parentElement;
    if (parent && parent.closest("style, script")) continue;
    value += walker.currentNode.nodeValue + "\n";
  }
  return value;
});
const cyrillic = text.match(/[А-Яа-яЁё]/g) || [];
const idx = text.search(/[?-??-???]/);
console.log("SNIPPET", JSON.stringify(text.slice(Math.max(0, idx - 60), idx + 120)));
console.log("TITLE", JSON.stringify(text.slice(0, 120)));
assert.equal(
  cyrillic.length,
  0,
  `English page must not contain Russian UI text: ${JSON.stringify(cyrillic.slice(0, 20))}`
);

const check = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-check']")?.click();
  return root?.querySelector("[data-role='title']")?.getAttribute("data-title") || "";
});
assert.ok(/HoYoWiki Check/i.test(check), `check view title must be English: ${check}`);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("ui language OK");
