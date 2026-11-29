import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-"));

const auditId = "testaudit123456";
const entryId = "13739";

const baseInfo = JSON.stringify({
  list: [{ key: "Имя:", value: ["<p>Test entry</p>"] }]
});
const oldGallery = JSON.stringify({
  list: [
    { key: "A", img: "https://example.com/a.png", imgDesc: "" },
    { key: "B", img: "https://example.com/b.png", imgDesc: "" }
  ]
});
const newGallery = JSON.stringify({
  list: [
    { key: "A", img: "https://example.com/a.png", imgDesc: "" },
    { key: "B", img: "https://example.com/b.png", imgDesc: "" },
    { key: "C", img: "https://example.com/c.png", imgDesc: "" }
  ]
});
const oldCustom = JSON.stringify({
  data: `<h3>Связи</h3><p><custom-entry name="Rel A" epid="1" amount="0"></custom-entry></p><h3>Связанные задания</h3><p><custom-entry name="Quest A" epid="2" amount="0"></custom-entry></p>`
});
const newCustom = JSON.stringify({
  data: `<h3>Связи</h3><p><custom-entry name="Rel A" epid="1" amount="0"></custom-entry><custom-entry name="Rel B" epid="3" amount="0"></custom-entry></p><h3>Связанные задания</h3><p><custom-entry name="Quest A" epid="2" amount="0"></custom-entry><custom-entry name="Quest B" epid="4" amount="0"></custom-entry></p><h3>Связанные предметы</h3><p><custom-entry name="Item A" epid="5" amount="0"></custom-entry></p>`
});

function makePage(name, version, gallery, custom) {
  return {
    id: entryId,
    name,
    desc: "<p>Описание статьи.</p>",
    version,
    menu_name: "NPC Archive",
    modules: [
      {
        id: "10071",
        name: "Характеристики",
        components: [{ component_id: "baseInfo", data: baseInfo }]
      },
      {
        id: "10072",
        name: "Галерея",
        components: [{ component_id: "gallery_character", data: gallery }]
      },
      {
        id: "10073",
        name: "Временная шкала",
        components: [{ component_id: "timeline", data: "" }]
      },
      {
        id: "10074",
        name: "Подробности",
        components: [{ component_id: "customize", data: custom }]
      }
    ]
  };
}

const oldPage = makePage("Test entry", "100", oldGallery, oldCustom);
const newPage = makePage("Test entry", "200", newGallery, newCustom);

const defaults = (first, add) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(first), max_score: String(first) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(add) }
];
const scores = {
  scores: [
    { module_id: "0", module_name: "Abstract", default_scores: defaults(10, 10) },
    { module_id: "10071", module_name: "Attributes", default_scores: defaults(10, 10) },
    { module_id: "10072", module_name: "Gallery", default_scores: defaults(20, 20) },
    { module_id: "10073", module_name: "Timeline", default_scores: defaults(0, 100) },
    { module_id: "10074", module_name: "Properties", default_scores: defaults(50, 500) }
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

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Тестовая страница аудита для проверки сравнения версий.</p><iframe id="auditContentIframe" src="/pc/genshin/entry/${entryId}?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Test entry</h1><p>Просмотр статьи внутри аудита.</p></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
  const url = new URL(route.request().url());
  const pathname = url.pathname;
  let payload;
  if (pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: newPage, audit_scores: {} } };
  } else if (pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: oldPage } };
  } else if (pathname.endsWith("/score/default_module_score")) {
    payload = { retcode: 0, message: "OK", data: scores };
  } else {
    payload = { retcode: -1, message: "unexpected" };
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
  });
});

const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message, error.stack));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(900);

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
await page.waitForTimeout(500);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    total: root.querySelector(".hwgc-rw-total")?.innerText || "",
    sub: root.querySelector("[data-rw='sub']")?.innerText || "",
    banner: root.querySelector(".hwgc-rw-banner")?.innerText || "",
    modules: [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      type: card.querySelector("[data-rw-audit-type]")?.value || "",
      score: card.querySelector(".hwgc-rw-audit-controls .hwgc-rw-points")?.innerText || "",
      delta: card.querySelector(".hwgc-rw-counts")?.innerText || "",
      samples: card.querySelector(".hwgc-rw-audit-samples")?.innerText || "",
      sections: [...card.querySelectorAll(".hwgc-rw-audit-section")].map(
        (section) => section.innerText
      )
    }))
  };
});

console.log(JSON.stringify(result, null, 2));

const gallery = result.modules.find((row) => row.title.includes("Галерея"));
const details = result.modules.find((row) => row.title.includes("Подробности"));
assert.ok(gallery, "не найден модуль Галерея");
assert.ok(details, "не найден модуль Подробности");
assert.equal(gallery.type, "AddNewContent", "Галерея должна быть AddNewContent");
assert.equal(Number(gallery.score), 10, "одно новое изображение = 10");
assert.ok(Number(details.score) >= 10, "добавленные записи должны давать баллы");
assert.ok(
  result.total.includes("80"),
  `итог должен быть 80 (10 за изображение + 30 + 20 + 20 за разделы), получено ${result.total}`
);
assert.ok(
  details.sections.some((section) => section.includes("Связи")),
  "в разбивке должны быть Связи"
);
assert.ok(
  details.sections.some((section) => section.includes("Связанные задания")),
  "в разбивке должны быть Связанные задания"
);
assert.ok(
  details.sections.some((section) => section.includes("Связанные предметы")),
  "в разбивке должны быть Связанные предметы"
);
assert.ok(result.banner.includes("Опубликованная версия") === false, "старая версия не должна считаться пустой");

await page.screenshot({ path: path.resolve(__dirname, "reward-audit.png") });
await context.close();
console.log("audit reward OK");
