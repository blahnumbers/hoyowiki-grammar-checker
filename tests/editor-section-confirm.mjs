import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-section-confirm-"));
const entryId = "900303";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Архив NPC / Тестовая персона</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="0_abstract">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Abstract</div>
          <div class="ed-module-btn-edit">?</div>
        </div>
        <div class="ed-module-content">
          <div class="ed-module-header-child">
            <div class="ed-module-header-child-container">
              <div class="ed-module-header-child-title">Озвучивание</div>
              <div class="ProseMirror" id="voice-text">Старая реплика.</div>
            </div>
            <div class="ed-module-header-child-btn">
              <div level="1" class="et-button">Подтвердить</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Тестовая персона",
  desc: "<p>Короткое описание персонажа.</p>",
  version: "1",
  menu_name: "Архив NPC",
  modules: [
    {
      id: "1",
      name: "Характеристики",
      components: [
        {
          component_id: "baseInfo",
          data: JSON.stringify({
            list: [
              { key: "Имя:", value: ["<p>Тестовая персона</p>"] },
              { key: "Регион:", value: ["<p>Тейват</p>"] }
            ]
          })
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
assert.equal(number(before.total), 0, `до изменений награда должна быть 0: ${before.total}`);

// Change a section (child block) and press its own Confirm button.
await page.evaluate(() => {
  document.querySelector("#voice-text").textContent = "Новая реплика персонажа.";
  const confirm = document.querySelector(".ed-module-header-child .et-button[level='1']");
  confirm.click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) >= 30;
  },
  { timeout: 8000 }
);

const after = await read();
console.log("BEFORE", JSON.stringify(before));
console.log("AFTER", JSON.stringify(after));
assert.ok(
  after.rows.some((row) => /Voice-Over/i.test(row.name) && number(row.points) === 30),
  "после подтверждения раздела нет строки Voice-Over за 30"
);
assert.equal(number(after.total), 30, `?????????????? ?????? Voice-Over = 30: ${after.total}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor section confirm OK");
