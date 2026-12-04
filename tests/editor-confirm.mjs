import assert from "node:assert/strict";
import os from "node:os";
import { launchExtension } from "./helpers/extension.mjs";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Книги / Test article</div>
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
        <div class="ed-module-content" id="body-content">
          <div class="ProseMirror" contenteditable="true"></div>
        </div>
      </div>
    </div>
  </div></div>
  <div class="ed-bottom"><div class="ed-bottom-btn">
    <div class="et-button">Просмотреть</div>
    <div class="et-button">Сохранить черновик</div>
    <div class="et-button">Подать на проверку</div>
  </div></div>
</body></html>`;

const { context, worker } = await launchExtension({
  name: "editor-confirm",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});

await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      retcode: 0,
      message: "OK",
      data: {
        page: {
          id: "999999",
          name: "Test article",
          desc: "",
          version: "1",
          menu_name: "Books",
          modules: []
        }
      }
    })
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
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/editor/999999", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1200);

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
assert.equal(number(before.total), 0, `до добавления контента награда должна быть 0: ${before.total}`);

await page.evaluate(() => {
  document.querySelector("[id='18_body'] .ed-module-btn-edit")?.click();
  const editor = document.querySelector("#body-content .ProseMirror");
  editor.textContent =
    "Новый текст статьи, добавленный писателем в режиме редактирования. " +
    "Он должен увеличить награду после подтверждения модуля.";
  const confirm = document.querySelector(".ed-module-btn .et-button[level='1']");
  confirm.click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) >= 60;
  },
  { timeout: 8000 }
);

const after = await read();
console.log("BEFORE", JSON.stringify(before));
console.log("AFTER", JSON.stringify(after));
assert.ok(number(after.total) >= 60, `награда не пересчиталась: ${after.total}`);
assert.ok(
  after.rows.some((row) => /Text|Текст/i.test(row.name) && number(row.points) === 60),
  "в награде нет строки Text за 60"
);

await context.close();
console.log("editor confirm OK");
