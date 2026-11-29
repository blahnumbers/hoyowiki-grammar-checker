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
  <div class="ed-bottom"><div class="ed-bottom-btn">
    <div class="et-button">Подать на проверку</div>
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
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Небольшой текст статьи для проверки.</p>" })
        }
      ]
    }
  ]
};

// The site's self-assessment dialog is created only after "Подать на проверку".
const dialogHtml = (total) => `
  <div class="self-assessment-dialog" id="self-dialog">
    <h3>Самооценка редактора</h3>
    <div>Мой результат</div>
    <div><span>Итоговый результат</span><span id="self-total">${total}</span></div>
  </div>`;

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

const bannerState = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const node = root.querySelector("[data-rw='banner']");
    return { hidden: node?.hidden, text: node?.innerText || "" };
  });

const initial = await bannerState();
console.log("NO DIALOG", JSON.stringify(initial));
assert.ok(
  !/выше ожидаемой/i.test(initial.text),
  `предупреждение не должно появляться без диалога: ${initial.text}`
);

// Open the dialog with an inflated reward: the warning must appear by itself.
await page.evaluate((html) => {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  document.body.appendChild(holder.firstElementChild);
}, dialogHtml(999999));
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return /выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);
const over = await bannerState();
console.log("OVER", JSON.stringify(over));
assert.equal(over.hidden, false, "предупреждение о завышенной награде не показано");
assert.equal(
  Number(String(over.text).replace(/\D/g, "").slice(0, 6)),
  999999,
  `в предупреждении нет выбранной суммы: ${over.text}`
);

// Moving the slider to zero (nothing expected) must remove it immediately.
await page.evaluate(() => {
  document.querySelector("#self-total").textContent = "0";
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return !/выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);

// Raising it again brings the warning back.
await page.evaluate(() => {
  document.querySelector("#self-total").textContent = "500";
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return /выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);
const again = await bannerState();
console.log("AGAIN", JSON.stringify(again));
assert.match(again.text, /500/, `нет суммы 500 в предупреждении: ${again.text}`);

// Closing the dialog removes the warning as well.
await page.evaluate(() => {
  document.querySelector("#self-dialog")?.remove();
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return !/выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("over-score warning OK");
