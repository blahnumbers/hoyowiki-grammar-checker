import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-return-"));
const entryId = "900601";
const otherEntryId = "900602";

let savedDraft = false;

const rows = (count) =>
  Array.from({ length: count })
    .map(
      (_, index) =>
        `<tr><td><custom-entry name="Связь ${index + 1}" epid="${index + 1}" amount="0"></custom-entry></td><td>Рэйндоттир: Текст ${index + 1}, упоминание в диалоге.</td></tr>`
    )
    .join("");
const mentionsHtml = (count) => `<table><tbody>${rows(count)}</tbody></table>`;

const editorHtml = (mentionsCount) => `<!doctype html><html lang="ru"><body>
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
        <div class="ed-module-content" id="mentions-content">${mentionsHtml(mentionsCount)}</div>
      </div>
    </div>
  </div></div>
</body></html>`;

const otherHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Архив NPC / Другая персона</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top"><div class="ed-module-title">Текст</div></div>
        <div class="ed-module-content"><div class="ProseMirror">Другая статья.</div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = (id) =>
  id === entryId
    ? {
        id: entryId,
        name: "Тестовая персона",
        desc: "<p>Короткое описание персонажа.</p>",
        version: "1",
        menu_name: "Архив NPC",
        modules: [
          {
            id: "93",
            name: "Упоминания",
            components: [
              {
                component_id: "customize",
                data: JSON.stringify({ data: mentionsHtml(3) })
              }
            ]
          }
        ]
      }
    : {
        id: otherEntryId,
        name: "Другая персона",
        desc: "<p>Другая статья.</p>",
        version: "1",
        menu_name: "Архив NPC",
        modules: [
          {
            id: "18",
            name: "Текст",
            components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>Другая статья.</p>" }) }]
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

await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) => {
  const id = route.request().url().match(/\/editor\/(\d+)/)?.[1] || "";
  const body =
    id === otherEntryId
      ? otherHtml
      : editorHtml(id === entryId ? (savedDraft ? 6 : 3) : 3);
  return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body });
});
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2**", (route) => {
  const url = new URL(route.request().url());
  const id = url.searchParams.get("entry_page_id") || "";
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage(id) } })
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
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

async function openReward() {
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
}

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

await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => Boolean(document.querySelector(".ed-module")), { timeout: 30000 });
await page.waitForTimeout(2400);
await openReward();

const initial = await read();
assert.equal(number(initial.total), 0, `до изменений награда должна быть 0: ${initial.total}`);

// Add three mentions.
await page.evaluate(() => {
  document.querySelector(".ed-module-btn-edit")?.click();
  const body = document.querySelector("#mentions-content table tbody");
  for (let index = 3; index < 6; index += 1) {
    const row = document.createElement("tr");
    const linkCell = document.createElement("td");
    const link = document.createElement("custom-entry");
    link.setAttribute("name", `Новая связь ${index + 1}`);
    link.setAttribute("epid", String(100 + index));
    link.setAttribute("amount", "0");
    linkCell.appendChild(link);
    const textCell = document.createElement("td");
    textCell.textContent = `Рэйндоттир: Новый текст ${index + 1}, упоминание в диалоге.`;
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
    return Number(String(total).replace(/\D/g, "")) >= 120;
  },
  { timeout: 8000 }
);
const afterAdd = await read();
assert.equal(number(afterAdd.total), 120, `3 добавленные связи = 120: ${afterAdd.total}`);

// Switch to another article and back; the draft keeps the added mentions.
savedDraft = true;
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${otherEntryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => Boolean(document.querySelector(".ed-module")), { timeout: 30000 });
await page.waitForTimeout(1500);

await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => Boolean(document.querySelector(".ed-module")), { timeout: 30000 });
await page.waitForTimeout(2400);
await openReward();

const afterReturn = await read();
console.log("INITIAL", JSON.stringify(initial));
console.log("AFTER ADD", JSON.stringify(afterAdd));
console.log("AFTER RETURN", JSON.stringify(afterReturn));
assert.equal(
  number(afterReturn.total),
  120,
  `после возврата должны считаться только добавления (120): ${afterReturn.total}`
);
assert.ok(
  afterReturn.rows.some((row) => row.qty === "3" && number(row.points) === 120),
  "после возврата должна остаться строка за 3 добавленные связи"
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor return baseline OK");
