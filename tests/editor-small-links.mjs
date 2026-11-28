import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-small-links-"));
const entryId = "900501";

const rows = (count) =>
  Array.from({ length: count })
    .map(
      (_, index) =>
        `<tr><td><custom-entry name="Связь ${index + 1}" epid="${index + 1}" amount="0"></custom-entry></td><td>Текст ${index + 1}.</td></tr>`
    )
    .join("");
const mentionsHtml = `<table><tbody>${rows(8)}</tbody></table>`;

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Архив NPC / Тестовая персона</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="93_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Упоминания</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3">
              <div level="1" class="et-button">Подтвердить</div>
            </div>
          </div>
        </div>
        <div class="ed-module-content" id="mentions-content">${mentionsHtml}</div>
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
      id: "93",
      name: "Упоминания",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mentionsHtml }) }]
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
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: row.querySelector(".hwgc-rw-points")?.innerText || ""
      }))
    };
  });
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

const before = await read();
assert.equal(number(before.total), 0, `до изменений награда должна быть 0: ${before.total}`);

// Add two links as two new rows in an already large mentions table.
await page.evaluate(() => {
  document.querySelector(".ed-module-btn-edit")?.click();
  const body = document.querySelector("#mentions-content table tbody");
  for (let index = 0; index < 2; index += 1) {
    const row = document.createElement("tr");
    const linkCell = document.createElement("td");
    const link = document.createElement("custom-entry");
    link.setAttribute("name", `Новая связь ${index + 1}`);
    link.setAttribute("epid", String(100 + index));
    link.setAttribute("amount", "0");
    linkCell.appendChild(link);
    const textCell = document.createElement("td");
    textCell.textContent = `Новый текст ${index + 1}.`;
    row.appendChild(linkCell);
    row.appendChild(textCell);
    body.appendChild(row);
  }
  document.querySelector(".ed-module-btn .et-button[level='1']").click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) > 0;
  },
  { timeout: 8000 }
);

const after = await read();
console.log("BEFORE", JSON.stringify(before));
console.log("AFTER", JSON.stringify(after));
assert.equal(number(after.total), 10, `маленькая правка должна дать 10: ${after.total}`);
assert.ok(
  after.rows.length === 1 && number(after.rows[0].points) === 10,
  `должна быть одна строка за 10: ${JSON.stringify(after.rows)}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor small links OK");
