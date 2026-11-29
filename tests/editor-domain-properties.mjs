import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-domain-props-"));
const entryId = "900004";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Подземелье / Святилище мастерства</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="10177_baseInfo">
      <div class="ed-module-wrapper">
        <div class="ed-module-top"><div class="ed-module-title">Характеристики</div></div>
        <div class="ed-module-content"><div class="ProseMirror">Тип: Подземелье мастерства. Регион: Мондштадт.</div></div>
      </div>
    </div>
    <div class="ed-module" id="20001_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Подробности</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div level="1" class="et-button">Подтвердить</div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="props"><p>Старое описание.</p></div></div>
      </div>
    </div>
    <div class="ed-module" id="10181_drop_material">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Трофеи</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div level="1" class="et-button">Подтвердить</div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="loot"><p></p></div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Святилище мастерства",
  desc: "<p>Подземелье мастерства в Мондштадте.</p>",
  version: "1",
  menu_name: "Подземелье",
  modules: [
    {
      id: "10177",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "20001",
      name: "Подробности",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Старое описание.</p>" })
        }
      ]
    },
    {
      id: "10181",
      name: "Трофеи",
      components: [
        { component_id: "drop_material", data: JSON.stringify({ list: [] }) }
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
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage } })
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
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(2600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1600);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total")?.innerText || "",
      modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
          name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
          points: row.querySelector(".hwgc-rw-points")?.innerText || "",
          loc: row.querySelector(".hwgc-rw-loc")?.innerText || ""
        }))
      }))
    };
  });
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

const before = await read();
console.log("BEFORE", JSON.stringify(before));
assert.equal(number(before.total), 0, `до правки награда должна быть 0: ${before.total}`);

const pasted = `
  <h3>Награды</h3>
  <table><tbody>
    <tr><th>Награда</th><th>Количество</th></tr>
    <tr><td>Книга опыта</td><td>3</td></tr>
    <tr><td>Мора</td><td>1000</td></tr>
    <tr><td>Артефакт</td><td>1</td></tr>
  </tbody></table>
  <h3>Связи</h3>
  <table><tbody>
    <tr><td><custom-entry name="Аждаха" epid="1" amount="0"></custom-entry></td></tr>
    <tr><td><custom-entry name="Двалин" epid="2" amount="0"></custom-entry></td></tr>
  </tbody></table>
  <h3>Связанные предметы</h3>
  <table><tbody>
    <tr><td><custom-entry name="Книга" epid="3" amount="0"></custom-entry></td></tr>
  </tbody></table>`;

await page.evaluate((html) => {
  document.querySelector("[id='20001_customize'] .ed-module-btn-edit")?.click();
  document.querySelector("#props").innerHTML = html;
  document.querySelector("[id='20001_customize'] .ed-module-btn .et-button[level='1']").click();
}, pasted);

await page.waitForTimeout(2200);
const after = await read();
console.log("AFTER", JSON.stringify(after));
assert.equal(
  number(after.total),
  60,
  `вставленные подробности: 3 строки наград × 20 = 60: ${after.total}`
);
assert.ok(
  after.modules.some((module) => /Подробности/i.test(module.title) && module.rows.length > 0),
  `модуль «Подробности» без строк награды: ${JSON.stringify(after.modules)}`
);

// Trophies added without switching pages: Loot is a fixed 20 for a domain.
await page.evaluate(() => {
  document.querySelector("[id='10181_drop_material'] .ed-module-btn-edit")?.click();
  document.querySelector("#loot").innerHTML = "<p>Новые трофеи подземелья мастерства.</p>";
  document
    .querySelector("[id='10181_drop_material'] .ed-module-btn .et-button[level='1']")
    ?.click();
});
await page.waitForTimeout(2200);
const afterLoot = await read();
console.log("AFTER LOOT", JSON.stringify(afterLoot));
assert.equal(
  number(afterLoot.total),
  80,
  `трофеи должны добавить 20 к 60: ${afterLoot.total}`
);
assert.ok(
  afterLoot.modules.some(
    (module) =>
      /Трофеи/i.test(module.title) &&
      module.rows.some(
        (row) => number(row.points) === 20 && number(row.loc) === 20
      )
  ),
  `модуль «Трофеи» без награды 20 / локализации 20: ${JSON.stringify(
    afterLoot.modules
  )}`
);
assert.ok(
  afterLoot.modules.some(
    (module) =>
      /Подробности/i.test(module.title) &&
      module.rows.some(
        (row) => number(row.points) === 60 && number(row.loc) === 10
      )
  ),
  `«Подробности» без локализации 10: ${JSON.stringify(afterLoot.modules)}`
);

// Switch child pages, then confirm another edit and keep the reward.
await page.evaluate(() => history.pushState({}, "", `${location.pathname}?page=2`));
await page.waitForTimeout(1500);
await page.evaluate(() => history.pushState({}, "", `${location.pathname}`));
await page.waitForTimeout(1500);

const afterSwitch = await read();
console.log("AFTER SWITCH", JSON.stringify(afterSwitch));
assert.equal(
  number(afterSwitch.total),
  number(afterLoot.total),
  `после переключения страниц награда изменилась: ${afterLoot.total} → ${afterSwitch.total}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor domain properties OK");
