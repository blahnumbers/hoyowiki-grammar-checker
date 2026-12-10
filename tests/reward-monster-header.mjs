import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { articleRead, asAttributes } from "./helpers/node-article.mjs";
import { withPageModules, baseInfoData } from "./helpers/page-api.mjs";

const entryId = "900903";

const dataRows = (first) => `
  <tr><td>${first}</td><td>38</td></tr>
  <tr><td>Большой хиличурл</td><td>38</td></tr>
  <tr><td>Пиро стрелок</td><td>54</td></tr>
  <tr><td>Митачурл</td><td>71</td></tr>`;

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
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">
      <table><tbody>${dataRows("Пиро хиличурл")}</tbody></table>
    </div>
  </div>
  <div class="genshin-entry-child-page-module" id="20002_customize">
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">
      <table><tbody>
        <tr><td>Монстр</td><td>Уровень</td></tr>
        ${dataRows("Крио хиличурл")}
      </tbody></table>
    </div>
  </div>
  <div class="genshin-entry-child-page-module" id="20003_customize">
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">
      <table><tbody>
        <tr>
          <td><p><strong><span>Монстр</span></strong></p></td>
          <td><p><strong><span>Уровень</span></strong></p></td>
        </tr>
        <tr><td><p><div class="custom-entry-wrapper">Пиро хиличурл</div></p></td><td><p>38</p></td></tr>
        <tr><td><p><div class="custom-entry-wrapper">Большой хиличурл</div></p></td><td><p>38</p></td></tr>
        <tr><td><p><div class="custom-entry-wrapper">Пиро стрелок</div></p></td><td><p>54</p></td></tr>
        <tr><td><p><div class="custom-entry-wrapper">Митачурл</div></p></td><td><p>71</p></td></tr>
      </tbody></table>
    </div>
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
    { id: "10177", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfoData([["Тип:", "Подземелье мастерства"], ["Регион:", "Мондштадт"]]) }] },
    // 20001 and 20002 as on the page (withPageModules); 20003 with the
    // entries as the API stores them (the page shows them rendered).
    {
      id: "20003",
      name: "Список монстров",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({
            data:
              "<table><tbody><tr><td><p><strong><span>Монстр</span></strong></p></td><td><p><strong><span>Уровень</span></strong></p></td></tr>" +
              [["Пиро хиличурл", 38], ["Большой хиличурл", 38], ["Пиро стрелок", 54], ["Митачурл", 71]]
                .map(([name, level], index) => `<tr><td><p><custom-entry name="${name}" epid="${index + 1}" amount="0"></custom-entry></p></td><td><p>${level}</p></td></tr>`)
                .join("") +
              "</tbody></table>"
          })
        }
      ]
    }
  ]
};

const result = asAttributes(articleRead({ id: entryId, lang: "ru-ru", html: pageHtml, pageFor: () => withPageModules(apiPage, pageHtml) })).modules;
console.log(JSON.stringify(result, null, 2));

const number = (value) => Number(value) || 0;
const monsters = result.filter((module) => /Список монстров/i.test(module.title));
assert.equal(monsters.length, 3, `ожидались три модуля монстров: ${JSON.stringify(result)}`);
for (const module of monsters) {
  const row = module.rows.find((item) => /Monster List/i.test(item.name));
  assert.ok(row, `нет строки Monster List: ${JSON.stringify(module)}`);
  assert.equal(number(row.qty), 4, `должно быть 4 строки данных: ${row.qty}`);
  assert.equal(number(row.points), 80, `4 строки × 20 = 80, получено ${row.points}`);
}

console.log("monster header OK");
