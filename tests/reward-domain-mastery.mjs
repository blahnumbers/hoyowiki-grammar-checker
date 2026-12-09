import assert from "node:assert/strict";
import os from "node:os";
import { articleRead, asAttributes } from "./helpers/node-article.mjs";
import { withPageModules, baseInfoData, dropMaterialData, textualResearchData } from "./helpers/page-api.mjs";

const entryId = "900003";

const additionalHtml = `
<h3>Особенности испытания</h3>
<p>Особенности этого испытания.</p>
<h3>Аномалия артерий земли</h3>
<p>Описание аномалии.</p>
<h3>Описание испытания</h3>
<p>Как проходит испытание. По механике оно похоже на подземелье благословения, но это подземелье мастерства.</p>`;

const monsterTable = `
<table><tbody>
  <tr><th>Монстр</th><th>Количество</th></tr>
  <tr><td>Хиличурл</td><td>2</td></tr>
  <tr><td>Стрелок</td><td>1</td></tr>
  <tr><td>Маг</td><td>1</td></tr>
  <tr><td>Страж</td><td>1</td></tr>
</tbody></table>`;

const pageHtml = `<!doctype html><html><head><title>Святилище мастерства - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Подземелье / Святилище мастерства</div>
<main>
  <div class="detail-header-common-describe">Подземелье мастерства в Мондштадте.</div>
  <div class="genshin-entry-child-page-module" id="10177_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Тип: Подземелье мастерства. Регион: Мондштадт.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10178_gallery_character">
    <div class="entry-common-module-title">Галерея</div>
    <div class="et-custom-editor">
      <img src="https://example.com/1.png" class="gallery-item">
      <img src="https://example.com/2.png" class="gallery-item">
      <img src="https://example.com/3.png" class="gallery-item">
    </div>
  </div>
  <div class="genshin-entry-child-page-module" id="10181_drop_material">
    <div class="entry-common-module-title">Трофеи</div>
    <div class="et-custom-editor">Награды за прохождение подземелья.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10185_textual_research">
    <div class="entry-common-module-title">Дополнительно</div>
    <div class="et-custom-editor">${additionalHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20001_customize">
    <div class="entry-common-module-title">Испытания</div>
    <div class="et-custom-editor">Пройдите испытание и победите врагов.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20002_customize">
    <div class="entry-common-module-title">Рекомендуемые элементы</div>
    <div class="et-custom-editor">Пиро, Гидро, Электро.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20003_customize">
    <div class="entry-common-module-title">Список монстров</div>
    <div class="et-custom-editor">${monsterTable}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20004_customize">
    <div class="entry-common-module-title">Местоположение</div>
    <div class="et-custom-editor">Мондштадт, Вольфендом.</div>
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
    { id: "10178", name: "Галерея", components: [{ component_id: "gallery_character", data: JSON.stringify({ list: [
      { key: "1", img: "https://example.com/1.png", imgDesc: "" },
      { key: "2", img: "https://example.com/2.png", imgDesc: "" },
      { key: "3", img: "https://example.com/3.png", imgDesc: "" }
    ] }) }] },
    { id: "10181", name: "Трофеи", components: [{ component_id: "drop_material", data: dropMaterialData(["Награды за прохождение подземелья."]) }] },
    { id: "10185", name: "Дополнительно", components: [{ component_id: "textual_research", data: JSON.stringify({ list: [{ title: "a" }, { title: "b" }, { title: "c" }] }) }] }
  ]
};

const result = asAttributes(
  articleRead({ id: entryId, lang: "ru-ru", html: pageHtml, pageFor: () => withPageModules(apiPage, pageHtml) })
);

console.log(JSON.stringify(result, null, 2));

const number = (value) => Number(value) || 0;
const moduleByName = (name) => result.modules.find((module) => module.title === name);
const points = (name) => number(moduleByName(name)?.rows?.[0]?.points);

assert.equal(number(result.totals[0]), 370, "оригинал должен быть 370");
assert.equal(number(result.totals[1]), 240, "локализация должна быть 240");

assert.equal(points("Abstract"), 10, "Abstract должен быть 10");
assert.equal(points("Характеристики"), 10, "Attributes должен быть 10");
assert.equal(points("Галерея"), 30, "Галерея: 3 картинки × 10");
assert.equal(points("Трофеи"), 20, "Трофеи: 20");
assert.equal(points("Дополнительно"), 30, "Дополнительно: 3 записи × 10");
assert.equal(points("Испытания"), 150, "Испытания мастерства: 150, как у подземелья воли");
assert.equal(
  number(moduleByName("Испытания")?.rows?.[0]?.loc),
  80,
  "локализация испытаний мастерства: 80, как у подземелья воли"
);
assert.equal(points("Рекомендуемые элементы"), 20, "Рекомендуемые элементы: 20");
assert.equal(points("Список монстров"), 80, "Список монстров: 4 строки × 20");
assert.equal(points("Местоположение"), 20, "Местоположение: 20");

const monster = moduleByName("Список монстров");
assert.equal(monster?.rows?.[0]?.qty, "4", "список монстров: 4 строки данных без шапки");

console.log("domain mastery rules OK");
