import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-multi-media-"));
const entryId = "900950";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">NPC Archive / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="23_gallery_character">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Галерея</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
        <div class="ed-module-content" id="gallery-content">
          <div class="ed-module-gallery">
            <div class="ed-module-gallery-left">
              <div class="ed-module-tab-list" id="gallery-tabs">
                <div class="ed-module-tab-item"><div class="ed-module-tab active"><span>Enter content</span></div></div>
              </div>
            </div>
            <div class="ed-module-gallery-content">
              <div class="ed-image-upload">
                <input class="ed-image-upload-hidden" type="file" accept="image/png,image/jpg,image/jpeg,image/gif">
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="ed-module" id="10080_video_collection">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Видео</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
        <div class="ed-module-content" id="video-content"></div>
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
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  modules: [
    {
      id: "23",
      name: "Галерея",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({ list: [] })
        }
      ]
    },
    {
      id: "10080",
      name: "Видео",
      components: [{ component_id: "video_collection", data: JSON.stringify({ list: [] }) }]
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
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
});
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
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1600);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.innerText)
    }));
    return {
      original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
      localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });

assert.equal((await read()).original, 0, "до правки награда должна быть 0");

// Three gallery slots added in one edit session.  They share no loaded image
// (lazy slots), so only the structural count can see them.
await page.evaluate(() => {
  document.querySelector("[id='23_gallery_character'] .ed-module-btn-edit")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const tabs = document.querySelector("#gallery-tabs");
  const first = tabs.querySelector(".ed-module-tab span");
  if (first) first.textContent = "Кадр 1";
  for (let i = 0; i < 2; i += 1) {
    const item = document.createElement("div");
    item.className = "ed-module-tab-item";
    item.innerHTML = `<div class="ed-module-tab"><span>Кадр ${i + 2}</span></div>`;
    tabs.appendChild(item);
  }
  document
    .querySelector("[id='23_gallery_character'] .et-button[level='1']")
    ?.click();
});
await page.waitForTimeout(2200);
const gallery = await read();
console.log("GALLERY", JSON.stringify(gallery));
assert.equal(gallery.original, 30, `три картинки должны дать 30: ${gallery.original}`);
assert.equal(gallery.localization, 30, `локализация трёх картинок: ${gallery.localization}`);
assert.ok(
  gallery.rows.some((row) => /Gallery/i.test(row.name) && row.qty === "3"),
  `нет строки Gallery с количеством 3: ${JSON.stringify(gallery.rows)}`
);

// Three videos added in one edit session.
await page.evaluate(() => {
  document.querySelector("[id='10080_video_collection'] .ed-module-btn-edit")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const content = document.querySelector("#video-content");
  for (let i = 0; i < 3; i += 1) {
    const item = document.createElement("div");
    item.className = "video-item";
    content.appendChild(item);
  }
  document
    .querySelector("[id='10080_video_collection'] .et-button[level='1']")
    ?.click();
});
await page.waitForTimeout(2200);
const videos = await read();
console.log("VIDEOS", JSON.stringify(videos));
assert.equal(videos.original, 60, `три видео должны добавить 30 (итого 60): ${videos.original}`);
assert.ok(
  videos.rows.some((row) => /Video/i.test(row.name) && row.qty === "3"),
  `нет строки Video Collection с количеством 3: ${JSON.stringify(videos.rows)}`
);

assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
await context.close();
console.log("editor multi media OK");
