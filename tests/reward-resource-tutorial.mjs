import assert from "node:assert/strict";
import os from "node:os";
import { articleRead, asAttributes } from "./helpers/node-article.mjs";
import { withPageModules } from "./helpers/page-api.mjs";

const entryId = "900201";

const tutorialTable = `
<table><tbody>
  <tr><th>Шаг</th><th>Описание</th></tr>
  <tr><td><img src="https://example.com/1a.png"><img src="https://example.com/1b.png"></td><td>Настройка параметров фотокамеры.</td></tr>
  <tr><td><img src="https://example.com/2a.png"><img src="https://example.com/2b.png"></td><td>Настройка ракурса и позиции.</td></tr>
  <tr><td><img src="https://example.com/3a.png"><img src="https://example.com/3b.png"></td><td>Фотографирование с камерой.</td></tr>
  <tr><td><img src="https://example.com/4a.png"><img src="https://example.com/4b.png"></td><td>Изменение настроек камеры.</td></tr>
</tbody></table>`;

const pageHtml = `<!doctype html><html><head><title>Фотокамера «Сила стоп-кадра» - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Ресурсы Тейвата / Фотокамера «Сила стоп-кадра»</div>
<main>
  <div class="detail-header-common-describe">Инструмент для создания снимков.</div>
  <div class="genshin-entry-child-page-module" id="13_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Имя: Фотокамера «Сила стоп-кадра». Тип: Инструмент.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="41_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">
      <h3>Обучение</h3>
      ${tutorialTable}
    </div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Фотокамера «Сила стоп-кадра»",
  menu_name: "Ресурсы Тейвата",
  desc: "<p>Инструмент для создания снимков.</p>",
  version: "1",
  modules: [
    {
      id: "13",
      name: "Характеристики",
      components: [
        {
          component_id: "baseInfo",
          data: JSON.stringify({
            list: [
              { key: "Имя:", value: ["<p>Фотокамера «Сила стоп-кадра»</p>"] },
              { key: "Тип:", value: ["<p>Инструмент</p>"] }
            ]
          })
        }
      ]
    }
  ]
};

const result = asAttributes(articleRead({ id: entryId, lang: "ru-ru", html: pageHtml, pageFor: () => withPageModules(apiPage, pageHtml) }));
console.log(JSON.stringify(result, null, 2));

const number = (value) => Number(value) || 0;
const properties = result.modules.find((module) => module.title === "Подробности");
const tutorial = properties?.rows?.find((row) => /Tutorial/i.test(row.name));

assert.ok(tutorial, "не найдена строка Tutorials в модуле Подробности");
// "10/Tutorial": 10 / 10 per table row (owner, 2026-12-05).
assert.equal(tutorial.qty, "4", "обучение: 4 строки таблицы");
assert.equal(number(tutorial.points), 40, "обучение: 4 × 10 = 40");
assert.equal(number(tutorial.loc), 40, "обучение: локализация 4 × 10 = 40");
assert.equal(number(result.totals[0]), 60, "оригинал: Abstract 10 + Attributes 10 + обучение 40");
assert.equal(number(result.totals[1]), 60, "локализация: 10 + 10 + 40");

console.log("resource tutorial OK");
