import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-rejected-additional-"));
const entryId = "900706";

const record = (index) => `
  <div class="ed-story-item">
    <div class="ed-story-item-container">
      <div class="ed-story-item-top">
        <div class="ed-story-item-text">
          <div class="ed-story-item-title">Запись ${index}</div>
        </div>
      </div>
      <div class="ed-story-item-content"><p>Описание записи ${index}.</p></div>
    </div>
  </div>`;

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">NPC Archive / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="0_abstract">
      <div class="ed-module-wrapper">
        <div class="ed-module-top"><div class="ed-module-title">Описание</div></div>
        <div class="ed-module-content">
          <div class="ProseMirror" id="abstract-text">Короткое описание персонажа.</div>
          <div class="ed-module-header-child" id="additional-child">
            <div class="ed-module-header-child-top">
              <div class="ed-module-header-child-title">Дополнительно</div>
            </div>
            <div class="ed-module-header-child-content" id="additional-list">
              ${record(1)}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div></div>
  <div class="hoyowiki-dialog" id="reject-dialog">
    <div class="dialog-body">
      <h3>Внимание!</h3>
      <p>Поданная статья не прошла проверку. Импортировать повторно для редактирования?</p>
      <button type="button" id="decline">Не использовать</button>
      <button type="button" id="accept">Использовать</button>
    </div>
  </div>
  <script>
    document.getElementById("accept").addEventListener("click", () => {
      document.getElementById("additional-list").insertAdjacentHTML("beforeend", ${JSON.stringify(
        record(2) + record(3)
      )});
      document.getElementById("reject-dialog").remove();
    });
    document.getElementById("decline").addEventListener("click", () => {
      document.getElementById("reject-dialog").remove();
    });
  </script>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  desc: "<p>Короткое описание персонажа.</p>",
  version: "1",
  menu_name: "NPC Archive",
  modules: [
    {
      id: "18",
      name: "Описание",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Короткое описание персонажа.</p>" })
        }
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
await page.waitForFunction(() => Boolean(document.querySelector(".ed-module")), { timeout: 30000 });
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
await page.waitForTimeout(1800);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    return {
      total: number(root.querySelector(".hwgc-rw-total")?.innerText),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });

const before = await read();
console.log("BEFORE", JSON.stringify(before));
assert.equal(before.total, 0, `before the import the reward must be 0: ${JSON.stringify(before)}`);

await page.evaluate(() => document.getElementById("accept").click());
await page.waitForTimeout(2200);

const after = await read();
console.log("AFTER", JSON.stringify(after));
const additional = after.rows.find((row) => /Additional Information/i.test(row.name));
assert.ok(additional, `Additional Information row is missing: ${JSON.stringify(after.rows)}`);
assert.equal(additional.qty, "2", `two new records must be counted: ${JSON.stringify(additional)}`);
assert.equal(additional.points, 60, `2 × 30 = 60: ${JSON.stringify(additional)}`);
assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);

await context.close();
console.log("editor rejected additional OK");
