import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-video-"));
const entryId = "11162";
const auditId = "auditvideo1";

const video = (id) => ({
  duration: 100,
  img: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
  title: `Video ${id}`,
  url: `https://www.youtube.com/watch?v=${id}`
});

const videosPage = (version, cameo, animation) => ({
  id: entryId,
  name: "Одетта",
  desc: "",
  version,
  menu_name: "Character Archive",
  filter_values: {},
  modules: [
    {
      id: "10055",
      name: "Видео",
      components: [
        {
          component_id: "video_collection",
          data: JSON.stringify({
            list: [
              { name: "Камео", videos: Array.from({ length: cameo }, (_, i) => video(`c${i + 1}`)) },
              {
                name: "Анимации",
                videos: Array.from({ length: animation }, (_, i) => video(`a${i + 1}`))
              }
            ]
          })
        }
      ]
    }
  ]
});

const oldPage = videosPage("1", 1, 1);
const newPage = videosPage("2", 2, 6);

const scores = {
  scores: [
    {
      module_id: "10055",
      module_name: "Video Collection",
      default_scores: [
        { type: "FirstTimeEditing", score: "0", min_score: "0", max_score: "0" },
        { type: "AddNewContent", score: "0", min_score: "10", max_score: "500" }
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

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="ru"><body><main><h1>Аудит</h1></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload = { retcode: 0, message: "OK", data: {} };
  if (url.pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: newPage, audit_scores: {} } };
  } else if (url.pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: oldPage } };
  } else if (url.pathname.endsWith("/score/default_module_score")) {
    payload = { retcode: 0, message: "OK", data: scores };
  }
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1400);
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
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
  { timeout: 30000 }
);
await page.waitForTimeout(800);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
    cls: node.className,
    value: number(node.innerText)
  }));
  const card = root.querySelector(".hwgc-rw-mod.audit");
  return {
    original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
    localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
    card: card
      ? {
          title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
          counts: card.querySelector(".hwgc-rw-counts")?.innerText || "",
          points: number(card.querySelector(".hwgc-rw-points")?.innerText),
          loc: number(card.querySelector(".hwgc-rw-loc")?.innerText)
        }
      : null
  };
});

console.log("AUDIT VIDEO", JSON.stringify(result));
assert.equal(result.card?.title, "Видео", "нет карточки Видео");
assert.equal(result.card?.points, 60, `6 новых видео должны стоить 60: ${result.card?.points}`);
assert.equal(result.card?.loc, 60, `локализация 6 новых видео: ${result.card?.loc}`);
assert.match(
  result.card?.counts || "",
  /видео 2→8/,
  `неверный счётчик видео: ${result.card?.counts}`
);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("audit video OK");
