// Domain articles in the article view, one per domain type.  Every domain
// pays the same for its common modules (Abstract 10, Attributes 10, Gallery
// 3 × 10, Trophies 20); what changes with the type is the Trials rate:
//   Will, Mastery, Forgery 150 / 80;  Blessing, Punishment, Trounce 80 / 40;
//   Special and Quest domains have no Trials section.
// (The moderator audit checks the same rates: reward-domain-audit.mjs.)
import assert from "node:assert/strict";
import { articleRead, asAttributes } from "./helpers/node-article.mjs";
import { withPageModules, baseInfoData, dropMaterialData, textualResearchData } from "./helpers/page-api.mjs";

// ------------------------------------------------------------ page pieces
const challengeNotes = `
<h3>Особенности испытания</h3>
<p>Особенности этого испытания.</p>
<h3>Аномалия артерий земли</h3>
<p>Описание аномалии.</p>
<h3>Описание испытания</h3>
<p>Как проходит испытание.</p>`;

const table = (head, rows) => `
<table><tbody>
  <tr>${head.map((cell) => `<th>${cell}</th>`).join("")}</tr>
  ${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("\n  ")}
</tbody></table>`;

const monsterTable = table(["Монстр", "Количество"], [["Хиличурл", 2], ["Стрелок", 1], ["Маг", 1], ["Страж", 1]]);

const TRIALS = [20001, "Испытания", "Пройдите испытание и победите врагов."];
const RECOMMENDED = [20002, "Рекомендуемые элементы", "Пиро, Гидро, Электро."];
const MONSTERS = [20003, "Список монстров", monsterTable];
const LOCATION = [20004, "Местоположение", "Мондштадт, Вольфендом."];
const CHALLENGE = [TRIALS, RECOMMENDED, MONSTERS, LOCATION];

const gallery = JSON.stringify({
  list: [1, 2, 3].map((key) => ({ key: String(key), img: `https://example.com/${key}.png`, imgDesc: "" }))
});

/**
 * A domain article: the header, Attributes, Gallery (3 pictures), Trophies,
 * Additional Information, then the free-form sections ([id, title, html]).
 * additional: the Additional module's page HTML and API data.
 */
function domainArticle({ id, name, type, attributes, additional, sections }) {
  const describe = `${type} в Мондштадте.`;
  const module = (moduleId, title, html) => `
  <div class="genshin-entry-child-page-module" id="${moduleId}">
    <div class="entry-common-module-title">${title}</div>
    <div class="et-custom-editor">${html}</div>
  </div>`;
  const html = `<!doctype html><html><head><title>${name} - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Подземелье / ${name}</div>
<main>
  <div class="detail-header-common-describe">${describe}</div>${module(
    "10177_baseInfo",
    "Характеристики",
    attributes.map(([key, value]) => `${key} ${value}.`).join(" ")
  )}${module(
    "10178_gallery_character",
    "Галерея",
    [1, 2, 3].map((key) => `<img src="https://example.com/${key}.png" class="gallery-item">`).join("\n      ")
  )}${module("10181_drop_material", "Трофеи", "Награды за прохождение подземелья.")}${module(
    "10185_textual_research",
    "Дополнительно",
    additional.html
  )}${sections.map(([moduleId, title, body]) => module(`${moduleId}_customize`, title, body)).join("")}
</main>
</body></html>`;
  const page = {
    id,
    name,
    menu_name: "Подземелье",
    desc: `<p>${describe}</p>`,
    version: "1",
    modules: [
      { id: "10177", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfoData(attributes) }] },
      { id: "10178", name: "Галерея", components: [{ component_id: "gallery_character", data: gallery }] },
      { id: "10181", name: "Трофеи", components: [{ component_id: "drop_material", data: dropMaterialData(["Награды за прохождение подземелья."]) }] },
      { id: "10185", name: "Дополнительно", components: [{ component_id: "textual_research", data: additional.data }] }
    ]
  };
  return { id, html, page };
}

const oneRecord = (html) => ({ html, data: textualResearchData([["Дополнительно", html]]) });
const inMondstadt = (type) => [["Тип:", type], ["Регион:", "Мондштадт"]];

// ------------------------------------------------------------ the cases
// rows: module title -> points, or { points, qty, loc }.
const COMMON = { Abstract: 10, "Характеристики": 10, "Галерея": 30, "Трофеи": 20 };

const challengeDomain = (id, name, type, trials) => ({
  article: { id, name, type, attributes: inMondstadt(type), additional: oneRecord(challengeNotes), sections: CHALLENGE },
  totals: trials.points === 150 ? [350, 220] : [280, 180],
  rows: {
    // Three sub-headings in one record: 10 for the module.
    "Дополнительно": 10,
    "Испытания": trials,
    "Рекомендуемые элементы": 20,
    "Список монстров": { points: 80, qty: "4" }, // 4 data rows × 20, the head row is not one
    "Местоположение": 20
  }
});

const cases = {
  will: challengeDomain("900001", "Сад Сесилии", "Подземелье воли", { points: 150, loc: 80 }),
  blessing: challengeDomain("900002", "Сад благословения", "Подземелье благословения", { points: 80, loc: 40 }),
  punishment: challengeDomain("900004", "Остров Наруками", "Подземелье наказания", { points: 80, loc: 40 }),
  trounce: challengeDomain("900007", "Арена ужаса", "Trounce Domain", { points: 80, loc: 40 }),
  forgery: challengeDomain("900008", "Кузня", "Domain of Forgery", { points: 150, loc: 80 }),
  // The text mentions a blessing domain: the type comes from Attributes.
  // Three Additional Information records: 3 × 10.
  mastery: {
    article: {
      id: "900003",
      name: "Святилище мастерства",
      type: "Подземелье мастерства",
      attributes: inMondstadt("Подземелье мастерства"),
      additional: {
        html: challengeNotes.replace(
          "Как проходит испытание.",
          "Как проходит испытание. По механике оно похоже на подземелье благословения, но это подземелье мастерства."
        ),
        data: JSON.stringify({ list: [{ title: "a" }, { title: "b" }, { title: "c" }] })
      },
      sections: CHALLENGE
    },
    totals: [370, 240],
    rows: {
      "Дополнительно": 30,
      "Испытания": { points: 150, loc: 80 },
      "Рекомендуемые элементы": 20,
      "Список монстров": 80,
      "Местоположение": 20
    }
  },
  // No Trials: rewards in Details (20 / 10 per row, confirmed 2026-12-04)
  // and a recommended-elements table (20 per row).
  special: {
    article: {
      id: "900005",
      name: "Храм Сокола",
      type: "Особое подземелье",
      attributes: inMondstadt("Особое подземелье"),
      additional: oneRecord("<h3>Особенности испытания</h3><p>Особенности.</p>"),
      sections: [
        [10179, "Подробности", `<h3>Награды</h3>${table(["Награда", "Количество"], [["Камень Истока", 20], ["Мора", 1000], ["Опыт", 100], ["Артефакт", 1], ["Материал", 2]])}`],
        [20002, "Рекомендуемые элементы", table(["Элемент", "Роль"], [["Пиро", "Урон"], ["Гидро", "Реакции"], ["Электро", "Контроль"], ["Крио", "Заморозка"]])],
        MONSTERS,
        LOCATION
      ]
    },
    totals: [360, null],
    rows: {
      "Дополнительно": 10,
      "Подробности": { points: 100, qty: "5", loc: 50 },
      "Рекомендуемые элементы": 80,
      "Список монстров": 80,
      "Местоположение": 20
    }
  },
  // A story domain: trial characters instead of a challenge.
  quest: {
    article: {
      id: "900006",
      name: "Храм Волка",
      type: "Сюжетное подземелье",
      attributes: [["Тип:", "Сюжетное подземелье"], ["Задание:", "Полоса препятствий"]],
      additional: oneRecord("Сведения о прохождении."),
      sections: [RECOMMENDED, [20005, "Пробные персонажи", "Путешественник, Эмбер, Кэйа."]]
    },
    totals: [120, 100],
    rows: { "Дополнительно": 10, "Рекомендуемые элементы": 20, "Пробные персонажи": 20 }
  }
};

// ------------------------------------------------------------ checks
const number = (value) => Number(value) || 0;
const failures = [];

for (const [name, item] of Object.entries(cases)) {
  const { id, html, page } = domainArticle(item.article);
  const result = asAttributes(articleRead({ id, lang: "ru-ru", html, pageFor: () => withPageModules(page, html) }));
  const check = (actual, expected, what) => {
    if (expected != null && actual !== expected) failures.push(`${name}: ${what}: ${actual}, expected ${expected}`);
  };
  check(number(result.totals[0]), item.totals[0], "original total");
  check(number(result.totals[1]), item.totals[1], "localization total");
  for (const [title, expected] of Object.entries({ ...COMMON, ...item.rows })) {
    const row = result.modules.find((module) => module.title === title)?.rows?.[0];
    if (!row) {
      failures.push(`${name}: no row for ${title}`);
      continue;
    }
    const want = typeof expected === "number" ? { points: expected } : expected;
    check(number(row.points), want.points, `${title} points`);
    check(row.qty, want.qty, `${title} quantity`);
    check(want.loc == null ? null : number(row.loc), want.loc, `${title} localization`);
  }
  if (!failures.some((line) => line.startsWith(`${name}:`))) console.log(`${name}: OK`);
}

assert.deepEqual(failures, [], `\n${failures.join("\n")}`);
console.log("domain rules OK");
