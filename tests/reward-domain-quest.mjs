import assert from "node:assert/strict";
import os from "node:os";
import { articleRead, asAttributes } from "./helpers/node-article.mjs";
import { withPageModules, baseInfoData, dropMaterialData, textualResearchData } from "./helpers/page-api.mjs";

const entryId = "900006";

const pageHtml = `<!doctype html><html><head><title>Храм Волка - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Подземелье / Храм Волка</div>
<main>
  <div class="detail-header-common-describe">Сюжетное подземелье в Мондштадте.</div>
  <div class="genshin-entry-child-page-module" id="10177_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Тип: Сюжетное подземелье. Регион: Мондштадт.</div>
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
    <div class="et-custom-editor">Сведения о прохождении.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20002_customize">
    <div class="entry-common-module-title">Рекомендуемые элементы</div>
    <div class="et-custom-editor">Пиро, Гидро, Электро.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="20005_customize">
    <div class="entry-common-module-title">Пробные персонажи</div>
    <div class="et-custom-editor">Путешественник, Эмбер, Кэйа.</div>
  </div>
</main>
</body></html>`;

const gallery = JSON.stringify({
  list: [
    { key: "1", img: "https://example.com/1.png", imgDesc: "" },
    { key: "2", img: "https://example.com/2.png", imgDesc: "" },
    { key: "3", img: "https://example.com/3.png", imgDesc: "" }
  ]
});
const apiPage = {
  id: entryId,
  name: "Храм Волка",
  menu_name: "Подземелье",
  desc: "<p>Сюжетное подземелье в Мондштадте.</p>",
  version: "1",
  modules: [
    {
      id: "10177",
      name: "Характеристики",
      components: [
        {
          component_id: "baseInfo",
          data: JSON.stringify({
            list: [
              { key: "Тип:", value: ["<p>Сюжетное подземелье</p>"] },
              { key: "Задание:", value: ["<p>Полоса препятствий</p>"] }
            ]
          })
        }
      ]
    },
    { id: "10178", name: "Галерея", components: [{ component_id: "gallery_character", data: gallery }] },
    { id: "10181", name: "Трофеи", components: [{ component_id: "drop_material", data: dropMaterialData(["Награды за прохождение подземелья."]) }] },
    { id: "10185", name: "Дополнительно", components: [{ component_id: "textual_research", data: textualResearchData([["Дополнительно", "Сведения о прохождении."]]) }] }
  ]
};

const result = asAttributes(
  articleRead({ id: entryId, lang: "ru-ru", html: pageHtml, pageFor: () => withPageModules(apiPage, pageHtml) })
);

console.log(JSON.stringify(result, null, 2));

const number = (value) => Number(value) || 0;
const moduleByName = (name) => result.modules.find((module) => module.title === name);
const points = (name) => number(moduleByName(name)?.rows?.[0]?.points);

assert.equal(number(result.totals[0]), 120, "оригинал должен быть 120");
assert.equal(number(result.totals[1]), 100, "локализация должна быть 100");

assert.equal(points("Abstract"), 10, "Abstract должен быть 10");
assert.equal(points("Характеристики"), 10, "Attributes должен быть 10");
assert.equal(points("Галерея"), 30, "Галерея: 3 картинки × 10");
assert.equal(points("Трофеи"), 20, "Трофеи: 20");
assert.equal(points("Дополнительно"), 10, "Дополнительно: 10 за модуль");
assert.equal(points("Рекомендуемые элементы"), 20, "Рекомендуемые элементы: 20");
assert.equal(points("Пробные персонажи"), 20, "Пробные персонажи: 20");

console.log("domain quest rules OK");
