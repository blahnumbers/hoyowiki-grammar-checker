import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-edit-sessions-"));
const entryId = "900701";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Книги / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Текст</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3">
              <div level="3" class="et-button">Отменить</div>
              <div level="1" class="et-button">Подтвердить</div>
            </div>
          </div>
        </div>
        <div class="ed-module-content">
          <div class="ProseMirror" id="body-text">Старый текст статьи.</div>
        </div>
      </div>
    </div>
  </div></div>
  <button class="et-button">Сохранить черновик</button>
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
          data: JSON.stringify({
            data: "<p>Опубликованный текст, который отличается от редактора.</p>"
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
await page.waitForTimeout(1200);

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

const initial = await read();
assert.equal(number(initial.total), 0, `до правки награда должна быть 0: ${initial.total}`);

// Change the text WITHOUT pressing Edit: it must not count.
await page.evaluate(() => {
  document.querySelector("#body-text").textContent = "Текст изменён без редактирования.";
});
await page.waitForTimeout(1600);
const withoutEdit = await read();
console.log("WITHOUT EDIT", JSON.stringify(withoutEdit));
assert.equal(
  number(withoutEdit.total),
  0,
  `изменение без кнопки «Редактировать» не должно считаться: ${withoutEdit.total}`
);

// Now edit and confirm explicitly.
await page.evaluate(() => {
  document.querySelector("[id='18_body'] .ed-module-btn-edit")?.click();
  document.querySelector("#body-text").textContent =
    "Новый текст, добавленный писателем через редактирование модуля.";
  document.querySelector("[id='18_body'] .et-button[level='1']")?.click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) >= 60;
  },
  { timeout: 8000 }
);

const afterConfirm = await read();
console.log("AFTER CONFIRM", JSON.stringify(afterConfirm));
assert.equal(number(afterConfirm.total), 60, `подтверждённая правка = 60: ${afterConfirm.total}`);
assert.ok(
  afterConfirm.rows.some((row) => /Text/i.test(row.name) && number(row.points) === 60),
  "нет строки Text за 60"
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor edit sessions OK");
