import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-"));

// ASCII-only markup keeps this fixture independent of file encoding.  The
// production page uses Russian labels; the translation map is covered by the
// live article tests and by the audit fixture.
const html = `<!doctype html><html><body>
<div class="ed-module" id="0_abstract"><div class="ed-module-title">Sapieha</div><div class="ed-module-content">
  <div class="ed-module-header-child"><div class="ed-module-header-child-container"><div class="ed-module-header-child-title">Description</div><div class="ed-module-header-child-empty"><span>Empty</span></div></div></div>
  <div class="ed-module-header-child"><div class="ed-module-header-child-container"><div class="ed-module-header-child-title">Additional Information</div><div class="ProseMirror">Extra info about the character.</div></div></div>
  <div class="ed-module-header-child"><div class="ed-module-header-child-container"><div class="ed-module-header-child-title">Voice-Over</div><div class="ProseMirror">First line. Second line.</div></div></div>
</div></div>
<div class="ed-module" id="20_baseInfo"><div class="ed-module-title">Attributes</div><div class="ed-module-content">Name: Sapieha Region: Snezhnaya</div></div>
<div class="ed-module" id="23_gallery_character"><div class="ed-module-title">Gallery</div><div class="ed-module-content"><div class="d-gallery-list-item"><img src="a.png"></div><div class="d-gallery-list-item"><img src="b.png"></div></div></div>
<div class="ed-module" id="10081_video_collection"><div class="ed-module-title">Video Collection</div><div class="ed-module-content">Empty</div></div>
<div class="ed-module" id="10082_timeline"><div class="ed-module-title">Timeline</div><div class="ed-module-content">Empty</div></div>
<div class="ed-module" id="36_customize"><div class="ed-module-title">Shop</div><div class="ed-module-content"><table><tbody><tr><td>Item 1</td></tr><tr><td>Item 2</td></tr><tr><td>Item 3</td></tr></tbody></table></div></div>
<div class="ed-module" id="68_customize"><div class="ed-module-title">Properties</div><div class="ed-module-content"><h3>Relationships</h3><ul><li>Relation 1</li><li>Relation 2</li></ul><h3>Related Quests</h3><p>Quest 1</p><h3>Related Items</h3><p>Item 1</p></div></div>
</body></html>`;

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  viewport: { width: 1440, height: 1000 },
  locale: "ru-RU",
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

await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
);
await context.route(
  "https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2**",
  (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        retcode: 0,
        message: "OK",
        data: {
          page: {
            id: "13837",
            name: "Sapieha",
            desc: "",
            version: "1",
            menu_name: "NPC Archive",
            modules: []
          }
        }
      })
    })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/editor/13837", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => Boolean(document.querySelector(".ed-module")), {
  timeout: 30000
});
await page.waitForTimeout(700);

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1200);
let hasTotalButton = false;
for (let attempt = 0; attempt < 60; attempt += 1) {
  hasTotalButton = await page.evaluate(() =>
    Boolean(
      document
        .querySelector("#hwgc-root")
        ?.shadowRoot?.querySelector("[data-rw-action='editor-total']")
    )
  );
  if (hasTotalButton) break;
  await page.waitForTimeout(500);
}
assert.ok(hasTotalButton, "кнопка «Вся статья» не появилась");
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-rw-action='editor-total']")?.click();
});
await page.waitForTimeout(500);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    sub: root.querySelector("[data-rw='sub']")?.innerText || "",
    total: root.querySelector(".hwgc-rw-total")?.innerText || "",
    modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      cap: card.querySelector(".hwgc-rw-cap")?.innerText || "",
      rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: row.querySelector(".hwgc-rw-points")?.innerText || ""
      })),
      subs: [...card.querySelectorAll(".hwgc-rw-subhead")].map((head) => head.innerText)
    }))
  };
});

console.log(JSON.stringify(result, null, 2));

const byTitle = (title) => result.modules.find((module) => module.title === title);
assert.ok(result.sub.includes("NPC Archive"), "категория NPC Archive не определена");
assert.ok(result.sub.includes("вся статья"), "полная оценка редактора не открылась");
assert.equal(byTitle("Attributes")?.rows[0]?.points, "10", "Attributes: 10");
assert.equal(byTitle("Gallery")?.rows[0]?.points, "20", "Gallery: 20");
assert.equal(byTitle("Additional Information")?.rows[0]?.points, "30", "Additional Information: 30");
assert.equal(byTitle("Voice-Over")?.rows[0]?.points, "30", "Voice-Over: 30");
assert.ok(byTitle("Properties"), "модуль Properties не найден");
assert.deepEqual(
  byTitle("Properties").subs,
  ["Relationships", "Related Quests", "Related Items"],
  "внутри Properties должны быть три отдельных раздела"
);
assert.equal(byTitle("Properties").rows.length, 3, "каждый раздел Properties — отдельная строка");
assert.ok(Number(result.total.replace(/\D/g, "")) >= 210, `итог слишком мал: ${result.total}`);

await page.screenshot({ path: path.resolve(__dirname, "reward-editor.png") });
await context.close();
console.log("editor reward OK");
