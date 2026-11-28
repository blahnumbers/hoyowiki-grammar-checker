import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-domain-audit-"));
const entryId = "900010";

const baseInfo = (type) =>
  JSON.stringify({
    list: [
      { key: "Тип:", value: [`<p>${type}</p>`], id: "baseInfo-type" },
      { key: "Регион:", value: ["<p>Мондштадт</p>"], id: "baseInfo-region" }
    ]
  });

const trials = (text) => JSON.stringify({ data: `<p>${text}</p>` });

function makePage(type, version, trialsText, extraModules = []) {
  return {
    id: entryId,
    name: "Сад благословения",
    desc: "",
    version,
    menu_name: "Подземелье",
    modules: [
      { id: "10177", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfo(type) }] },
      { id: "20001", name: "Испытания", components: [{ component_id: "customize", data: trials(trialsText) }] },
      ...extraModules
    ]
  };
}

const cases = {
  blessaudit1: {
    oldPage: makePage("Подземелье благословения", "1", ""),
    newPage: makePage("Подземелье благословения", "2", "Победите всех врагов на арене."),
    expected: 80
  },
  willaudit1: {
    oldPage: makePage("Подземелье воли", "1", ""),
    newPage: makePage("Подземелье воли", "2", "Победите всех врагов на арене."),
    expected: 150
  },
  masteryaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", ""),
    newPage: makePage("Подземелье мастерства", "2", "Победите всех врагов на арене."),
    expected: 150
  },
  punishmentaudit1: {
    oldPage: makePage("Подземелье наказания", "1", ""),
    newPage: makePage("Подземелье наказания", "2", "Победите всех врагов на арене."),
    expected: 80
  },
  trounceaudit1: {
    oldPage: makePage("Trounce Domain", "1", ""),
    newPage: makePage("Trounce Domain", "2", "Победите всех врагов на арене."),
    expected: 80
  },
  forgeryaudit1: {
    oldPage: makePage("Domain of Forgery", "1", ""),
    newPage: makePage("Domain of Forgery", "2", "Победите всех врагов на арене."),
    expected: 150
  },
  specialaudit1: {
    oldPage: makePage("Особое подземелье", "1", ""),
    newPage: makePage("Особое подземелье", "2", "Победите всех врагов на арене."),
    expected: 0
  },
  questaudit1: {
    oldPage: makePage("Сюжетное подземелье", "1", ""),
    newPage: makePage("Сюжетное подземелье", "2", "Победите всех врагов на арене."),
    expected: 0
  },
  questcharsaudit1: {
    oldPage: makePage("Сюжетное подземелье", "1", "", [
      { id: "20005", name: "Пробные персонажи", components: [{ component_id: "customize", data: trials("") }] }
    ]),
    newPage: makePage("Сюжетное подземелье", "2", "", [
      { id: "20005", name: "Пробные персонажи", components: [{ component_id: "customize", data: trials("Путешественник, Эмбер, Кэйа.") }] }
    ]),
    target: "Пробные персонажи",
    expected: 20
  }
};

const defaults = (first, add) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(first), max_score: String(first) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(add) }
];
const scores = {
  scores: [
    { module_id: "10177", module_name: "Attributes", default_scores: defaults(10, 10) },
    { module_id: "20001", module_name: "Trials", default_scores: defaults(0, 200) },
    { module_id: "20005", module_name: "Trial Characters", default_scores: defaults(0, 100) }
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
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Сравнение версий подземелья.</p><iframe id="auditContentIframe" src="/pc/genshin/entry/${entryId}?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Сад благословения</h1><p>Просмотр статьи внутри аудита.</p></main></body></html>`
  })
);
let currentAuditId = "";
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
  const url = new URL(route.request().url());
  const pathname = url.pathname;
  const auditId = url.searchParams.get("audit_content_id") || "";
  if (auditId) currentAuditId = auditId;
  const item = cases[auditId] || cases[currentAuditId];
  let payload;
  if (pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: item.newPage, audit_scores: {} } };
  } else if (pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: item.oldPage } };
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
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

async function readAudit(auditId) {
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForFunction(
    () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
    { timeout: 30000 }
  );
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      score: card.querySelector("[data-rw-audit-score]")?.value || ""
    }));
  });
}

for (const [auditId, item] of Object.entries(cases)) {
  const rows = await readAudit(auditId);
  console.log(auditId, JSON.stringify(rows));
  const target = item.target || "Испытания";
  const targetRow = rows.find((row) => row.title.includes(target));
  assert.ok(targetRow, `${auditId}: не найден модуль ${target}`);
  assert.equal(
    Number(targetRow.score),
    item.expected,
    `${auditId}: ожидалось ${item.expected}, получено ${targetRow.score}`
  );
}

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("domain audit OK");
