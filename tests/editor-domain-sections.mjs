import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-editor-domain-sections-"));
const entryId = "900004";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Подземелье / Святилище мастерства</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="10177_baseInfo">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Характеристики</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div level="1" class="et-button">Подтвердить</div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="attributes">Тип: Подземелье мастерства. Регион: Мондштадт.</div></div>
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
      loc:
        [...root.querySelectorAll(".hwgc-rw-total.loc")][0]?.innerText || "",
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
  <h3>Испытания</h3>
  <p>Победите всех врагов на арене.</p>
  <h3>Рекомендуемые элементы</h3>
  <p>Пиро, Гидро, Электро.</p>
  <h3>Список монстров</h3>
  <table><tbody>
    <tr><th>Монстр</th><th>Уровень</th></tr>
    <tr><td>Пиро хиличурл</td><td>38</td></tr>
    <tr><td>Большой хиличурл</td><td>38</td></tr>
    <tr><td>Пиро стрелок</td><td>54</td></tr>
    <tr><td>Митачурл</td><td>71</td></tr>
  </tbody></table>
  <h3>Местоположение</h3>
  <p>Мондштадт, Вольфендом.</p>`;

await page.evaluate((html) => {
  document.querySelector("[id='20001_customize'] .ed-module-btn-edit")?.click();
  document.querySelector("#props").innerHTML = html;
  document.querySelector("[id='20001_customize'] .ed-module-btn .et-button[level='1']").click();
}, pasted);

await page.waitForTimeout(2200);
const afterProps = await read();
console.log("AFTER PROPS", JSON.stringify(afterProps));
assert.equal(
  number(afterProps.total),
  270,
  `разделы: Испытания 150 + Рекомендуемые 20 + Враги 80 + Местоположение 20 = 270: ${afterProps.total}`
);
const propRows = afterProps.modules.find((module) => /Подробности/i.test(module.title))?.rows || [];
const points = (pattern) =>
  propRows.find((row) => pattern.test(row.name)) || { points: "", loc: "" };
for (const [pattern, expected, loc] of [
  [/Trials/i, 150, 80],
  [/Recommended/i, 20, 10],
  [/Monster/i, 80, 40],
  [/Location/i, 20, 10]
]) {
  const row = points(pattern);
  assert.equal(number(row.points), expected, `${pattern}: ожидалось ${expected}`);
  assert.equal(number(row.loc), loc, `${pattern}: локализация ${loc}`);
}

await page.evaluate(() => {
  document.querySelector("[id='10177_baseInfo'] .ed-module-btn-edit")?.click();
  document.querySelector("#attributes").textContent =
    "Тип: Подземелье мастерства. Регион: Мондштадт. Рекомендуемый уровень: 90.";
  document.querySelector("[id='10177_baseInfo'] .ed-module-btn .et-button[level='1']").click();
});
await page.waitForTimeout(2200);
const afterAttributes = await read();
console.log("AFTER ATTRS", JSON.stringify(afterAttributes));
assert.equal(number(afterAttributes.total), 280, `Характеристики +10: ${afterAttributes.total}`);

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
assert.equal(number(afterLoot.total), 300, `итог: 270 + 10 + 20 = 300: ${afterLoot.total}`);
assert.equal(number(afterLoot.loc), 170, `локализация: 140 + 10 + 20 = 170: ${afterLoot.loc}`);

// Switch child pages and back: the reward must not change.
await page.evaluate(() => history.pushState({}, "", `${location.pathname}?page=2`));
await page.waitForTimeout(1500);
await page.evaluate(() => history.pushState({}, "", `${location.pathname}`));
await page.waitForTimeout(1500);
const afterSwitch = await read();
console.log("AFTER SWITCH", JSON.stringify(afterSwitch));
assert.equal(number(afterSwitch.total), 300, `после переключения: ${afterSwitch.total}`);

// Per-module translation checkbox: "Подробности" becomes 140 localization,
// Attributes and Loot stay original: 10 + 140 + 20 = 170.
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find((item) =>
    /Подробности/.test(item.querySelector(".hwgc-rw-mod-title")?.innerText || "")
  );
  const box = card?.querySelector("[data-rw-kind='translation']");
  box.checked = true;
  box.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(500);
const mixed = await read();
console.log("MIXED", JSON.stringify(mixed));
assert.equal(
  number(mixed.total),
  170,
  `смешанная сумма 10 + 140 + 20 = 170: ${mixed.total}`
);
assert.match(mixed.total, /Сумма|Total/i, `итог не назван суммой: ${mixed.total}`);

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find((item) =>
    /Подробности/.test(item.querySelector(".hwgc-rw-mod-title")?.innerText || "")
  );
  const box = card?.querySelector("[data-rw-kind='translation']");
  box.checked = false;
  box.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(500);

// The published-article view and the writer mode must use the same section
// rules and produce the same 300 / 170.
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  root?.querySelector("[data-rw-action='editor-total']")?.click();
});
await page.waitForTimeout(2200);
const whole = await read();
console.log("WHOLE ARTICLE", JSON.stringify(whole));
assert.equal(number(whole.total), 300, `вся статья: ожидалось 300: ${whole.total}`);
assert.equal(number(whole.loc), 170, `локализация всей статьи: 170: ${whole.loc}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor domain sections OK");
