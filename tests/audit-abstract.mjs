import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-abstract-"));

const oldPage = {
  id: "9096",
  name: "Moon-Prayer Night",
  menu_name: "Definitions",
  version: "1",
  desc: "<p>A festival celebrated by the Frostmoon Scions on the day when the Moon is closest to Teyvat.</p>",
  modules: []
};
const newPage = {
  ...oldPage,
  version: "2",
  desc: "<p>A festival celebrated by the Frostmoon Scions on the day when the Moon is closest to <a href=\"/entry/1\">Teyvat</a>.</p>"
};
const auditData = {
  page: newPage,
  author_uid: "237301566",
  audit_scores: { self_score: { total_score: "10", module_scores: [] } }
};
const scoreData = {
  scores: [
    {
      module_id: "0",
      module_name: "Abstract",
      default_scores: [
        { type: "AddNewContent", min_score: "10", max_score: "10" },
        { type: "ErrorCorrection", min_score: "10", max_score: "10" },
        { type: "Non", min_score: "0", max_score: "0" }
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

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><html><body><h1>Audit</h1></body></html>"
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/get_audit_content**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: auditData })
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: oldPage } })
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/score/default_module_score**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: scoreData })
  })
);

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/audit/abcdef123456?audit_lang=en-us", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1500);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action=open-floating]")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action=view-reward]")?.click();
});
await page.waitForTimeout(2500);
const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return {
    summary: (root?.querySelector("[data-rw=summary]")?.innerText || "").replace(/\n/g, " | "),
    rows: [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((row) => ({
      title: row.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      type: row.querySelector(".hwgc-rw-audit-type")?.innerText || "",
      score: row.querySelector(".hwgc-rw-points")?.innerText || ""
    }))
  };
});
console.log(JSON.stringify(result, null, 1));
const abstract = result.rows.find((row) => /abstract/i.test(row.title));
assert.ok(abstract, "строка Abstract не найдена");
assert.equal(Number(abstract.score.replace(/[^\d]/g, "")), 10, "Abstract: 10 за изменение тега");
assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("audit abstract OK");
