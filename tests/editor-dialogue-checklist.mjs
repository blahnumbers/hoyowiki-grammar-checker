import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-dialogue-checklist-"));
const entryId = "6404"; // Archon Quest with dialogue = 120 in the check list.

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Archon Quests / Unexpected Power</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="139_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Диалоги</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div level="1" class="et-button">Подтвердить</div>
          </div>
        </div>
        <div class="ed-module-content" id="dialogues">
          <table><tbody>
            <tr><td>Паймон: Старая реплика.</td></tr>
          </tbody></table>
        </div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Unexpected Power",
  desc: "<p>Квестовая статья.</p>",
  version: "1",
  menu_name: "Archon Quests",
  modules: [
    {
      id: "139",
      name: "Диалоги",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({
            data: "<table><tbody><tr><td>Паймон: Старая реплика.</td></tr></tbody></table>"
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
await page.waitForTimeout(1400);

await page.evaluate(() => {
  document.querySelector(".ed-module-btn-edit")?.click();
  const body = document.querySelector("#dialogues table tbody");
  for (let index = 0; index < 5; index += 1) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.textContent = `Паймон: Новая реплика ${index + 1}.`;
    row.appendChild(cell);
    body.appendChild(row);
  }
  document.querySelector(".ed-module-btn .et-button[level='1']")?.click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) > 0;
  },
  { timeout: 8000 }
);
await page.waitForTimeout(1200);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    total: root.querySelector(".hwgc-rw-total")?.innerText || "",
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      points: row.querySelector(".hwgc-rw-points")?.innerText || ""
    }))
  };
});
console.log("RESULT", JSON.stringify(result));
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

assert.equal(
  number(result.total),
  120,
  `диалоги должны браться из чек-листа (120), а не по строкам: ${result.total}`
);
assert.ok(
  result.rows.some(
    (row) => /Диалоги \(чек-лист\)|checklist/i.test(row.name) && number(row.points) === 120
  ),
  `нет строки диалогов из чек-листа: ${JSON.stringify(result.rows)}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor dialogue checklist OK");
