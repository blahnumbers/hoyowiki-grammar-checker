import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-over-warning-"));
const entryId = "900705";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Книги / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="18_body">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Текст</div>
          <div class="ed-module-btn-edit">✎</div>
        </div>
        <div class="ed-module-content">
          <div class="ProseMirror">Небольшой текст статьи для проверки.</div>
        </div>
      </div>
    </div>
  </div></div>
  <div class="self-assessment-dialog">
    <h3>Самооценка редактора</h3>
    <div>Мой результат</div>
    <div>Итоговый результат 999999</div>
  </div>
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
          data: JSON.stringify({ data: "<p>Небольшой текст статьи для проверки.</p>" })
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
await page.waitForTimeout(1800);

const banner = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const node = root.querySelector("[data-rw='banner']");
  return { hidden: node?.hidden, text: node?.innerText || "" };
});
console.log("BANNER", JSON.stringify(banner));
assert.equal(banner.hidden, false, "предупреждение о завышенной награде не показано");
assert.ok(
  /выше ожидаемой/i.test(banner.text),
  `в предупреждении нет текста о завышении: ${banner.text}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("over-score warning OK");
