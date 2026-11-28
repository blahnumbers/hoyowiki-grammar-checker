import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-filter-"));
const entryId = "900101";

const editorHtml = `<!doctype html><html lang="en"><body>
  <div class="et-menu-type-value">Books / Test article</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="0_abstract">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Icons &amp; Description</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-filter">
            <label class="c-entry-tag-item"><input type="checkbox" id="filter-world" checked> World</label>
            <label class="c-entry-tag-item"><input type="checkbox" id="filter-quest"> Quest</label>
          </div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3">
              <div level="1" class="et-button">Confirm</div>
            </div>
          </div>
        </div>
        <div class="ed-module-content">
          <div class="et-custom-editor">Short article description.</div>
        </div>
      </div>
    </div>
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Text</div>
        </div>
        <div class="ed-module-content">
          <div class="ProseMirror">Article body text.</div>
        </div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Test article",
  desc: "<p>Short article description.</p>",
  version: "1",
  menu_name: "Books",
  modules: [
    {
      id: "18",
      name: "Text",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: "<p>Article body text.</p>" }) }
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

await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});

// Let the extension capture the baseline before the filter is added.
await page.waitForTimeout(2600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1400);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total")?.innerText || "",
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: row.querySelector(".hwgc-rw-points")?.innerText || ""
      }))
    };
  });
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

const before = await read();
assert.equal(number(before.total), 0, `before edits the reward must be 0: ${before.total}`);

// Toggle a filter checkbox through the live property only (no attribute).
await page.evaluate(() => {
  document.querySelector("[id='0_abstract'] .ed-module-btn-edit")?.click();
  document.querySelector("#filter-quest").checked = true;
  document.querySelector("[id='0_abstract'] .ed-module-btn .et-button[level='1']").click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) >= 10;
  },
  { timeout: 8000 }
);

const after = await read();
console.log("BEFORE", JSON.stringify(before));
console.log("AFTER CHECKBOX", JSON.stringify(after));
assert.equal(
  number(after.total),
  10,
  `changing an Abstract filter must give 10: ${after.total}`
);
assert.ok(
  after.rows.some((row) => /Icons & Description/i.test(row.name) && number(row.points) === 10),
  "no Abstract row worth 10"
);

// Adding a tag chip is still detected (markup change).
await page.evaluate(() => {
  document.querySelector("[id='0_abstract'] .ed-module-btn-edit")?.click();
  const filter = document.querySelector("[id='0_abstract'] .ed-module-filter");
  const tag = document.createElement("span");
  tag.className = "c-entry-tag-item active";
  tag.textContent = "Event";
  filter.appendChild(tag);
  document.querySelector("[id='0_abstract'] .ed-module-btn .et-button[level='1']").click();
});
await page.waitForTimeout(1800);
const afterTag = await read();
console.log("AFTER TAG", JSON.stringify(afterTag));
assert.ok(
  afterTag.rows.some((row) => /Icons & Description/i.test(row.name) && number(row.points) === 10),
  `tag change was not detected: ${JSON.stringify(afterTag.rows)}`
);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor abstract filter OK");
