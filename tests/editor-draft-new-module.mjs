import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-draft-new-module-"));
const entryId = "900705";

// Before the import the editor only has the Text module.
const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Персонажи / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Текст</div>
          <div class="ed-module-btn-edit">✎</div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror">Опубликованный текст.</div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const draftTable = `
  <h3>Связи</h3>
  <table><tbody>
    <tr><td><custom-entry name="Двалин" epid="1" amount="0"></custom-entry></td></tr>
    <tr><td><custom-entry name="Аждаха" epid="2" amount="0"></custom-entry></td></tr>
  </tbody></table>`;

// The published API already returns the rejected draft, including the new
// Properties module.  Comparing with it would give 0 for the new module.
const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  desc: "<p>Короткое описание.</p>",
  version: "1",
  menu_name: "Персонажи",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Опубликованный текст.</p>" })
        }
      ]
    },
    {
      id: "20001",
      name: "Подробности",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: draftTable })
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
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);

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
      modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
          name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
          qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
          points: row.querySelector(".hwgc-rw-points")?.innerText || ""
        }))
      }))
    };
  });
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

const before = await read();
console.log("BEFORE", JSON.stringify(before));
assert.equal(number(before.total), 0, `до импорта черновика награда 0: ${before.total}`);

// Rejected-version dialog: "Использовать" imports the draft.
await page.evaluate(() => {
  const badge = document.createElement("div");
  badge.className = "ed-reject-note";
  badge.textContent = "Отклонено модератором";
  document.querySelector(".genshin-editor-child-page").prepend(badge);

  const dialog = document.createElement("div");
  dialog.className = "ed-dialog";
  dialog.innerHTML =
    "<p>Поданная статья не прошла проверку. Импортировать повторно для редактирования?</p>";
  const use = document.createElement("button");
  use.className = "et-button";
  use.textContent = "Использовать";
  dialog.appendChild(use);
  document.body.appendChild(dialog);
  use.click();
});

// The draft import adds a module that did not exist before.
await page.evaluate((html) => {
  const module = document.createElement("div");
  module.className = "ed-module";
  module.id = "20001_customize";
  module.innerHTML = `
    <div class="ed-module-wrapper">
      <div class="ed-module-top"><div class="ed-module-title">Подробности</div></div>
      <div class="ed-module-content"><div class="ProseMirror">${html}</div></div>
    </div>`;
  document.querySelector(".genshin-editor-child-page-content").appendChild(module);
}, draftTable);

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) >= 60;
  },
  { timeout: 12000 }
);

const after = await read();
console.log("AFTER", JSON.stringify(after));
assert.equal(
  number(after.total),
  160,
  `новый модуль из черновика: 2 связи × 80 = 160: ${after.total}`
);
assert.ok(
  after.modules.some(
    (module) =>
      /Подробности/i.test(module.title) &&
      module.rows.some((row) => number(row.points) === 160)
  ),
  `нет строки Relationship за 160: ${JSON.stringify(after.modules)}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor draft new module OK");
