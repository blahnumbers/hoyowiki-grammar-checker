import assert from "node:assert/strict";
import os from "node:os";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "900302";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Книги / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Текст</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3">
              <div level="1" class="et-button">Подтвердить</div>
            </div>
          </div>
        </div>
        <div class="ed-module-content">
          <div class="ProseMirror">Основной текст статьи.</div>
        </div>
      </div>
    </div>
  </div></div>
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
        { component_id: "customize", data: JSON.stringify({ data: "<p>Основной текст статьи.</p>" }) }
      ]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-switch",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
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

// The Text module already has content: changing it pays the base edit
// reward, 10, never its 60 again (owner, 2026-12-06).
const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min"),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: row.getAttribute("data-rw-min")
      }))
    };
  });
const number = (value) => Number(value) || 0;

const before = await read();
assert.equal(number(before.total), 0, `до изменений награда должна быть 0: ${before.total}`);

await page.evaluate(() => {
  document.querySelector("[id='18_body'] .ed-module-btn-edit")?.click();
  const editor = document.querySelector("[id='18_body'] .ProseMirror");
  editor.textContent =
    "Новый текст статьи, добавленный писателем. Он должен сохраниться при переключении страниц.";
  const confirm = document.querySelector("[id='18_body'] .ed-module-btn .et-button[level='1']");
  confirm.click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) >= 10;
  },
  { timeout: 8000 }
);

const afterEdit = await read();
console.log("AFTER EDIT", JSON.stringify(afterEdit));
assert.equal(number(afterEdit.total), 10, `после добавления текста должно быть 10: ${afterEdit.total}`);

// Switch to another editor page (same article) without a reload.
await page.evaluate(() => {
  history.pushState({}, "", `${location.pathname}?page=2`);
});
await page.waitForTimeout(1800);

const afterSwitch = await read();
console.log("AFTER SWITCH", JSON.stringify(afterSwitch));
assert.equal(
  number(afterSwitch.total),
  10,
  `при переключении страницы награда не должна сбрасываться: ${afterSwitch.total}`
);
assert.ok(
  afterSwitch.rows.some((row) => /Text/i.test(row.name) && number(row.points) === 10),
  "после переключения пропала строка Text за 10"
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor page switch OK");
