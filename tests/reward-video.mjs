import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-reward-video-"));
const entryId = "11162";

const video = (id) => ({
  duration: 100,
  img: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
  title: `Video ${id}`,
  url: `https://www.youtube.com/watch?v=${id}`
});

const videoGroups = [
  { name: "Камео", videos: [video("c1"), video("c2")] },
  {
    name: "Анимации",
    videos: [video("a1"), video("a2"), video("a3"), video("a4"), video("a5"), video("a6")]
  }
];
const totalVideos = 8;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Тест - HoYoWiki</title></head>
<body><main>
  <div class="genshin-entry-child-page-module" id="10055_video_collection">
    <div class="entry-common-module-title">Видео</div>
    <div class="entry-common-module genshin">
      <div class="d-video-list">
        <iframe src="https://www.youtube.com/embed/c1" title="Video c1"></iframe>
      </div>
    </div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Одетта",
  menu_name: "Character Archive",
  desc: "",
  version: "1",
  filter_values: {},
  modules: [
    {
      id: "10055",
      name: "Видео",
      components: [
        {
          component_id: "video_collection",
          data: JSON.stringify({ list: videoGroups })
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
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/11162**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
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

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(2200);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  if (!root) return null;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
    cls: node.className,
    value: number(node.innerText)
  }));
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find(
    (module) => (module.querySelector(".hwgc-rw-mod-title")?.innerText || "").trim() === "Видео"
  );
  return {
    original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
    localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
    card: card
      ? {
          counts: card.querySelector(".hwgc-rw-counts")?.innerText || "",
          points: number(card.querySelector(".hwgc-rw-points")?.innerText),
          loc: number(card.querySelector(".hwgc-rw-loc")?.innerText),
          rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
            name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
            qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
            points: number(row.querySelector(".hwgc-rw-points")?.innerText)
          }))
        }
      : null
  };
});

console.log("REWARD VIDEO", JSON.stringify(result));
assert.ok(result?.card, "нет карточки Видео");
assert.equal(
  result.card.points,
  totalVideos * 10,
  `${totalVideos} видео должны стоить ${totalVideos * 10}: ${result.card.points}`
);
assert.equal(
  result.card.loc,
  totalVideos * 10,
  `локализация ${totalVideos} видео: ${result.card.loc}`
);
assert.ok(
  result.card.rows.some((row) => /Video/i.test(row.name) && row.qty === String(totalVideos)),
  `нет строки Video Collection с количеством ${totalVideos}: ${JSON.stringify(result.card.rows)}`
);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("reward video OK");
