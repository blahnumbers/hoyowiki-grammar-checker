import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-rejected-import-"));
const entryId = "900704";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Книги / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Текст</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
        <div class="ed-module-content">
          <div class="ProseMirror" id="body-text">Старый опубликованный текст статьи.</div>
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
      document.querySelector("#body-text").textContent =
        "Новый текст отклонённой статьи.";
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
  desc: "<p>Короткое описание статьи.</p>",
  version: "1",
  menu_name: "Книги",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Старый опубликованный текст статьи.</p>" })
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
assert.equal(number(before.total), 0, `до импорта награда 0: ${before.total}`);

// "Не использовать" closes the dialog without importing: nothing to reward.
await page.evaluate(() => document.getElementById("decline").click());
await page.waitForTimeout(1500);
const declined = await read();
assert.equal(number(declined.total), 0, `отказ от импорта не даёт баллов: ${declined.total}`);

// Reload so the rejected dialog is shown again, then press «Использовать».
await page.reload({ waitUntil: "domcontentloaded" });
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

await page.evaluate(() => document.getElementById("accept").click());
await page.waitForTimeout(2000);

const after = await read();
console.log("BEFORE", JSON.stringify(before));
console.log("AFTER", JSON.stringify(after));
assert.equal(
  number(after.total),
  0,
  `исправления после импорта отклонённой версии не оплачиваются: ${after.total}`
);
assert.equal(after.rows.length, 0, "исправление не должно создавать строки награды");

// A genuinely new table row is new content and is paid.
await page.evaluate(() => {
  document.querySelector("[id='18_body'] .ed-module-btn-edit")?.click();
  const text = document.querySelector("#body-text");
  const table = document.createElement("table");
  table.innerHTML =
    "<tbody><tr><td>Новая строка</td><td>Значение</td></tr></tbody>";
  text.appendChild(table);
  document.querySelector("[id='18_body'] .et-button[level='1']")?.click();
});
await page.waitForTimeout(2200);
const added = await read();
console.log("ADDED", JSON.stringify(added));
assert.ok(
  number(added.total) > 0,
  `новая таблица после импорта должна оплачиваться: ${added.total}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor rejected import OK");
