// Nations / Affiliations / Definitions Properties in the editor, from the real
// markup of 6998 (Повелители Ночного Ветра, RU): the same rows as the article
// view (owner, 2026-12-06: 30 / 20 per relationship row, 20 / 10 per other
// table row).
// - confirming without a change pays 0;
// - a new member row in "Известные члены" pays 30 / 20;
// - a new section with a two-row table pays 40 / 20;
// - a two-column table with cards on the right ("4★ || cards", as the editor
//   renders them: icon and name) is not a relationship table: 20 / 10 per row.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension } from "./helpers/extension.mjs";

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

// The editor's card: a wrapper with an icon and the name as text.
const editorCard = (name) =>
  `<div data-node-view-wrapper="" class="custom-entry-wrapper" contenteditable="false"><div class="et-mce"><article class="common-game-icon genshin pc"><img src="https://example.com/${name}.png"><span>${name}</span></article></div></div>`;
const starsSection =
  "<h3>Персонажи</h3><table><tbody>" +
  `<tr><td><p>4★</p></td><td><p>${editorCard("Чикиа")}${editorCard("Оророн")}</p></td></tr>` +
  `<tr><td><p>5★</p></td><td><p>${editorCard("Ситлали")}</p></td></tr>` +
  "</tbody></table>";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">География / Группы</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="80_customize">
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

const { context } = await launchExtension({
  name: "editor-geography",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) => {
  const lang = new URL(route.request().url()).searchParams.get("lang") || "ru-ru";
  const data = fixture.apis[lang]?.data || fixture.apis["ru-ru"].data;
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ retcode: 0, message: "OK", data }) });
});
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(2600);
await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']")?.click());
await page.waitForTimeout(1800);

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
  await page.evaluate((value) => {
    document.querySelector("[id='80_customize'] .ed-module-btn-edit")?.click();
    document.querySelector("#props").innerHTML = value;
    document.querySelector("[id='80_customize'] .ed-module-btn .et-button[level='1']").click();
  }, html);
  await page.waitForTimeout(2200);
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
