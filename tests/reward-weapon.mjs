import assert from "node:assert/strict";
import { articleRead } from "./helpers/node-article.mjs";

const translatedEntry = "902001";
const importedEntry = "902002";

const englishMaterials = [
  { ep_id: 757, nickname: "Mora" },
  { ep_id: 11357, nickname: "Measured Pour of the Cellared Spiritual Nectar" },
  { ep_id: 11373, nickname: "Accreted Fragment" }
];
const russianMaterials = [
  { ep_id: 757, nickname: "Мора" },
  { ep_id: 11357, nickname: "Порция выдержанного духовного нектара" },
  { ep_id: 11373, nickname: "Наросший осколок" }
];

const materialCell = (materials) =>
  `<td>${materials
    .map(
      (item) =>
        `<custom-entry name="${item.nickname}" epid="${item.ep_id}" amount="1"></custom-entry>`
    )
    .join(" ")}</td>`;

const ascensionHtml = (materials) => `
  <table><tbody>
    <tr><td>Lv.</td><td>ATK before Ascension</td><td>Materials</td></tr>
    <tr><td>Lv. 20</td><td>110</td>${materialCell(materials)}</tr>
    <tr><td>Lv. 40</td><td>210</td>${materialCell(materials)}</tr>
  </tbody></table>`;

const recommendationsHtml = `
  <table><tbody>
    <tr><td>Character</td><td>Reason</td></tr>
    <tr><td><custom-entry name="Водяница" epid="1001" amount="0"></custom-entry></td><td>Увеличивает HP.</td></tr>
    <tr><td><custom-entry name="Кокоми" epid="1002" amount="0"></custom-entry></td><td>Увеличивает HP и лечение.</td></tr>
  </tbody></table>`;

const bannerHtml = `
  <h3>Молитва «Воплощение божества»</h3>
  <table><tbody>
    <tr><td>Молитва события</td></tr>
  </tbody></table>`;

const pageHtml = (entryId, materials) => `<!doctype html><html lang="ru"><head><title>Ода водоворота</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Weapons / Ода водоворота</div>
  <div class="detail-header-common-describe">Оружие.</div>
  <div class="genshin-entry-child-page-module" id="8_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor">Катализатор.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="9_ascension">
    <div class="entry-common-module-title">Возвысить</div>
    <div class="et-custom-editor">${ascensionHtml(materials)}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="39_customize">
    <div class="entry-common-module-title">Рекомендации по персонажам</div>
    <div class="et-custom-editor">${recommendationsHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10144_customize">
    <div class="entry-common-module-title">Подробности</div>
    <div class="et-custom-editor">${bannerHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10_story">
    <div class="entry-common-module-title">Описание</div>
    <div class="et-custom-editor">История оружия.</div>
  </div>
</main></body></html>`;

const ascensionComponent = (materials) =>
  JSON.stringify({
    list: [
      {
        key: "Lv. 20",
        combatList: [{ key: "", values: ["ATK", "110"] }],
        materials: [
          `$[${materials.map((item) => JSON.stringify(item)).join(",")}]$`
        ]
      }
    ]
  });

const apiPage = (entryId, materials) => ({
  id: entryId,
  name: "Ода водоворота",
  menu_name: "Оружие",
  desc: "<p>Оружие.</p>",
  version: "1",
  modules: [
    {
      id: "8",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "9",
      name: "Возвысить",
      components: [{ component_id: "ascension", data: ascensionComponent(materials) }]
    },
    {
      id: "39",
      name: "Рекомендации по персонажам",
      components: [{ component_id: "customize", data: JSON.stringify({ data: recommendationsHtml }) }]
    },
    {
      id: "10144",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: bannerHtml }) }]
    },
    {
      id: "10",
      name: "Описание",
      components: [{ component_id: "story", data: JSON.stringify({ list: [{ text: "История оружия." }] }) }]
    }
  ]
});

const englishPage = {
  id: "902001",
  name: "Hymn of the Maelstrom",
  menu_name: "Weapons",
  desc: "<p>Weapon.</p>",
  version: "1",
  modules: [
    {
      id: "9",
      name: "Ascend",
      components: [{ component_id: "ascension", data: ascensionComponent(englishMaterials) }]
    }
  ]
};

const pageFor = (id, lang) =>
  lang === "en-us" ? englishPage : apiPage(id, id === importedEntry ? englishMaterials : russianMaterials);
const readReward = async (entryId) =>
  articleRead({
    id: entryId,
    lang: "ru-ru",
    html: pageHtml(entryId, entryId === importedEntry ? englishMaterials : russianMaterials),
    pageFor
  });

const translated = await readReward(translatedEntry);
console.log("WEAPON TRANSLATED", JSON.stringify(translated));
const translatedAscend = translated.rows.find((row) => row.name === "Ascend");
assert.ok(translatedAscend, `Ascend row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(translatedAscend.points, 100, `translated Ascend must cost 100: ${JSON.stringify(translatedAscend)}`);
assert.equal(translatedAscend.loc, 70, `translated Ascend localization must be 70: ${JSON.stringify(translatedAscend)}`);

const recommended = translated.rows.find((row) => row.name === "Recommended Characters");
assert.ok(recommended, `Recommended Characters row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(recommended.qty, 2, `two recommended characters: ${JSON.stringify(recommended)}`);
assert.equal(recommended.points, 100, `2 characters × 50: ${JSON.stringify(recommended)}`);
assert.equal(recommended.loc, 80, `2 characters × 40 localization: ${JSON.stringify(recommended)}`);

const banners = translated.rows.find((row) => row.name === "Banners");
assert.ok(banners, `Banners row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(banners.qty, 1, `one banner table: ${JSON.stringify(banners)}`);
assert.equal(banners.points, 50, `one banner table costs 50: ${JSON.stringify(banners)}`);
assert.equal(banners.loc, 40, `one banner table localization is 40: ${JSON.stringify(banners)}`);

const description = translated.rows.find((row) => row.name === "Story (pushed)");
assert.ok(description, `Description row is missing: ${JSON.stringify(translated.rows)}`);
assert.equal(description.points, 60, `weapon Description costs 60: ${JSON.stringify(description)}`);
assert.equal(description.loc, 60, `weapon Description localization is 60: ${JSON.stringify(description)}`);

const imported = await readReward(importedEntry);
console.log("WEAPON IMPORTED", JSON.stringify(imported));
const importedAscend = imported.rows.find((row) => row.name === "Ascend");
assert.ok(importedAscend, `Imported Ascend row is missing: ${JSON.stringify(imported.rows)}`);
// Untranslated material names are no reason to pay 70: only the writer's
// toggle says the table came from another language (owner, 2026-12-09).
assert.equal(
  importedAscend.points,
  100,
  `Ascend is original (100) unless the toggle is ticked: ${JSON.stringify(importedAscend)}`
);
assert.equal(importedAscend.loc, 70, `imported Ascend localization is 70: ${JSON.stringify(importedAscend)}`);

console.log("weapon rewards OK");
