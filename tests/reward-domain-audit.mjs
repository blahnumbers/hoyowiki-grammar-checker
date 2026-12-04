import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "900010";

const baseInfo = (type) =>
  JSON.stringify({
    list: [
      { key: "Тип:", value: [`<p>${type}</p>`], id: "baseInfo-type" },
      { key: "Регион:", value: ["<p>Мондштадт</p>"], id: "baseInfo-region" }
    ]
  });

const trials = (text) => JSON.stringify({ data: `<p>${text}</p>` });

function makePage(type, version, trialsText, extraModules = []) {
  return {
    id: entryId,
    name: "Сад благословения",
    desc: "",
    version,
    menu_name: "Подземелье",
    modules: [
      { id: "10177", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfo(type) }] },
      { id: "20001", name: "Испытания", components: [{ component_id: "customize", data: trials(trialsText) }] },
      ...extraModules
    ]
  };
}

const cases = {
  blessaudit1: {
    oldPage: makePage("Подземелье благословения", "1", ""),
    newPage: makePage("Подземелье благословения", "2", "Победите всех врагов на арене."),
    expected: 80,
    loc: 40
  },
  willaudit1: {
    oldPage: makePage("Подземелье воли", "1", ""),
    newPage: makePage("Подземелье воли", "2", "Победите всех врагов на арене."),
    expected: 150,
    loc: 80
  },
  masteryaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", ""),
    newPage: makePage("Подземелье мастерства", "2", "Победите всех врагов на арене."),
    expected: 150,
    loc: 80
  },
  punishmentaudit1: {
    oldPage: makePage("Подземелье наказания", "1", ""),
    newPage: makePage("Подземелье наказания", "2", "Победите всех врагов на арене."),
    expected: 80,
    loc: 40
  },
  trounceaudit1: {
    oldPage: makePage("Trounce Domain", "1", ""),
    newPage: makePage("Trounce Domain", "2", "Победите всех врагов на арене."),
    expected: 80,
    loc: 40
  },
  forgeryaudit1: {
    oldPage: makePage("Domain of Forgery", "1", ""),
    newPage: makePage("Domain of Forgery", "2", "Победите всех врагов на арене."),
    expected: 150,
    loc: 80
  },
  specialaudit1: {
    oldPage: makePage("Особое подземелье", "1", ""),
    newPage: makePage("Особое подземелье", "2", "Победите всех врагов на арене."),
    expected: 10 // Trials have no rate in this type: base edit reward (owner, 2026-12-05)
  },
  questaudit1: {
    oldPage: makePage("Сюжетное подземелье", "1", ""),
    newPage: makePage("Сюжетное подземелье", "2", "Победите всех врагов на арене."),
    expected: 10 // Trials have no rate in this type: base edit reward (owner, 2026-12-05)
  },
  questcharsaudit1: {
    oldPage: makePage("Сюжетное подземелье", "1", "", [
      { id: "20005", name: "Пробные персонажи", components: [{ component_id: "customize", data: trials("") }] }
    ]),
    newPage: makePage("Сюжетное подземелье", "2", "", [
      { id: "20005", name: "Пробные персонажи", components: [{ component_id: "customize", data: trials("Путешественник, Эмбер, Кэйа.") }] }
    ]),
    target: "Пробные персонажи",
    expected: 20,
    loc: 10
  },
  lootaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", "", [
      { id: "20002", name: "Трофеи", components: [{ component_id: "customize", data: trials("") }] }
    ]),
    newPage: makePage("Подземелье мастерства", "2", "", [
      { id: "20002", name: "Трофеи", components: [{ component_id: "customize", data: trials("Новые трофеи подземелья.") }] }
    ]),
    target: "Трофеи",
    expected: 20,
    loc: 20
  },
  blanksaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", "", [
      { id: "20006", name: "Blank", components: [{ component_id: "customize", data: trials("") }] }
    ]),
    newPage: makePage("Подземелье мастерства", "2", "", [
      { id: "20006", name: "Blank", components: [{ component_id: "customize", data: trials("Новый текст пустого модуля.") }] }
    ]),
    target: "Blank",
    expected: 10,
    type: "AddNewContent"
  },
  additionalaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", "", [
      {
        id: "10185",
        name: "Дополнительно",
        components: [
          { component_id: "textual_research", data: JSON.stringify({ list: [] }) }
        ]
      }
    ]),
    newPage: makePage("Подземелье мастерства", "2", "", [
      {
        id: "10185",
        name: "Дополнительно",
        components: [
          {
            component_id: "textual_research",
            data: JSON.stringify({ list: [{ title: "a" }, { title: "b" }, { title: "c" }] })
          }
        ]
      }
    ]),
    target: "Дополнительно",
    expected: 30,
    loc: 30,
    type: "AddNewContent"
  },
  tableaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", "", [
      {
        id: "20007",
        name: "Подробности",
        components: [
          {
            component_id: "customize",
            data: JSON.stringify({ data: "<p>Старый текст.</p>" })
          }
        ]
      }
    ]),
    newPage: makePage("Подземелье мастерства", "2", "", [
      {
        id: "20007",
        name: "Подробности",
        components: [
          {
            component_id: "customize",
            data: JSON.stringify({
              data:
                '<p>Новый текст.</p><table><colgroup><col style="width: 249px;"><col><col><col></colgroup><tbody><tr><td>a</td><td>b</td><td>c</td><td>d</td></tr><tr><td>e</td><td>f</td><td>g</td><td>h</td></tr></tbody></table>'
            })
          }
        ]
      }
    ]),
    target: "Подробности",
    expected: 40,
    loc: 20,
    type: "AddNewContent",
    warning: /Ширина колонок изменена/
  },
  sectionsaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", "", [
      { id: "20004", name: "Подробности", components: [{ component_id: "customize", data: trials("") }] }
    ]),
    newPage: makePage("Подземелье мастерства", "2", "", [
      {
        id: "20004",
        name: "Подробности",
        components: [
          {
            component_id: "customize",
            data: trials(
              `<h3>Испытания</h3><p>Победите врагов.</p><h3>Рекомендуемые элементы</h3><p>Пиро, Гидро.</p><h3>Список монстров</h3><table><tbody><tr><th>Монстр</th><th>Уровень</th></tr><tr><td>Пиро хиличурл</td><td>38</td></tr><tr><td>Большой хиличурл</td><td>38</td></tr><tr><td>Пиро стрелок</td><td>54</td></tr><tr><td>Митачурл</td><td>71</td></tr></tbody></table><h3>Местоположение</h3><p>Мондштадт.</p>`
            )
          }
        ]
      }
    ]),
    target: "Подробности",
    expected: 270,
    loc: 140,
    total: 270,
    totalLoc: 140,
    type: "AddNewContent"
  },
  // Rows added to an existing table: only the new rows are paid (the audit
  // used to pay every row of the section, unlike the editor).
  monstersaddaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", "", [
      {
        id: "20004",
        name: "Подробности",
        components: [
          {
            component_id: "customize",
            data: trials(
              `<h3>Список монстров</h3><table><tbody><tr><th>Монстр</th><th>Уровень</th></tr><tr><td>Пиро хиличурл</td><td>38</td></tr><tr><td>Митачурл</td><td>71</td></tr></tbody></table>`
            )
          }
        ]
      }
    ]),
    newPage: makePage("Подземелье мастерства", "2", "", [
      {
        id: "20004",
        name: "Подробности",
        components: [
          {
            component_id: "customize",
            data: trials(
              `<h3>Список монстров</h3><table><tbody><tr><th>Монстр</th><th>Уровень</th></tr><tr><td>Пиро хиличурл</td><td>38</td></tr><tr><td>Митачурл</td><td>71</td></tr><tr><td>Большой хиличурл</td><td>38</td></tr><tr><td>Пиро стрелок</td><td>54</td></tr></tbody></table>`
            )
          }
        ]
      }
    ]),
    target: "Подробности",
    expected: 40,
    loc: 20
  },
  propertiesaudit1: {
    oldPage: makePage("Подземелье мастерства", "1", "", [
      { id: "20003", name: "Подробности", components: [{ component_id: "customize", data: trials("") }] }
    ]),
    newPage: makePage("Подземелье мастерства", "2", "", [
      {
        id: "20003",
        name: "Подробности",
        components: [
          {
            component_id: "customize",
            data: trials(
              `<h3>Награды</h3><table><tbody><tr><th>Награда</th><th>Количество</th></tr><tr><td>Книга</td><td>3</td></tr><tr><td>Мора</td><td>1000</td></tr></tbody></table>`
            )
          }
        ]
      }
    ]),
    target: "Подробности",
    expected: 40,
    loc: 20,
    type: "AddNewContent"
  }
};

const defaults = (first, add) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(first), max_score: String(first) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(add) }
];
const scores = {
  scores: [
    { module_id: "10177", module_name: "Attributes", default_scores: defaults(10, 10) },
    { module_id: "20001", module_name: "Trials", default_scores: defaults(0, 200) },
    { module_id: "20005", module_name: "Trial Characters", default_scores: defaults(0, 100) },
    { module_id: "20006", module_name: "Blank", default_scores: defaults(10, 100) },
    { module_id: "20007", module_name: "Properties", default_scores: defaults(0, 400) },
    { module_id: "10185", module_name: "Additional Information", default_scores: defaults(0, 100) },
    { module_id: "20002", module_name: "Loot", default_scores: defaults(0, 100) },
    { module_id: "20003", module_name: "Properties", default_scores: defaults(0, 200) },
    { module_id: "20004", module_name: "Properties", default_scores: defaults(0, 400) }
  ]
};

const { context, worker } = await launchExtension({
  name: "domain-audit",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Сравнение версий подземелья.</p><iframe id="auditContentIframe" src="/pc/genshin/entry/${entryId}?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Сад благословения</h1><p>Просмотр статьи внутри аудита.</p></main></body></html>`
  })
);
let currentAuditId = "";
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
  const url = new URL(route.request().url());
  const pathname = url.pathname;
  const auditId = url.searchParams.get("audit_content_id") || "";
  if (auditId) currentAuditId = auditId;
  const item = cases[auditId] || cases[currentAuditId];
  let payload;
  if (pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: item.newPage, audit_scores: {} } };
  } else if (pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: item.oldPage } };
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

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

async function readAudit(auditId) {
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForFunction(
    () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
    { timeout: 30000 }
  );
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      rows: [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => ({
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        score:
          card.querySelector(".hwgc-rw-audit-controls .hwgc-rw-points")?.getAttribute("data-rw-score") ||
          "",
        type: card.querySelector("[data-rw-audit-type]")?.value || "",
        loc: card.querySelector(".hwgc-rw-audit-controls .hwgc-rw-points")?.getAttribute("data-rw-loc-score") || ""
      })),
      total:
        root.querySelector("[data-rw='summary'] .hwgc-rw-total")?.getAttribute("data-rw-min") || "",
      totalLoc:
        root.querySelector("[data-rw='summary'] .hwgc-rw-total.loc")?.getAttribute("data-rw-min") ||
        "",
      warnings: root.querySelector("[data-rw='banner']")?.innerText || ""
    };
  });
}

for (const [auditId, item] of Object.entries(cases)) {
  const result = await readAudit(auditId);
  const rows = result.rows;
  console.log(auditId, JSON.stringify(rows), "TOTAL", result.total);
  if (item.target === "Подробности") {
    const debug = await page.evaluate(
      () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-role='reward-view']")?.dataset?.auditDebug || ""
    );
    if (debug) console.log("AUDIT DEBUG", debug);
  }
  const target = item.target || "Испытания";
  const targetRow = rows.find((row) => row.title.includes(target));
  assert.ok(targetRow, `${auditId}: не найден модуль ${target}`);
  assert.equal(
    Number(targetRow.score),
    item.expected,
    `${auditId}: ожидалось ${item.expected}, получено ${targetRow.score}`
  );
  if (item.loc != null) {
    assert.equal(
      Number(targetRow.loc) || 0,
      item.loc,
      `${auditId}: локализация ${item.loc}, получено ${targetRow.loc}`
    );
  }
  if (item.type) {
    assert.equal(
      targetRow.type,
      item.type,
      `${auditId}: тип ${item.type}, получено ${targetRow.type}`
    );
  }
  if (item.total != null) {
    assert.equal(
      Number(result.total) || 0,
      item.total,
      `${auditId}: сумма ${item.total}, получено ${result.total}`
    );
  }
  if (item.totalLoc != null) {
    assert.equal(
      Number(result.totalLoc) || 0,
      item.totalLoc,
      `${auditId}: сумма локализации ${item.totalLoc}, получено ${result.totalLoc}`
    );
  }
  if (item.warning) {
    assert.match(
      result.warnings,
      item.warning,
      `${auditId}: нет предупреждения ${item.warning}: ${result.warnings}`
    );
  }
}

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("domain audit OK");
