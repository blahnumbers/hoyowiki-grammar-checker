import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-translation-mix-"));
const entryId = "900902";

const pageHtml = `<!doctype html><html><head><title>Святилище мастерства - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Подземелье / Святилище мастерства</div>
<main>
  <div class="detail-header-common-describe">Подземелье мастерства в Мондштадте.</div>
  <div class="genshin-entry-child-page-module" id="10177_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Тип: Подземелье мастерства. Регион: Мондштадт.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20001_customize">
    <div class="entry-common-module-title">Испытания</div>
    <div class="et-custom-editor">Пройдите испытание и победите врагов.</div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Святилище мастерства",
  menu_name: "Подземелье",
  desc: "<p>Подземелье мастерства в Мондштадте.</p>",
  version: "1",
  modules: [
    { id: "10177", name: "Характеристики", components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }] },
    {
      id: "20001",
      name: "Испытания",
      components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>Пройдите испытание.</p>" }) }]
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

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route(
  "https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2**",
  (route) =>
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod"),
  { timeout: 30000 }
);
await page.waitForTimeout(900);

const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;
const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((item) => ({
      value: item.innerText,
      label: item.querySelector("small")?.innerText || "",
      className: item.className
    }));
    const modules = [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      points: [...card.querySelectorAll(".hwgc-rw-points")].map((item) => item.innerText),
      pointsColor: (() => {
        const node = card.querySelector(".hwgc-rw-points");
        return node ? getComputedStyle(node).color : "";
      })(),
      loc: [...card.querySelectorAll(".hwgc-rw-loc")].map((item) => item.innerText),
      idVisible: (() => {
        const id = card.querySelector(".hwgc-rw-mod-id");
        return Boolean(id && getComputedStyle(id).display !== "none");
      })()
    }));
    const pointsNode = root.querySelector(".hwgc-rw-points");
    const locNode = root.querySelector(".hwgc-rw-loc");
    return {
      totals,
      modules,
      translationLabel:
        root.querySelector(".hwgc-rw-translation")?.innerText.trim() || "",
      pointsColor: pointsNode ? getComputedStyle(pointsNode).color : "",
      locColor: locNode ? getComputedStyle(locNode).color : "",
      hasBreak: Boolean(root.querySelector(".hwgc-rw-break"))
    };
  });

const before = await read();
console.log("BEFORE", JSON.stringify(before));
assert.equal(number(before.totals[0]?.value), 170, `оригинал 10+10+150: ${before.totals[0]?.value}`);
assert.equal(number(before.totals[1]?.value), 100, `локализация 10+10+80: ${before.totals[1]?.value}`);
assert.match(
  before.translationLabel,
  /локализация/i,
  `чекбокс должен называться «локализация»: ${before.translationLabel}`
);
assert.ok(
  !/перевод/i.test(before.translationLabel),
  `в чекбоксе осталось слово «перевод»: ${before.translationLabel}`
);
assert.equal(before.modules.length, 3, "должно быть три модуля");
assert.ok(
  before.modules.every((module) => !module.idVisible),
  `ID модулей видны: ${JSON.stringify(before.modules)}`
);

// Original is lilac, localization is green.
assert.equal(before.pointsColor, "rgb(199, 169, 255)", `оригинал не сиреневый: ${before.pointsColor}`);
assert.equal(before.locColor, "rgb(159, 224, 180)", `локализация не зелёная: ${before.locColor}`);

// Mark "Испытания" (150 / 80) as a translation: 10 original + 80 localization.
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find((item) =>
    /Испытания/.test(item.querySelector(".hwgc-rw-mod-title")?.innerText || "")
  );
  const box = card?.querySelector("[data-rw-kind='translation']");
  box.checked = true;
  box.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(400);

const after = await read();
console.log("AFTER", JSON.stringify(after));
assert.equal(after.totals.length, 3, `должны быть Сумма, Оригинал и Локализация: ${JSON.stringify(after.totals)}`);
assert.equal(number(after.totals[0].value), 100, `смешанная сумма 10+10+80: ${after.totals[0].value}`);
assert.match(after.totals[0].label, /Сумма|Total/i, `итог не назван суммой: ${after.totals[0].label}`);
assert.ok(!/гибрид/i.test(after.totals[0].label), "нельзя называть итог гибридным");
assert.equal(number(after.totals[1].value), 170, `оригинал остаётся видимым: ${after.totals[1].value}`);
assert.equal(number(after.totals[2].value), 100, `локализация остаётся видимой: ${after.totals[2].value}`);
assert.match(after.totals[2].label, /Локализация|Localization/i, `нет полной локализации: ${after.totals[2].label}`);

// The marked module shows its localization reward automatically (green), not
// the original one, and the writer never edits the number by hand.
const trialsAfter = after.modules.find((module) => /Испытания/.test(module.title));
assert.deepEqual(
  trialsAfter?.points,
  ["80"],
  `награда перевода должна стать локализационной: ${JSON.stringify(trialsAfter)}`
);
assert.deepEqual(
  trialsAfter?.loc,
  [],
  `у перевода не должно быть отдельной строки loc: ${JSON.stringify(trialsAfter)}`
);
assert.equal(
  trialsAfter?.pointsColor,
  "rgb(159, 224, 180)",
  `награда перевода должна быть зелёной: ${trialsAfter?.pointsColor}`
);
const freeInputs = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return {
    audit: root?.querySelectorAll("[data-rw-audit-score]").length || 0,
    manual: root?.querySelectorAll("[data-rw-kind='manual']").length || 0
  };
});
assert.equal(freeInputs.audit, 0, "остался ручной ввод награды в аудите");
assert.equal(freeInputs.manual, 0, "остался ручной ввод награды");

// Uncheck again: both exclusive totals are back.
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find((item) =>
    /Испытания/.test(item.querySelector(".hwgc-rw-mod-title")?.innerText || "")
  );
  const box = card?.querySelector("[data-rw-kind='translation']");
  box.checked = false;
  box.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(400);
const restored = await read();
console.log("RESTORED", JSON.stringify(restored));
assert.equal(restored.totals.length, 2, "две итоговые суммы не вернулись");
assert.equal(number(restored.totals[0].value), 170, `оригинал после снятия галочки: ${restored.totals[0].value}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("translation mix OK");
