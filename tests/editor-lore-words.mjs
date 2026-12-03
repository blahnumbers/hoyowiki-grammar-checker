import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-lore-words-"));
const entryId = "909999"; // deliberately absent from the check list

const moduleHtml = (id, title, textId) => `
  <div class="ed-module" id="${id}_customize">
    <div class="ed-module-wrapper">
      <div class="ed-module-top">
        <div class="ed-module-title">${title}</div>
        <div class="ed-module-btn-edit">✎</div>
        <div class="ed-module-btn"><div level="1" class="et-button">Confirm</div></div>
      </div>
      <div class="ed-module-content"><div class="ProseMirror" id="${textId}"></div></div>
    </div>
  </div>`;

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Definitions / New Lore Article</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    ${moduleHtml("95", "Лор", "lore-text")}
    ${moduleHtml("73", "События", "events-text")}
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "New Lore Article",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  icon_url:
    "https://act-upload.hoyoverse.com/event-ugc-hoyowiki/2026/01/01/237301566/icon.png",
  modules: [
    {
      id: "95",
      name: "Лор",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: "" }) }
      ]
    },
    {
      id: "73",
      name: "События",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: "" }) }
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}?lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => document.querySelectorAll(".ed-module").length >= 2, {
  timeout: 30000
});
await page.waitForTimeout(2600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(250);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1500);

const words = (count, prefix) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`).join(" ");

async function fillModule(module, textId, count, prefix) {
  await page.evaluate(
    ({ module, textId, text }) => {
      document.querySelector(`[id='${module}_customize'] .ed-module-btn-edit`)?.click();
      document.getElementById(textId).textContent = text;
      document
        .querySelector(`[id='${module}_customize'] .et-button[level='1']`)
        ?.click();
    },
    { module, textId, text: words(count, prefix) }
  );
  await page.waitForTimeout(2200);
}

await fillModule("95", "lore-text", 100, "слово");
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) > 0;
  },
  { timeout: 10000 }
);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;
    return {
      total: number(root?.querySelector(".hwgc-rw-total")?.innerText),
      counts: [...root.querySelectorAll(".hwgc-rw-mod .hwgc-rw-counts")].map(
        (node) => node.innerText || ""
      ),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });

const lore = await read();
console.log("LORE ONLY", JSON.stringify(lore));
assert.equal(lore.total, 80, `100 lore words × 0.8 = 80: ${JSON.stringify(lore)}`);
assert.ok(
  lore.rows.some((row) => /по словам 237301566/i.test(row.name)),
  `lore row must say it is paid by words: ${JSON.stringify(lore.rows)}`
);
assert.ok(
  lore.rows.some((row) => row.points === 80 && row.loc === 60),
  `localization must be 70% of the original: ${JSON.stringify(lore.rows)}`
);
assert.ok(
  lore.counts.some((text) => /\+100 слов/.test(text)),
  `lore delta must count words, not characters: ${JSON.stringify(lore.counts)}`
);

await fillModule("73", "events-text", 50, "событие");
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(String(total).replace(/\D/g, "")) >= 120;
  },
  { timeout: 12000 }
);

const both = await read();
console.log("LORE AND EVENTS", JSON.stringify(both));
assert.equal(
  both.total,
  120,
  `100 lore + 50 event words = 120: ${JSON.stringify(both)}`
);
assert.ok(
  both.rows.some((row) => row.points === 80) &&
    both.rows.some((row) => row.points === 40),
  `lore/event rows missing: ${JSON.stringify(both.rows)}`
);
assert.ok(
  both.rows.some((row) => row.points === 40 && row.loc === 30),
  `event localization must be 70% of 40: ${JSON.stringify(both.rows)}`
);
assert.ok(
  both.counts.some((text) => /\+50 слов/.test(text)),
  `event delta must also count words: ${JSON.stringify(both.counts)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor lore words without checklist OK");
