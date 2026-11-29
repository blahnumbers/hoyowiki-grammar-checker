import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-checklist-"));

const emptyCustom = JSON.stringify({ data: "" });
const table = (title, extra = "") =>
  `<h3>${title}</h3><div class="tableWrapper"><table><tbody><tr><td>${title}</td></tr>${extra}</tbody></table></div>`;

function pageBase(id, name, menu, version, modules) {
  return { id, name, menu_name: menu, version, desc: "", modules };
}

const dialogueModule = (id, name, data) => ({
  id,
  name,
  components: [{ component_id: "customize", data }]
});

// White Horse's Leisurely Journey (9376): the dialogue module is new, the
// other modules are unchanged and must not be shown.
const horseOld = pageBase("9376", "Записки о странствиях Белой Лошади", "Задания событий", "1", [
  dialogueModule("134", "Характеристики", JSON.stringify({ list: [] })),
  dialogueModule("135", "Галерея", JSON.stringify({ list: [] })),
  dialogueModule("138", "Подробности", emptyCustom),
  dialogueModule("139", "", emptyCustom),
  dialogueModule("140", "", emptyCustom),
  dialogueModule("10045", "Временная шкала", emptyCustom)
]);
const horseNew = pageBase("9376", "Записки о странствиях Белой Лошади", "Задания событий", "2", [
  dialogueModule("134", "Характеристики", JSON.stringify({ list: [] })),
  dialogueModule("135", "Галерея", JSON.stringify({ list: [] })),
  dialogueModule("138", "Подробности", emptyCustom),
  dialogueModule(
    "139",
    "Диалоги",
    JSON.stringify({ data: table("Гавань Ли Юэ") + table("Паймон") + table("Адепт Белая Лошадь") })
  ),
  dialogueModule("140", "", emptyCustom),
  dialogueModule("10045", "Временная шкала", emptyCustom)
]);

// Everwinter Without Mercy (11530): "Additional Information" has four
// sections, each with one table; the rule is 20 per section = 80.
const coldOld = pageBase("11530", "Безжалостный мороз", "Задания Архонтов", "1", [
  dialogueModule("110", "Подробности", emptyCustom),
  dialogueModule("111", "Дополнительная информация", emptyCustom),
  dialogueModule("112", "", emptyCustom),
  dialogueModule("10045", "Временная шкала", emptyCustom)
]);
const coldNew = pageBase("11530", "Безжалостный мороз", "Задания Архонтов", "2", [
  dialogueModule("110", "Подробности", emptyCustom),
  dialogueModule(
    "111",
    "Дополнительная информация",
    JSON.stringify({
      data:
        table("Функция «Быстрый старт»") +
        table("Приглашение персонажа: Алёша") +
        table("Условия открытия ежедневных поручений") +
        table("Условия открытия мест встречи")
    })
  ),
  // Unchanged module: must be hidden.
  dialogueModule("112", "", emptyCustom),
  dialogueModule("10045", "Временная шкала", emptyCustom)
]);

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
    { module_id: "110", module_name: "Properties", default_scores: defaults(50, 500) },
    { module_id: "111", module_name: "Additional Information", default_scores: defaults(50, 50) },
    { module_id: "112", module_name: "Module", default_scores: defaults(50, 50) },
    { module_id: "10045", module_name: "Timeline", default_scores: defaults(50, 100) },
    { module_id: "134", module_name: "Attributes", default_scores: defaults(10, 10) },
    { module_id: "135", module_name: "Gallery", default_scores: defaults(10, 10) },
    { module_id: "138", module_name: "Properties", default_scores: defaults(50, 500) },
    { module_id: "139", module_name: "Dialogue", default_scores: defaults(500, 500) },
    { module_id: "140", module_name: "Module", default_scores: defaults(500, 500) }
  ]
};

const audits = {
  horse: { auditId: "horsea", entryId: "9376", oldPage: horseOld, newPage: horseNew, self: "2180" },
  cold: { auditId: "coldb", entryId: "11530", oldPage: coldOld, newPage: coldNew, self: "0" }
};
let auditRequests = 0;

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

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) => {
  const url = new URL(route.request().url());
  const auditId = (url.pathname.split("/audit/")[1] || "").split("/")[0];
  const audit =
    Object.values(audits).find((item) => item.auditId === auditId) ||
    Object.values(audits)[0];
  return route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Audit</h1><iframe id="auditContentIframe" src="/pc/genshin/entry/${audit.entryId}?audit_lang=ru-ru"></iframe></main><div class="test-footer" style="position:fixed;left:0;right:0;bottom:0;height:60px;background:#111;color:#fff;z-index:1">Bottom actions</div></body></html>`
  });
});
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Entry</h1><p>Article preview text.</p></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
  const url = new URL(route.request().url());
  const pathname = url.pathname;
  const auditId = url.searchParams.get("audit_content_id") || "";
  const entryId = url.searchParams.get("entry_page_id") || "";
  const audit =
    Object.values(audits).find((item) => item.auditId === auditId) ||
    Object.values(audits).find((item) => item.entryId === entryId) ||
    Object.values(audits)[0];
  let payload;
  if (pathname.endsWith("/get_audit_content")) {
    auditRequests += 1;
    payload = {
      retcode: 0,
      message: "OK",
      data: {
        page: audit.newPage,
        audit_scores: { self_score: { total_score: audit.self, module_scores: [] } },
        author_uid: "1"
      }
    };
  } else if (pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: audit.oldPage } };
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
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));

async function readAudit(audit) {
  await page.goto(
    `https://wiki.hoyolab.com/pc/genshin/audit/${audit.auditId}?audit_lang=ru-ru`,
    { waitUntil: "domcontentloaded", timeout: 60000 }
  );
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
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const total = root.querySelector(".hwgc-rw-total")?.innerText || "";
    const panel = root.querySelector(".hwgc-panel");
    const footer = document.querySelector(".test-footer");
    return {
      total,
      panelBottom: panel ? panel.getBoundingClientRect().bottom : 0,
      panelTop: panel ? panel.getBoundingClientRect().top : 0,
      panelMaxHeight: panel ? parseFloat(getComputedStyle(panel).maxHeight) || 0 : 0,
      footerTop: footer ? footer.getBoundingClientRect().top : 0,
      modules: [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => ({
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        score: card.querySelector(".hwgc-rw-audit-controls .hwgc-rw-points")?.innerText || "",
        delta: card.querySelector(".hwgc-rw-counts")?.innerText || ""
      }))
    };
  });
}

const number = (text) => Number(String(text).replace(/\D/g, "")) || 0;

const horse = await readAudit(audits.horse);
console.log("HORSE", JSON.stringify(horse, null, 1));
const dialogue = horse.modules.find((row) => row.title.includes("Диалоги"));
assert.ok(dialogue, "не найден модуль Диалоги");
assert.equal(number(dialogue.score), 2180, "награда за диалоги должна браться из чек-листа");
assert.equal(number(horse.total), 2180, `итог должен быть 2180: ${horse.total}`);
assert.ok(
  horse.panelBottom <= horse.footerTop - 8,
  `панель перекрывает нижнюю панель: ${horse.panelBottom} > ${horse.footerTop}`
);
assert.ok(
  horse.panelTop + horse.panelMaxHeight <= horse.footerTop - 8,
  `высота панели не учитывает нижнюю панель: ${horse.panelTop}+${horse.panelMaxHeight} > ${horse.footerTop}`
);
assert.ok(
  !horse.modules.some((row) => /Модуль 140|Временная шкала/.test(row.title)),
  "модули без изменений должны быть скрыты"
);

// The "Сравнение версий" button must reload the audit comparison.
const beforeRefresh = auditRequests;
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  root.querySelector("[data-rw-action='audit-refresh']")?.click();
});
const refreshStarted = Date.now();
while (auditRequests === beforeRefresh && Date.now() - refreshStarted < 10000) {
  await new Promise((resolve) => setTimeout(resolve, 100));
}
assert.ok(auditRequests > beforeRefresh, "кнопка «Сравнение версий» не обновила данные аудита");
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
  { timeout: 30000 }
);

const cold = await readAudit(audits.cold);
console.log("COLD", JSON.stringify(cold, null, 1));
const additional = cold.modules.find((row) => row.title.includes("Дополнительная информация"));
assert.ok(additional, "не найден модуль Дополнительная информация");
assert.equal(number(additional.score), 80, "4 раздела × 20 = 80");
assert.equal(number(cold.total), 80, `итог должен быть 80: ${cold.total}`);
assert.ok(
  cold.panelBottom <= cold.footerTop - 8,
  `панель перекрывает нижнюю панель: ${cold.panelBottom} > ${cold.footerTop}`
);
assert.ok(
  cold.panelTop + cold.panelMaxHeight <= cold.footerTop - 8,
  `высота панели не учитывает нижнюю панель: ${cold.panelTop}+${cold.panelMaxHeight} > ${cold.footerTop}`
);
assert.ok(
  !cold.modules.some((row) => /Модуль 112|Временная шкала/.test(row.title)),
  "модули без изменений должны быть скрыты"
);

await context.close();
console.log("audit checklist/sections OK");
