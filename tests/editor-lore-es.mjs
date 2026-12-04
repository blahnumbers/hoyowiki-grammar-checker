import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-lore-es-"));
const entryId = "909996";

const words = Array.from({ length: 100 }, (_, index) => `word${index + 1}`).join(" ");
const editorHtml = `<!doctype html><html lang="es"><body>
  <div class="et-menu-type-value">Definiciones / Nuevo lore</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="95_customize">
      <div class="ed-module-top">
        <div class="ed-module-title">Eventos</div>
        <div class="ed-module-btn-edit">✎</div>
        <div class="ed-module-btn"><div level="1" class="et-button">Confirmar</div></div>
      </div>
      <div class="ed-module-content"><div class="ProseMirror" id="events-text"></div></div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Nuevo lore",
  desc: "",
  version: "1",
  menu_name: "Definiciones",
  author_uid: "237301566",
  modules: [
    { id: "95", name: "Eventos", components: [] }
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
await context.addCookies([{ name: "mi18nLang", value: "es-es", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => Boolean(document.querySelector(".ed-module")), {
  timeout: 30000
});
await page.waitForTimeout(2400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(250);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1600);
await page.evaluate((text) => {
  document.querySelector("[id='95_customize'] .ed-module-btn-edit")?.click();
  document.getElementById("events-text").textContent = text;
  document.querySelector("[id='95_customize'] .et-button[level='1']")?.click();
}, words);
await page.waitForTimeout(2400);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
  return {
    total: number(root.querySelector(".hwgc-rw-total")?.innerText),
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      points: number(row.querySelector(".hwgc-rw-points")?.innerText)
    })),
    counts: [...root.querySelectorAll(".hwgc-rw-mod .hwgc-rw-counts")].map(
      (node) => node.innerText || ""
    )
  };
});
console.log("EDITOR LORE ES", JSON.stringify(result));
assert.equal(
  result.total,
  70,
  `Spanish Events must be paid as lore: 100 × 0.65 → 70: ${JSON.stringify(result)}`
);
assert.ok(
  result.rows.some((row) => /ID 237301566/i.test(row.name)),
  `word-based lore row missing: ${JSON.stringify(result.rows)}`
);
assert.ok(
  result.counts.some((text) => /\+100/.test(text)),
  `word delta missing: ${JSON.stringify(result.counts)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor lore Spanish OK");
