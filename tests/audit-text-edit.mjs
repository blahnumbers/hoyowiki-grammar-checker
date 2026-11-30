import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-text-edit-"));
const entryId = "900910";
const textAuditId = "audittext1";
const rowAuditId = "auditrow1";

const rowsHtml = (from, to) => {
  const parts = [];
  for (let i = from; i <= to; i += 1) {
    parts.push(`<tr><td>Связь ${i}</td><td>Описание связи ${i}</td></tr>`);
  }
  return parts.join("");
};

const sectionHtml = (from, to) => `
  <h3>Связи</h3>
  <table><tbody>${rowsHtml(from, to)}</tbody></table>`;

const page = (version, html) => ({
  id: entryId,
  name: "Рид Миллер",
  desc: "",
  version,
  menu_name: "NPC Archive",
  modules: [
    {
      id: "10180",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: html }) }]
    }
  ]
});

const textOld = page("1", sectionHtml(1, 2));
const textNew = page(
  "2",
  sectionHtml(1, 2).replace("Описание связи 1", "Описание связи 1 с добавленным предложением.")
);
const rowNew = page("2", sectionHtml(1, 3));

const defaults = (min, max) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(min), max_score: String(max) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(max) }
];
const scores = {
  scores: [{ module_id: "10180", module_name: "Properties", default_scores: defaults(10, 200) }]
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
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Сравнение версий.</p></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Статья</h1></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload;
  if (url.pathname.endsWith("/get_audit_content")) {
    const id = url.searchParams.get("audit_content_id");
    payload = {
      retcode: 0,
      message: "OK",
      data: { page: id === rowAuditId ? rowNew : textNew, audit_scores: {} }
    };
  } else if (url.pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: textOld } };
  } else if (url.pathname.endsWith("/score/default_module_score")) {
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
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

async function openAudit(auditId) {
  const tab = await context.newPage();
  const errors = [];
  tab.on("pageerror", (error) => errors.push(error.message));
  await tab.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await tab.waitForTimeout(1400);
  await tab.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await tab.waitForTimeout(300);
  await tab.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await tab.waitForTimeout(2600);
  return { tab, errors };
}

async function read(tab) {
  return tab.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const cards = [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      points: card.querySelector(".hwgc-rw-points")?.innerText || "",
      loc: card.querySelector(".hwgc-rw-loc")?.innerText || ""
    }));
    return { cards, total: root.querySelector("[data-rw='summary'] .hwgc-rw-total")?.innerText || "" };
  });
}

// Text inside an existing row: content edit, 10.
{
  const { tab, errors } = await openAudit(textAuditId);
  const result = await read(tab);
  console.log("TEXT AUDIT", JSON.stringify(result));
  assert.ok(result.cards.length, "в аудите нет модулей");
  const score = Number(String(result.cards[0].points).replace(/[^\d]/g, "")) || 0;
  const loc = Number(String(result.cards[0].loc).replace(/[^\d]/g, "")) || 0;
  assert.equal(score, 10, `текст в существующей строке в аудите должен быть 10: ${score}`);
  assert.ok(loc <= score, `локализация (${loc}) больше оригинала (${score}) в аудите`);
  assert.deepEqual(errors, [], `ошибки страницы аудита: ${errors.join("; ")}`);
  await tab.close();
}

// A new table row: full rate, localization not above the original.
{
  const { tab, errors } = await openAudit(rowAuditId);
  const result = await read(tab);
  console.log("ROW AUDIT", JSON.stringify(result));
  const score = Number(String(result.cards[0].points).replace(/[^\d]/g, "")) || 0;
  const loc = Number(String(result.cards[0].loc).replace(/[^\d]/g, "")) || 0;
  assert.ok(score >= 30, `новая строка в аудите должна стоить полностью: ${score}`);
  assert.ok(loc <= score, `локализация (${loc}) больше оригинала (${score}) в аудите`);
  assert.deepEqual(errors, [], `ошибки страницы аудита: ${errors.join("; ")}`);
  await tab.close();
}

await context.close();
console.log("audit text edit OK");
