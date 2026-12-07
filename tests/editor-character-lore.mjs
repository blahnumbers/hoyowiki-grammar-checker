// Character Archive "Лор" module (relationships) in the editor: the article
// view's rates for what the edit added (40 / 20 per relationship), counted in
// the module's markup before and after.
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "900420";

// The real markup: each block opens with a bold gold line; white bold lines
// (sub-headings, dialogue speakers) and element-coloured card titles are not
// blocks.
const gold = (text) => `<p><strong><span style="color: rgb(255, 215, 128)">${text}</span></strong><br>«Он всегда помогает в трудную минуту.»</p>`;
const relationships = (names) =>
  `<table><tbody><tr><td><h1><strong><span style="color: rgb(255, 255, 255)">Взаимоотношения с персонажами</span></strong></h1></td></tr></tbody></table>` +
  names
    .map(
      (name) =>
        `<table><tbody><tr><td><p><custom-entry name="${name}" displaystyle="card"></custom-entry></p>` +
        `<p><strong><span style="color: rgb(153, 255, 255)">Крио Архонт</span></strong></p></td></tr>` +
        `<tr><td><h3><strong><span style="color: rgb(255, 255, 255)">Озвучивание</span></strong></h3>${gold(`Алёша о ${name}:`)}` +
        `<p><strong><span style="color: rgb(255, 255, 255)">Путешественник/ца:</span></strong> Привет.</p></td></tr></tbody></table>`
    )
    .join("") +
  `<table><tbody><tr><td><h1>Задания Архонтов</h1></td></tr></tbody></table>${gold("Не связь:")}`;
const oldLore = relationships(["Царице", "Тугарине"]);


const apiPage = {
  id: entryId,
  name: "Алёша",
  desc: "<p>Охотник.</p>",
  version: "1",
  menu_name: "Галерея персонажей",
  modules: [
    {
      id: "35",
      name: "Лор",
      components: [{ component_id: "customize", data: JSON.stringify({ data: oldLore }) }]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-character-lore",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: Number(root.querySelector(".hwgc-rw-total.orig")?.getAttribute("data-rw-min")) || 0,
      flags: [...root.querySelectorAll("[data-rw-section-choice]")].map((select) => ({
        key: select.getAttribute("data-rw-section-choice"),
        options: [...select.options].map((option) => option.value)
      })),
      loc: Number(root.querySelector(".hwgc-rw-total.loc")?.getAttribute("data-rw-min")) || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: Number(row.getAttribute("data-rw-qty")) || 0,
        points: Number(row.getAttribute("data-rw-min")) || 0
      }))
    };
  });
const confirmLore = (html) =>
  setModuleHtml(page, "35", html);

assert.equal((await read()).total, 0, "до правки 0");

// A third relationship: 40 / 20.
await confirmLore(relationships(["Царице", "Тугарине", "Нахиде"]));
await page.waitForTimeout(2200);
const added = await read();
console.log("ADDED", JSON.stringify(added));
const relationship = added.rows.find((row) => /Relationship/.test(row.name));
assert.ok(relationship, `строка Relationship: ${JSON.stringify(added.rows)}`);
assert.equal(relationship.qty, 1, "одна новая связь");
assert.equal(added.total, 40, "новая связь = 40");
assert.equal(added.loc, 20, "локализация 20");

// A section whose heading is not recognised and that has gold lines is
// flagged and pays nothing until a kind is picked; picking Relationships pays
// its blocks (owner, 2026-12-05).
const strange = "Одиннадцать Предвестников";
await confirmLore(
  relationships(["Царице", "Тугарине", "Нахиде"]) +
    `<table><tbody><tr><td><h1>${strange}</h1></td></tr></tbody></table>` +
    gold("Алёша о Дотторе:") +
    gold("Алёша о Панталоне:")
);
await page.waitForTimeout(2200);
const flagged = await read();
console.log("FLAGGED", JSON.stringify(flagged));
const key = `ru-ru|Character Archive lore|${strange.toLowerCase()}`;
assert.deepEqual(flagged.flags.map((flag) => flag.key), [key], "раздел помечен");
assert.ok(flagged.flags[0].options.includes("relationships") && flagged.flags[0].options.includes("quests"));
assert.equal(flagged.total, 40, "нераспознанный раздел не оплачивается");
await worker.evaluate((value) => chrome.storage.local.set({ hwgcSectionChoices: { [value]: "relationships" } }), key);
await page.waitForTimeout(1500);
const chosen = await read();
console.log("CHOSEN", JSON.stringify(chosen));
assert.equal(chosen.flags.length, 0, "после выбора не помечен");
assert.equal(chosen.total, 120, "две связи выбранного раздела: +80");

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor character lore OK");
