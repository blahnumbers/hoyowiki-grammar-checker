import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-table-columns-"));
const entryId = "900904";

const tableCss = `<style>
  table { table-layout: fixed; width: 800px; border-collapse: collapse; }
  td { border: 1px solid #444; padding: 4px; height: 24px; }
</style>`;

// The first column is wider than the others: a column was dragged.
const shiftedTable = `${tableCss}
<table>
  <colgroup><col style="width: 249px"><col><col><col></colgroup>
  <tbody>
    <tr><td><p><strong><span>Монстр</span></strong></p></td><td><p><strong><span>Уровень</span></strong></p></td><td><p><strong><span>Количество</span></strong></p></td><td><p><strong><span>Регион</span></strong></p></td></tr>
    <tr><td>Хиличурл</td><td>38</td><td>2</td><td>Мондштадт</td></tr>
    <tr><td>Стрелок</td><td>54</td><td>1</td><td>Мондштадт</td></tr>
  </tbody>
</table>
<table>
  <tbody>
    <tr><td>Один</td><td>Два</td></tr>
    <tr><td>Три</td><td>Четыре</td></tr>
  </tbody>
</table>`;

const bodyView = `<!doctype html><html lang="ru"><head><title>Таблицы - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Книги / Таблицы</div>
<main>
  <div class="detail-header-common-describe">Тестовая статья.</div>
  <div class="genshin-entry-child-page-module" id="18_body">
    <div class="entry-common-module-title">Текст</div>
    <div class="et-custom-editor">${shiftedTable}</div>
  </div>
</main>
</body></html>`;

const bodyEditor = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Книги / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Текст</div>
          <div class="ed-module-btn-edit">✎</div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="body">${shiftedTable}</div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Таблицы",
  menu_name: "Книги",
  desc: "<p>Тестовая статья.</p>",
  version: "1",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Тестовая статья.</p>" })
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
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: bodyView })
);
await context.route(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: bodyEditor })
);
await context.route(
  "https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2**",
  (route) =>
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

async function openReward(url) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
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
  await page.waitForFunction(
    () => {
      const root = document.querySelector("#hwgc-root")?.shadowRoot;
      return (root?.querySelector("[data-rw='summary']")?.innerText || "").trim().length > 0;
    },
    { timeout: 20000 }
  );
  await page.waitForTimeout(600);
  return { page, errors };
}

const view = await openReward(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`);
const viewBanner = await view.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return root?.querySelector("[data-rw='banner']")?.innerText || "";
});
console.log("VIEW BANNER", JSON.stringify(viewBanner));
assert.match(viewBanner, /Ширина колонок изменена/, `нет предупреждения в просмотре: ${viewBanner}`);
const danger = await view.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const node = root?.querySelector(".hwgc-rw-warning-danger");
  return node
    ? {
        text: node.innerText,
        background: getComputedStyle(node).backgroundColor,
        border: getComputedStyle(node).borderTopColor
      }
    : null;
});
console.log("DANGER", JSON.stringify(danger));
assert.ok(danger, "предупреждение о колонках не выделено красным классом");
assert.match(
  danger.background,
  /232,\s*72,\s*72/,
  `у предупреждения нет красного фона: ${danger.background}`
);
assert.equal(
  (viewBanner.match(/Ширина колонок изменена/g) || []).length,
  1,
  `равные колонки тоже дали предупреждение: ${viewBanner}`
);
assert.deepEqual(view.errors, [], `ошибки страницы просмотра: ${view.errors.join("; ")}`);

const editor = await openReward(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`);
const editorBanner = await editor.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return root?.querySelector("[data-rw='banner']")?.innerText || "";
});
console.log("EDITOR BANNER", JSON.stringify(editorBanner));
assert.match(
  editorBanner,
  /Ширина колонок изменена/,
  `нет предупреждения в режиме писателя: ${editorBanner}`
);
assert.deepEqual(editor.errors, [], `ошибки страницы редактора: ${editor.errors.join("; ")}`);

// Dragging a column changes <col style> without new nodes.  The warning must
// appear (and disappear) without pressing Confirm.
const bannerHasWarning = (page) =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return /Ширина колонок изменена/.test(
      root?.querySelector("[data-rw='banner']")?.innerText || ""
    );
  });

await editor.page.evaluate(() => {
  document.querySelector("#body colgroup col").style.width = "";
});
await editor.page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return !/Ширина колонок изменена/.test(
      root?.querySelector("[data-rw='banner']")?.innerText || ""
    );
  },
  { timeout: 8000 }
);

await editor.page.evaluate(() => {
  document.querySelector("#body colgroup col").style.width = "249px";
});
await editor.page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return /Ширина колонок изменена/.test(
      root?.querySelector("[data-rw='banner']")?.innerText || ""
    );
  },
  { timeout: 8000 }
);
assert.ok(await bannerHasWarning(editor.page), "предупреждение не вернулось после сдвига колонки");

await context.close();
console.log("table columns OK");
