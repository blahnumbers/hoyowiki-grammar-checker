import assert from "node:assert/strict";
import { asAttributes, nodeRoutes, panelRows } from "./helpers/node-article.mjs";

const auditId = "tutorialaudit1";
const entryId = "900202";

const tutorialHtml = (rows) => {
  const body = Array.from({ length: rows })
    .map(
      (_, index) =>
        `<tr><td><img src="https://example.com/${index + 1}a.png"></td><td>Шаг ${index + 1}.</td></tr>`
    )
    .join("");
  return `<h3>Обучение</h3><table><tbody><tr><th>Шаг</th><th>Описание</th></tr>${body}</tbody></table>`;
};

const baseInfo = JSON.stringify({
  list: [
    { key: "Имя:", value: ["<p>Фотокамера «Сила стоп-кадра»</p>"] },
    { key: "Тип:", value: ["<p>Инструмент</p>"] }
  ]
});

function makePage(version, rows) {
  return {
    id: entryId,
    name: "Фотокамера «Сила стоп-кадра»",
    desc: "<p>Инструмент для создания снимков.</p>",
    version,
    menu_name: "Ресурсы Тейвата",
    modules: [
      { id: "13", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfo }] },
      {
        id: "41",
        name: "Подробности",
        components: [{ component_id: "customize", data: JSON.stringify({ data: tutorialHtml(rows) }) }]
      }
    ]
  };
}

const oldPage = makePage("1", 1);
const newPage = makePage("2", 4);

const defaults = (first, add) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(first), max_score: String(first) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(add) }
];
const scores = {
  scores: [
    { module_id: "13", module_name: "Attributes", default_scores: defaults(10, 10) },
    { module_id: "41", module_name: "Properties", default_scores: defaults(50, 500) }
  ]
};

const context = nodeRoutes();

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Сравнение версий обучения.</p><iframe id="auditContentIframe" src="/pc/genshin/entry/${entryId}?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Фотокамера</h1><p>Просмотр статьи внутри аудита.</p></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
  const url = new URL(route.request().url());
  const pathname = url.pathname;
  let payload;
  if (pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: newPage, audit_scores: {} } };
  } else if (pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: oldPage } };
  } else if (pathname.endsWith("/score/default_module_score")) {
    payload = { retcode: 0, message: "OK", data: scores };
  } else {
    payload = { retcode: -1, message: "unexpected" };
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
  });
});

const read = await context.readAudit(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`);
const rows = read.cards.map((card) => ({
  title: card.title,
  score: String(card.points),
  // The panel's section line ends with the section's points.
  sections: card.sections.map((section) => `${section.title} ${section.points}`)
}));
console.log(JSON.stringify(rows, null, 2));

const properties = rows.find((row) => row.title.includes("Подробности"));
assert.ok(properties, "не найден модуль Подробности");
assert.equal(Number(properties.score), 30, "3 добавленные строки обучения × 10 = 30");
assert.ok(
  properties.sections.some((section) => /Обучение/.test(section) && /30$/.test(section.trim())),
  `в разбивке обучения должно быть 30: ${properties.sections.join(" | ")}`
);

console.log("resource tutorial audit OK");
