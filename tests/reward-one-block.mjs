// Sections paid as one block, 20 / 10, however many tables or rows they
// hold: a shop on a Score Theme or Thespian Trick page, the Details of a
// Construct Appearance, the Related Items of a Namecard.
import assert from "node:assert/strict";
import { articleRead, panelRows } from "./helpers/node-article.mjs";

const table = (head, rows) => `
  <table><tbody>
    <tr>${head.map((cell) => `<td>${cell}</td>`).join("")}</tr>
    ${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("\n    ")}
  </tbody></table>`;

const entry = (name, epid) => `<custom-entry name="${name}" epid="${epid}" amount="0"></custom-entry>`;

/**
 * An article of three modules: Attributes, Gallery (one picture) and the
 * free-form section under test.  english: the en-us page's names, for a
 * page in another language.
 */
function article({ id, lang, name, category, ids, titles, section, english }) {
  const [attributesId, galleryId, sectionId] = ids;
  const [attributes, gallery, sectionTitle] = titles;
  const module = (moduleId, title, body) => `
  <div class="genshin-entry-child-page-module" id="${moduleId}">
    <div class="entry-common-module-title">${title}</div>
    <div class="et-custom-editor">${body}</div>
  </div>`;
  const html = `<!doctype html><html lang="${lang.slice(0, 2)}"><head><title>${name}</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">${lang === "en-us" ? "Home" : "Главная"} / ${category} / ${name}</div>
  <div class="detail-header-common-describe">${category}.</div>${module(`${attributesId}_baseInfo`, attributes, `${category}.`)}${module(
    `${galleryId}_gallery_character`,
    gallery,
    `<img src="https://example.com/${id}.png">`
  )}${module(`${sectionId}_customize`, sectionTitle, section)}
</main></body></html>`;
  const page = {
    id,
    name,
    menu_name: category,
    desc: `<p>${category}.</p>`,
    version: "1",
    modules: [
      { id: attributesId, name: attributes, components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }] },
      {
        id: galleryId,
        name: gallery,
        components: [
          { component_id: "gallery_character", data: JSON.stringify({ list: [{ key: "A", img: `https://example.com/${id}.png`, imgDesc: "" }] }) }
        ]
      },
      { id: sectionId, name: sectionTitle, components: [{ component_id: "customize", data: JSON.stringify({ data: section }) }] }
    ]
  };
  const englishPage = english
    ? {
        id,
        name: english.name,
        menu_name: english.category,
        desc: `<p>${english.category}.</p>`,
        version: "1",
        modules: ids.map((moduleId, index) => ({ id: moduleId, name: english.titles[index], components: [] }))
      }
    : page;
  return { id, lang, html, pageFor: (_id, code) => (code === "en-us" ? englishPage : page) };
}

const cases = [
  {
    what: "Score Theme purchase, two tables",
    row: "Shop",
    article: article({
      id: "902801",
      lang: "ru-ru",
      name: "Загадочная белая звезда",
      category: "Тема партитуры",
      ids: ["10148", "10149", "10150"],
      titles: ["Характеристики", "Галерея", "Подробности"],
      section: `
  <h3>Покупка в</h3>${table(["Товар", "Стоимость"], [["Загадочная белая звезда", "600 Монеты репертуара"]])}${table(
        ["Товар", "Стоимость"],
        [["Другая тема", "600 Монеты репертуара"]]
      )}`,
      english: { name: "Mysterious White Star", category: "Score Theme", titles: ["Attributes", "Gallery", "Properties"] }
    })
  },
  {
    what: "Thespian Tricks shop, two tables",
    row: "Shop",
    article: article({
      id: "902701",
      lang: "en-us",
      name: "Chore Time",
      category: "Thespian Tricks",
      ids: ["10107", "10108", "10110"],
      titles: ["Attributes", "Gallery", "Properties"],
      section: `
  <h3>Thespian Tricks ()</h3>${table(["Item", "Cost"], [["Chore Time", "Toy Medals"]])}${table(["Item", "Cost"], [["Another trick", "Toy Medals"]])}`
    })
  },
  {
    what: "Construct Appearance details, two tables",
    row: "Shop",
    article: article({
      id: "902901",
      lang: "en-us",
      name: "Construct Appearance: The Tides",
      category: "Prime Ice Construct Appearance",
      ids: ["10166", "10167", "10168"],
      titles: ["Attributes", "Gallery", "Details"],
      section: `${table(["Level", "Reward"], [["5", "50 Primogems and the appearance"]])}${table(["Level", "Reward"], [["6", "Decoration"]])}`
    })
  },
  {
    what: "Namecard related items, three rows",
    row: "Related Items",
    article: article({
      id: "902501",
      lang: "ru-ru",
      name: "Боевой пропуск: Священный дух",
      category: "Именные карты",
      ids: ["10016", "10017", "10020"],
      titles: ["Характеристики", "Галерея", "Подробности"],
      section: `
  <h3>Связанные предметы</h3>
  <table><tbody>
    <tr><td>${entry("Жемчужный хор", 3001)}</td></tr>
    <tr><td>${entry("Священный дух", 3002)}</td></tr>
    <tr><td>${entry("Боевой пропуск", 3003)}</td></tr>
  </tbody></table>`,
      english: { name: "Travel Notes: Sacred Spirit", category: "Namecard", titles: ["Attributes", "Gallery", "Properties"] }
    })
  }
];

const failures = [];
for (const item of cases) {
  const result = panelRows(articleRead(item.article));
  const row = result.rows.find((candidate) => candidate.name === item.row);
  const got = row ? { qty: row.qty, points: row.points, loc: row.loc } : null;
  const want = { qty: "1", points: 20, loc: 10 };
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    failures.push(`${item.what}: ${item.row} ${JSON.stringify(got)}, expected ${JSON.stringify(want)}; rows ${JSON.stringify(result.rows)}`);
  } else {
    console.log(`${item.what}: OK`);
  }
}

assert.deepEqual(failures, [], `\n${failures.join("\n")}`);
console.log("one-block sections OK");
