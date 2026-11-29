import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-existing-achievements-"));
const entryId = "900905";

const achievementRow = (n) =>
  `<tr><td>Достижение ${n}</td><td>Описание ${n}</td></tr>`;
const rows = (from, to) => {
  const parts = [];
  for (let i = from; i <= to; i += 1) parts.push(achievementRow(i));
  return parts.join("");
};

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Книги / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="10180_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Blank</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="blank-content">
          <h3>Достижения</h3>
          <table><tbody>
            <tr><th>Достижение</th><th>Описание</th></tr>
            ${rows(1, 1)}
          </tbody></table>
        </div></div>
      </div>
    </div>
  </div></div>
  <div class="ed-bottom"><div class="ed-bottom-btn">
    <div class="et-button">Сохранить черновик</div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  menu_name: "Books",
  desc: "",
  version: "1",
  modules: [
    {
      id: "10180",
      name: "Blank",
      components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }]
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
await page.waitForTimeout(300);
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
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: row.querySelector(".hwgc-rw-points")?.innerText || ""
      }))
    };
  });
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

const initial = await read();
assert.equal(number(initial.total), 0, `до правки награда 0: ${initial.total}`);

const appendRows = (from, to) =>
  page.evaluate(
    ({ from, to, entryId }) => {
      const content = document.querySelector("#blank-content");
      const table = content.querySelector("table tbody");
      for (let i = from; i <= to; i += 1) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>Достижение ${i}</td><td>Описание ${i}</td>`;
        table.appendChild(tr);
      }
    },
    { from, to, entryId }
  );

// Add five achievements to an existing section of one: the first-fill reward
// for this section is 10, so the change cannot cost more than 10 (not 50).
await page.evaluate(() => {
  document.querySelector("[id='10180_customize'] .ed-module-btn-edit")?.click();
});
await appendRows(2, 6);
await page.evaluate(() => {
  document.querySelector("[id='10180_customize'] .et-button[level='1']")?.click();
});
await page.waitForTimeout(2000);
const afterOne = await read();
console.log("AFTER ONE", JSON.stringify(afterOne));
assert.equal(
  number(afterOne.total),
  10,
  `изменение не должно превышать первое заполнение секции (10): ${afterOne.total}`
);

// Re-confirm without changes: stays 10.
await page.evaluate(() => {
  document.querySelector("[id='10180_customize'] .ed-module-btn-edit")?.click();
  document.querySelector("[id='10180_customize'] .et-button[level='1']")?.click();
});
await page.waitForTimeout(2000);
const afterReconfirm = await read();
console.log("AFTER RE-CONFIRM", JSON.stringify(afterReconfirm));
assert.equal(
  number(afterReconfirm.total),
  10,
  `повторное подтверждение сбросило награду: ${afterReconfirm.total}`
);

// Add two more: still capped at the first-fill reward of 10.
await page.evaluate(() => {
  document.querySelector("[id='10180_customize'] .ed-module-btn-edit")?.click();
});
await appendRows(7, 8);
await page.evaluate(() => {
  document.querySelector("[id='10180_customize'] .et-button[level='1']")?.click();
});
await page.waitForTimeout(2000);
const afterThree = await read();
console.log("AFTER MORE", JSON.stringify(afterThree));
assert.equal(
  number(afterThree.total),
  10,
  `награда не должна превышать первое заполнение: ${afterThree.total}`
);
assert.ok(
  afterThree.rows.some(
    (row) => /Achievements/i.test(row.name) && number(row.points) === 10
  ),
  `нет строки Achievements за 10: ${JSON.stringify(afterThree.rows)}`
);

assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
await context.close();
console.log("existing achievements OK");
