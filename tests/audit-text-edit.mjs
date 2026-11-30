import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-text-edit-"));

const textAuditId = "audittext1";
const rowAuditId = "auditrow1";
const additionalAuditId = "auditadditional1";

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

const additionalRecords = (count) =>
  Array.from({ length: count }, (_, index) => ({
    title: `Запись ${index + 1}`,
    desc: `<p>Текст записи ${index + 1}.</p>`,
    audios: []
  }));

const page = (entryId, version, modules) => ({
  id: entryId,
  name: "Рид Миллер",
  desc: "",
  version,
  menu_name: "NPC Archive",
  modules
});

const customizeModule = (html) => ({
  id: "10180",
  name: "Подробности",
  components: [{ component_id: "customize", data: JSON.stringify({ data: html }) }]
});

const additionalModule = (count) => ({
  id: "25",
  name: "Дополнительно",
  components: [
    {
      component_id: "textual_research",
      data: JSON.stringify({ list: additionalRecords(count) })
    }
  ]
});

const textOld = page("900910", "1", [customizeModule(sectionHtml(1, 2))]);
const textNew = page("900910", "2", [
  customizeModule(
    sectionHtml(1, 2).replace(
      "Описание связи 1",
      "Описание связи 1 с добавленным предложением."
    )
  )
]);

const rowOld = page("900911", "1", [customizeModule(sectionHtml(1, 2))]);
const rowNew = page("900911", "2", [customizeModule(sectionHtml(1, 3))]);

const additionalOld = page("900912", "1", [additionalModule(1)]);
const additionalNew = page("900912", "2", [additionalModule(3)]);

const pagesByEntry = new Map([
  ["900910", { old: textOld, new: textNew }],
  ["900911", { old: rowOld, new: rowNew }],
  ["900912", { old: additionalOld, new: additionalNew }]
]);

const defaults = (min, max) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(min), max_score: String(max) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(max) }
];

const scores = (moduleId, name) => ({
  scores: [{ module_id: moduleId, module_name: name, default_scores: defaults(10, 200) }]
});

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
    const pair =
      id === textAuditId
        ? pagesByEntry.get("900910")
        : id === rowAuditId
          ? pagesByEntry.get("900911")
          : pagesByEntry.get("900912");
    payload = { retcode: 0, message: "OK", data: { page: pair.new, audit_scores: {} } };
  } else if (url.pathname.endsWith("/entry_page_v2")) {
    const entry = url.searchParams.get("entry_page_id");
    const pair = pagesByEntry.get(entry);
    payload = { retcode: 0, message: "OK", data: { page: pair ? pair.old : textOld } };
  } else if (url.pathname.endsWith("/score/default_module_score")) {
    const entry = url.searchParams.get("entry_page_id");
    payload = {
      retcode: 0,
      message: "OK",
      data:
        entry === "900912"
          ? scores("25", "Additional Information")
          : scores("10180", "Properties")
    };
  } else {
    payload = { retcode: 0, message: "OK", data: {} };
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
  await tab.waitForFunction(
    () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
    { timeout: 30000 }
  );
  await tab.waitForTimeout(800);
  return { tab, errors };
}

async function read(tab) {
  return tab.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.innerText)
    }));
    const orig = totals.find((item) => !/\bloc\b/.test(item.cls));
    const loc = totals.find((item) => /\bloc\b/.test(item.cls));
    const card = root.querySelector(".hwgc-rw-mod.audit");
    return {
      original: orig ? orig.value : 0,
      localization: loc ? loc.value : 0,
      card: card
        ? {
            title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
            points: number(card.querySelector(".hwgc-rw-points")?.innerText),
            loc: number(card.querySelector(".hwgc-rw-loc")?.innerText)
          }
        : null
    };
  });
}

// Text inside an existing row: content edit, 10.
{
  const { tab, errors } = await openAudit(textAuditId);
  const result = await read(tab);
  console.log("TEXT AUDIT", JSON.stringify(result));
  assert.equal(result.card?.points, 10, `текст в существующей строке должен быть 10: ${result.card?.points}`);
  assert.ok(result.card.loc <= result.card.points, "локализация больше оригинала");
  assert.deepEqual(errors, [], `ошибки страницы аудита: ${errors.join("; ")}`);
  await tab.close();
}

// A new table row is paid in full: 30 / 20.
{
  const { tab, errors } = await openAudit(rowAuditId);
  const result = await read(tab);
  console.log("ROW AUDIT", JSON.stringify(result));
  assert.equal(result.card?.points, 30, `новая строка в аудите должна быть 30: ${result.card?.points}`);
  assert.equal(result.card?.loc, 20, `локализация новой строки должна быть 20: ${result.card?.loc}`);
  assert.deepEqual(errors, [], `ошибки страницы аудита: ${errors.join("; ")}`);
  await tab.close();
}

// Two new Additional Information records for an NPC: 30 / 20 each.
{
  const { tab, errors } = await openAudit(additionalAuditId);
  const result = await read(tab);
  console.log("ADDITIONAL AUDIT", JSON.stringify(result));
  assert.equal(result.original, 60, `две новые записи должны быть 60: ${result.original}`);
  assert.equal(result.localization, 40, `локализация двух записей должна быть 40: ${result.localization}`);
  assert.equal(result.card?.points, 60, `карточка Дополнительно: ${result.card?.points}`);
  assert.deepEqual(errors, [], `ошибки страницы аудита: ${errors.join("; ")}`);
  await tab.close();
}

await context.close();
console.log("audit text edit OK");
