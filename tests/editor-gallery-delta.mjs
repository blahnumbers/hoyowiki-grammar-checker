import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-gallery-"));
const entryId = "900401";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Персонажи / Тестовая персона</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="23_gallery_character">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Галерея</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="et-button" level="1">Подтвердить</div>
          </div>
        </div>
        <div class="ed-module-content" id="gallery-content">
          <img src="https://example.com/1.png" class="gallery-item">
          <img src="https://example.com/2.png" class="gallery-item">
        </div>
      </div>
    </div>
  </div></div>
</body></html>`;

const publishedGallery = JSON.stringify({
  list: [
    { key: "1", img: "https://example.com/1.png", imgDesc: "" },
    { key: "2", img: "https://example.com/2.png", imgDesc: "" },
    { key: "3", img: "https://example.com/3.png", imgDesc: "" }
  ]
});
const apiPage = {
  id: entryId,
  name: "Тестовая персона",
  desc: "<p>Короткое описание персонажа.</p>",
  version: "1",
  menu_name: "Персонажи",
  modules: [
    {
      id: "23",
      name: "Галерея",
      components: [{ component_id: "gallery_character", data: publishedGallery }]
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

// Lazy rendering: the third published image appears without the writer
// adding anything.
await page.evaluate(() => {
  document.querySelector(".ed-module-btn-edit")?.click();
  const image = document.createElement("img");
  image.src = "https://example.com/3.png";
  image.className = "gallery-item";
  document.querySelector("#gallery-content").appendChild(image);
  document.querySelector(".ed-module-btn .et-button[level='1']")?.click();
});
await page.waitForTimeout(1800);

const afterLazy = await read();
console.log("AFTER LAZY", JSON.stringify(afterLazy));
assert.equal(
  number(afterLazy.total),
  0,
  `ленивая загрузка галереи не должна давать баллы: ${afterLazy.total}`
);
assert.ok(
  !afterLazy.rows.some((row) => /Gallery/i.test(row.name)),
  "галерея не должна появляться в награде без добавления"
);

// A genuinely added fourth image must count.
await page.evaluate(() => {
  const image = document.createElement("img");
  image.src = "https://example.com/4.png";
  image.className = "gallery-item";
  document.querySelector("#gallery-content").appendChild(image);
  document.querySelector(".ed-module-btn .et-button[level='1']")?.click();
});
await page.waitForTimeout(1800);

const afterAdd = await read();
console.log("AFTER ADD", JSON.stringify(afterAdd));
assert.equal(number(afterAdd.total), 10, `добавленное изображение должно дать 10: ${afterAdd.total}`);
assert.ok(
  afterAdd.rows.some((row) => /Gallery/i.test(row.name) && row.qty === "1"),
  "в награде нет строки Gallery за 1 добавленное изображение"
);

// A repeated Edit → Confirm on the same module must not reset its reward.
await page.evaluate(() => {
  document.querySelector(".ed-module-btn-edit")?.click();
  document.querySelector(".ed-module-btn .et-button[level='1']")?.click();
});
await page.waitForTimeout(1800);
const reConfirm = await read();
console.log("AFTER RE-CONFIRM", JSON.stringify(reConfirm));
assert.equal(
  number(reConfirm.total),
  10,
  `повторное подтверждение без изменений сбросило награду: ${reConfirm.total}`
);

// A genuinely new image in a second edit session is added on top: 10 → 20.
await page.evaluate(() => {
  document.querySelector(".ed-module-btn-edit")?.click();
  const image = document.createElement("img");
  image.src = "https://example.com/5.png";
  image.className = "gallery-item";
  document.querySelector("#gallery-content").appendChild(image);
  document.querySelector(".ed-module-btn .et-button[level='1']")?.click();
});
await page.waitForTimeout(1800);
const afterSecond = await read();
console.log("AFTER SECOND ADD", JSON.stringify(afterSecond));
assert.equal(
  number(afterSecond.total),
  20,
  `вторая правка того же модуля должна суммироваться: ${afterSecond.total}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor gallery delta OK");
