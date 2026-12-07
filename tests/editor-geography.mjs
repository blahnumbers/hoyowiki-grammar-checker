// Nations / Affiliations / Definitions Properties in the editor, from the real
// markup of 6998 (Повелители Ночного Ветра, RU): the same rows as the article
// view (owner, 2026-12-06: 30 / 20 per relationship row, 20 / 10 per other
// table row).
// - confirming without a change pays 0;
// - a new member row in "Известные члены" pays 30 / 20;
// - a new section with a two-row table pays 40 / 20;
// - a two-column table with cards on the right ("4★ || cards", as the API
//   stores them) is not a relationship table: 20 / 10 per row.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "golden", "fixtures", "6998-ru-ru.json"), "utf8"));
const apiPage = fixture.apis["ru-ru"].data.page;
const entryId = String(apiPage.id);
const propsModule = apiPage.modules.find((module) => String(module.id) === "80");
const props = propsModule.components.map((component) => JSON.parse(component.data || "{}").data || "").join("");
assert.ok(props.includes("Известные члены"), "fixture has the members section");

const memberRow =
  '<tr><td><p><strong>Новый член</strong></p></td><td><p>Охотник племени, который выслеживает иктомизавров.</p></td></tr>';
const withMember = props.replace(/(Известные члены[\s\S]*?<tbody>)/, `$1${memberRow}`);
assert.notEqual(withMember, props, "member row inserted");
const newSection =
  "<h3>Связанные места</h3><table><tbody>" +
  '<tr><td><p><custom-entry name="Кряж" displaystyle="card"></custom-entry></p></td></tr>' +
  '<tr><td><p><custom-entry name="Озеро" displaystyle="card"></custom-entry></p></td></tr>' +
  "</tbody></table>";

const card = (name) => `<custom-entry name="${name}" displaystyle="card"></custom-entry>`;
const starsSection =
  "<h3>Персонажи</h3><table><tbody>" +
  `<tr><td><p>4★</p></td><td><p>${card("Чикиа")}${card("Оророн")}</p></td></tr>` +
  `<tr><td><p>5★</p></td><td><p>${card("Ситлали")}</p></td></tr>` +
  "</tbody></table>";

const { context } = await launchExtension({
  name: "editor-geography",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, {
  draft: () => apiPage,
  published: (id, lang) => (fixture.apis[lang] || fixture.apis["ru-ru"]).data.page
});
const { page, errors: pageErrors } = await openEditor(context, entryId);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: Number(root.querySelector(".hwgc-rw-total.orig")?.getAttribute("data-rw-min")) || 0,
      loc: Number(root.querySelector(".hwgc-rw-total.loc")?.getAttribute("data-rw-min")) || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: Number(row.getAttribute("data-rw-min")) || 0
      }))
    };
  });
const confirm = async (html) => {
  await setModuleHtml(page, "80", html);
  return read();
};

assert.equal((await read()).total, 0, "до правки 0");

const same = await confirm(props);
console.log("SAME", JSON.stringify(same));
assert.equal(same.total, 0, `без изменений 0: ${JSON.stringify(same.rows)}`);

const member = await confirm(withMember);
console.log("MEMBER", JSON.stringify(member));
assert.equal(member.total, 30, `новый член 30: ${JSON.stringify(member.rows)}`);
assert.equal(member.loc, 20);

const section = await confirm(withMember + newSection);
console.log("SECTION", JSON.stringify(section));
assert.equal(section.total, 70, `плюс раздел из двух строк 40: ${JSON.stringify(section.rows)}`);
assert.equal(section.loc, 40);

const stars = await confirm(withMember + newSection + starsSection);
console.log("STARS", JSON.stringify(stars));
assert.equal(stars.total, 110, `карточки справа — не связи, 2 × 20: ${JSON.stringify(stars.rows)}`);
assert.equal(stars.loc, 60);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor geography OK");
