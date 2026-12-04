import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-text-edit-"));

const rowsHtml = (from, to) => {
  const parts = [];
  for (let i = from; i <= to; i += 1) {
    parts.push(`<tr><td>Связь ${i}</td><td>Описание связи ${i}</td></tr>`);
  }
  return parts.join("");
};

const sectionHtml = (from, to) => `
  <h3>Связи</h3>
  <table><tbody>${rowsHtml(from, to)}</tbody></table>`;

const editorHtml = () => `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">NPC Archive / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="10180_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Подробности</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="details-content">
          ${sectionHtml(1, 2)}
        </div></div>
      </div>
    </div>
  </div></div>
  <div class="ed-bottom"><div class="ed-bottom-btn">
    <div class="et-button">Сохранить черновик</div>
  </div></div>
</body></html>`;

const apiPage = (entryId) => ({
  id: entryId,
  name: "Тестовая статья",
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  modules: [
    {
      id: "10180",
      name: "Подробности",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: sectionHtml(1, 2) }) }
      ]
    }
  ]
});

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
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml() })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload = { retcode: 0, message: "OK", data: {} };
  if (url.pathname.endsWith("/entry_page_v2")) {
    const entryId = url.searchParams.get("entry_page_id") || "900909";
    payload = { retcode: 0, message: "OK", data: { page: apiPage(entryId) } };
  }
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

async function openEditor(entryId) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(2600);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForTimeout(1800);
  return { page, errors };
}

async function read(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.innerText)
    }));
    const orig = totals.find((item) => !/\bloc\b/.test(item.cls));
    const loc = totals.find((item) => /\bloc\b/.test(item.cls));
    return {
      original: orig ? orig.value : 0,
      localization: loc ? loc.value : 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });
}

// A sentence added inside an existing relationship row: content edit, 10.
{
  const { page, errors } = await openEditor("900909");
  assert.equal((await read(page)).original, 0, "до правки награда должна быть 0");
  await page.evaluate(() => {
    document.querySelector("[id='10180_customize'] .ed-module-btn-edit")?.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const cell = document.querySelector("#details-content table tbody tr td:nth-child(2)");
    if (cell) cell.textContent = "Дополнительное предложение в той же строке.";
    document.querySelector("[id='10180_customize'] .et-button[level='1']")?.click();
  });
  await page.waitForTimeout(2400);
  const textEdit = await read(page);
  console.log("TEXT EDIT", JSON.stringify(textEdit));
  assert.equal(textEdit.original, 10, `текст в существующей строке должен стоить 10: ${textEdit.original}`);
  assert.ok(textEdit.localization <= textEdit.original, `локализация больше оригинала: ${JSON.stringify(textEdit)}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await page.close();
}

// A new table row is new content and is paid in full: 30 / 20.
{
  const { page, errors } = await openEditor("900908");
  await page.evaluate(() => {
    document.querySelector("[id='10180_customize'] .ed-module-btn-edit")?.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const table = document.querySelector("#details-content table tbody");
    for (const index of [3, 4, 5]) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>Связь ${index}</td><td>Описание связи ${index}</td>`;
      table.appendChild(tr);
    }
    document.querySelector("[id='10180_customize'] .et-button[level='1']")?.click();
  });
  await page.waitForTimeout(2400);
  const newRow = await read(page);
  console.log("NEW ROW", JSON.stringify(newRow));
  assert.equal(newRow.original, 90, `три новые строки должны стоить 90: ${newRow.original}`);
  assert.equal(newRow.localization, 60, `локализация трёх строк должна быть 60: ${newRow.localization}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await page.close();
}

await context.close();
console.log("editor relationships rows OK");
