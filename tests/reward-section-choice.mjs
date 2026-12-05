// Unrecognised section headings: the panel flags them with a picker of the
// sections the category pays; the choice is saved in this browser per
// language, category and heading, and scores the section in every mode
// (owner, 2026-12-05).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "900310";
const editorId = "900311";
const heading = "Странный раздел";
const choiceKey = `ru-ru|Teyvat's Resources|${heading.toLowerCase()}`;

const table = (rows) =>
  `<table><tbody><tr><th>Материал</th><th>Кол-во</th></tr>${Array.from(
    { length: rows },
    (_, index) => `<tr><td>Предмет ${index + 1}</td><td>${index + 1}</td></tr>`
  ).join("")}</tbody></table>`;
const props = `<h3>Получение</h3>${table(2)}<h3>${heading}</h3>${table(1)}`;

const articleHtml = `<!doctype html><html><head><title>Материал - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Ресурсы Тейвата / Материал</div>
<main>
  <div class="detail-header-common-describe">Материал для возвышения.</div>
  <div class="genshin-entry-child-page-module" id="41_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${props}</div>
  </div>
</main>
</body></html>`;

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Ресурсы Тейвата / Материал возвышения</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="41_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Подробности</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div level="1" class="et-button">Подтвердить</div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="props">${props}</div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = (id) => ({
  id,
  name: "Материал",
  desc: "<p>Материал для возвышения.</p>",
  version: "1",
  menu_name: "Ресурсы Тейвата",
  modules: [
    {
      id: "41",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: props }) }]
    }
  ]
});

const { context, worker } = await launchExtension({
  name: "section-choice",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: articleHtml })
);
await context.route(`https://wiki.hoyolab.com/pc/genshin/editor/${editorId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) => {
  const id = new URL(route.request().url()).searchParams.get("entry_page_id") || entryId;
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage(id) } })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const pageErrors = [];
const number = (value) => Number(value) || 0;

async function openPanel(page, url) {
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']")?.click());
  await page.waitForFunction(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-rw='summary'] .hwgc-rw-total"), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
}

const read = (page) =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total.orig")?.getAttribute("data-rw-min"),
      loc: root.querySelector(".hwgc-rw-total.loc")?.getAttribute("data-rw-min"),
      flags: [...root.querySelectorAll("[data-rw-section-choice]")].map((select) => ({
        key: select.getAttribute("data-rw-section-choice"),
        options: [...select.options].map((option) => option.value)
      })),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: Number(row.getAttribute("data-rw-min")) || 0,
        loc: Number(row.getAttribute("data-rw-loc-min")) || 0
      }))
    };
  });

const setChoices = (value) =>
  worker.evaluate((choices) => chrome.storage.local.set({ hwgcSectionChoices: choices }), value);
const rowSum = (rows, pattern, key = "points") =>
  rows.filter((row) => pattern.test(row.name)).reduce((total, row) => total + row[key], 0);

// ---------------------------------------------------------------- article view
const page = await context.newPage();
await openPanel(page, `https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`);
const flagged = await read(page);
console.log("FLAGGED", JSON.stringify(flagged));
assert.equal(flagged.flags.length, 1, `один нераспознанный раздел: ${JSON.stringify(flagged.flags)}`);
assert.equal(flagged.flags[0].key, choiceKey);
assert.ok(flagged.flags[0].options.includes("forging"), "в списке есть виды разделов ресурсов");
assert.ok(flagged.flags[0].options.includes("merge") && flagged.flags[0].options.includes("none"));
assert.ok(!flagged.flags[0].options.includes("trials"), "только разделы этой категории");
assert.equal(rowSum(flagged.rows, /Obtaining/), 20, "получение: одна таблица 20");
assert.equal(rowSum(flagged.rows, /Forging/), 0, "нераспознанный раздел не оплачивается");

// Choose "Crafting / Forging" in the banner.
await page.evaluate(() => {
  const select = document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-section-choice]");
  select.value = "forging";
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(1200);
const chosen = await read(page);
console.log("CHOSEN", JSON.stringify(chosen));
assert.equal(chosen.flags.length, 0, "после выбора раздел больше не помечен");
const forgingRow = chosen.rows.find((row) => /Forging/.test(row.name));
assert.ok(forgingRow && /by hand|вручную/.test(forgingRow.name), `строка помечена как выбранная вручную: ${JSON.stringify(chosen.rows)}`);
assert.equal(forgingRow.points, 50, "ковка: 50 за таблицу");
assert.equal(forgingRow.loc, 40, "ковка: локализация 40");
assert.equal(number(chosen.total) - number(flagged.total), 50, "итог вырос на 50");
const stored = await worker.evaluate(() => chrome.storage.local.get("hwgcSectionChoices"));
assert.deepEqual(stored.hwgcSectionChoices, { [choiceKey]: "forging" }, "выбор сохранён в браузере");

// The choice applies after a reload (and in every article with this heading).
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']")?.click());
await page.waitForTimeout(2000);
const reloaded = await read(page);
assert.equal(reloaded.flags.length, 0, "после перезагрузки раздел распознан");
assert.equal(rowSum(reloaded.rows, /Forging/), 50, "после перезагрузки ковка 50");

// "Part of the section above": its table belongs to Obtaining.
await setChoices({ [choiceKey]: "merge" });
await page.waitForTimeout(1200);
const merged = await read(page);
console.log("MERGED", JSON.stringify(merged));
assert.equal(merged.flags.length, 0);
assert.equal(rowSum(merged.rows, /Obtaining/), 40, "получение: две таблицы 40");
assert.equal(rowSum(merged.rows, /Forging/), 0);

// "Not a paid section".
await setChoices({ [choiceKey]: "none" });
await page.waitForTimeout(1200);
const unpaid = await read(page);
assert.equal(unpaid.flags.length, 0, "«не оплачивается» — тоже ответ, раздел не помечен");
assert.equal(rowSum(unpaid.rows, /Obtaining/), 20);
assert.equal(number(unpaid.total), number(flagged.total), "итог как без выбора");
await page.close();

// ---------------------------------------------------------------- editor
// A choice made after the baseline does not pay the section as new content;
// a table added under it later is paid at the chosen rate.
await setChoices({});
const editor = await context.newPage();
await openPanel(editor, `https://wiki.hoyolab.com/pc/genshin/editor/${editorId}`);
const start = await read(editor);
console.log("EDITOR START", JSON.stringify(start));
assert.equal(number(start.total), 0, "до правки 0");
await setChoices({ [choiceKey]: "forging" });
await editor.waitForTimeout(1200);
const afterChoice = await read(editor);
console.log("EDITOR CHOICE", JSON.stringify(afterChoice));
assert.equal(number(afterChoice.total), 0, "выбор не делает старый раздел новым контентом");

await editor.evaluate((html) => {
  document.querySelector("[id='41_customize'] .ed-module-btn-edit")?.click();
  document.querySelector("#props").innerHTML = html;
  document.querySelector("[id='41_customize'] .ed-module-btn .et-button[level='1']").click();
}, `<h3>Получение</h3>${table(2)}<h3>${heading}</h3>${table(1)}${table(2)}`);
await editor.waitForTimeout(2200);
const added = await read(editor);
console.log("EDITOR ADDED", JSON.stringify(added));
assert.equal(rowSum(added.rows, /Forging/), 50, `вторая таблица в выбранном разделе: 50: ${JSON.stringify(added.rows)}`);
assert.equal(rowSum(added.rows, /Forging/, "loc"), 40);
assert.equal(number(added.total), 50);

// ---------------------------------------------------------------- settings
// The settings page lists the choice and can remove it.
const extensionOrigin = `chrome-extension://${new URL(worker.url()).host}`;
const options = await context.newPage();
options.on("pageerror", (error) => pageErrors.push(error.message));
await options.goto(`${extensionOrigin}/options/options.html`);
await options.waitForSelector("#sectionChoiceList .dict-entry");
const listed = await options.locator("#sectionChoiceList .dict-entry").innerText();
assert.match(listed, /странный раздел/i);
assert.match(listed, /Crafting \/ Forging/);
await options.click("#sectionChoiceList .dict-remove");
await options.waitForTimeout(500);
const cleared = await worker.evaluate(() => chrome.storage.local.get("hwgcSectionChoices"));
assert.deepEqual(cleared.hwgcSectionChoices, {}, "выбор удалён в настройках");
await options.close();

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("section choice OK");
