import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-delta-"));

const html = `<!doctype html><html><body>
<div class="ed-module" id="0_abstract"><div class="ed-module-title">Sapieha</div><div class="ed-module-content">
  <div class="ed-module-header-child"><div class="ed-module-header-child-container"><div class="ed-module-header-child-title">Description</div><div class="ed-module-header-child-empty"><span>Empty</span></div></div></div>
</div></div>
<div class="ed-module" id="20_baseInfo"><div class="ed-module-title">Attributes</div><div class="ed-module-content">Name: Sapieha Region: Snezhnaya</div></div>
<div class="ed-module" id="23_gallery_character"><div class="ed-module-title">Gallery</div><div class="ed-module-btn-edit">✎</div><div class="ed-module-btn"><div class="et-button" level="1">Confirm</div></div><div class="ed-module-content" id="gallery-test"><div class="d-gallery-list-item"><img src="a.png"></div><div class="d-gallery-list-item"><img src="b.png"></div></div></div>
<div class="ed-module" id="68_customize"><div class="ed-module-title">Properties</div><div class="ed-module-btn-edit">✎</div><div class="ed-module-btn"><div class="et-button" level="1">Confirm</div></div><div class="ed-module-content" id="props-test"><h3>Relationships</h3><ul><li>Relation 1</li><li>Relation 2</li></ul></div></div>
</body></html>`;

const htmlUpdated = html
  .replace(
    '<div class="d-gallery-list-item"><img src="b.png"></div>',
    '<div class="d-gallery-list-item"><img src="b.png"></div><div class="d-gallery-list-item"><img src="c.png"></div>'
  )
  .replace(
    "</ul></div></div>\n</body>",
    "</ul><h3>Related Quests</h3><p>Quest 1</p></div></div>\n</body>"
  );

let updated = false;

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
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: updated ? htmlUpdated : html
  })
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
            modules: [
              {
                id: "23",
                name: "Gallery",
                components: [
                  {
                    component_id: "gallery_character",
                    data: JSON.stringify({
                      list: [
                        { key: "a", img: "a.png", imgDesc: "" },
                        { key: "b", img: "b.png", imgDesc: "" }
                      ]
                    })
                  }
                ]
              },
              {
                id: "68",
                name: "Properties",
                components: [
                  {
                    component_id: "customize",
                    data: JSON.stringify({
                      data: "<h3>Relationships</h3><ul><li>Relation 1</li><li>Relation 2</li></ul>"
                    })
                  }
                ]
              }
            ]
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
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message, error.stack));
await page.goto("https://wiki.hoyolab.com/pc/genshin/editor/13837", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});

// Let the editor page settle and capture the baseline before opening the panel.
await page.waitForTimeout(1800);

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(900);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total")?.innerText || "",
      sub: root.querySelector("[data-rw='sub']")?.innerText || "",
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: row.querySelector(".hwgc-rw-points")?.innerText || ""
      })),
      empty: root.querySelector(".hwgc-rw-empty")?.innerText || "",
      baselineVisible: !root.querySelector("[data-rw-action='baseline']")?.hidden
    };
  });

const totalNumber = (text) => Number(String(text).replace(/\D/g, "")) || 0;

const initial = await read();
assert.equal(totalNumber(initial.total), 0, `изначально награда должна быть 0: ${initial.total}`);
assert.ok(
  initial.sub.toLowerCase().includes("текущая правка"),
  "режим текущей правки не включён"
);
assert.ok(initial.baselineVisible, "кнопка фиксации базы не видна");
assert.ok(initial.empty.includes("Пока ничего не добавлено"), "нет нулевого состояния");

// Add one gallery image and one relationship after the baseline.
await page.evaluate(() => {
  document.querySelector("[id='23_gallery_character'] .ed-module-btn-edit")?.click();
  document.querySelector("[id='68_customize'] .ed-module-btn-edit")?.click();
  const gallery = document.getElementById("gallery-test");
  const item = document.createElement("div");
  item.className = "d-gallery-list-item";
  item.innerHTML = '<img src="c.png">';
  gallery.appendChild(item);
  const props = document.getElementById("props-test");
  const heading = document.createElement("h3");
  heading.textContent = "Related Quests";
  props.appendChild(heading);
  const paragraph = document.createElement("p");
  paragraph.textContent = "Quest 1";
  props.appendChild(paragraph);
  document.querySelector("[id='23_gallery_character'] .et-button[level='1']")?.click();
  document.querySelector("[id='68_customize'] .et-button[level='1']")?.click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
    return Number(total.replace(/\D/g, "")) > 0;
  },
  { timeout: 10000 }
);

const after = await read();
assert.ok(totalNumber(after.total) > 0, `после добавления награда должна вырасти: ${after.total}`);
assert.ok(after.rows.some((row) => row.name === "Gallery"), "новая галерея не учтена");
assert.ok(after.rows.some((row) => row.name.includes("Related")), "новый раздел не учтён");

// The baseline must survive a page reload.  The mock serves the article with
// the added content after the reload; the delta should still be non-zero.
updated = true;
await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(1800);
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
const persisted = await read();
assert.ok(
  totalNumber(persisted.total) > 0,
  `после перезагрузки база потерялась: ${persisted.total}`
);
assert.ok(
  persisted.rows.some((row) => row.name === "Gallery"),
  "после перезагрузки не учтена добавленная галерея"
);
assert.ok(
  persisted.rows.some((row) => row.name.includes("Related")),
  "после перезагрузки не учтён добавленный раздел"
);

// Full article calculation.
await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-action='editor-total']").click();
});
await page.waitForTimeout(500);
const totalView = await read();
assert.ok(totalView.sub.includes("вся статья"), "полная оценка не открылась");
assert.ok(totalNumber(totalView.total) >= totalNumber(after.total), "полная оценка меньше прироста");

// Back to delta and re-baseline: reward becomes zero.
await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-action='editor-delta']").click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-action='baseline']").click();
});
await page.waitForTimeout(500);
const reset = await read();
assert.equal(totalNumber(reset.total), 0, `после фиксации базы награда должна быть 0: ${reset.total}`);

await page.screenshot({ path: path.resolve(__dirname, "reward-editor-delta.png") });
await context.close();
console.log("editor delta OK", {
  initial: initial.total,
  added: after.total,
  full: totalView.total,
  reset: reset.total
});
