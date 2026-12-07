import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleData, setModuleHtml } from "./helpers/editor-page.mjs";
import { baseInfoData, dropMaterialData } from "./helpers/page-api.mjs";

const entryId = "900004";


const apiPage = {
  id: entryId,
  name: "Святилище мастерства",
  desc: "<p>Подземелье мастерства в Мондштадте.</p>",
  version: "1",
  menu_name: "Подземелье",
  modules: [
    {
      id: "10177",
      name: "Характеристики",
      components: [{ component_id: "baseInfo", data: baseInfoData([["Тип", "Подземелье мастерства"], ["Регион", "Мондштадт"]]) }]
    },
    {
      id: "20001",
      name: "Подробности",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Старое описание.</p>" })
        }
      ]
    },
    {
      id: "10181",
      name: "Трофеи",
      components: [
        { component_id: "drop_material", data: JSON.stringify({ list: [] }) }
      ]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-domain-sections",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);


await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min"),
      totalLabel: root.querySelector(".hwgc-rw-total")?.innerText || "",
      loc:
        [...root.querySelectorAll(".hwgc-rw-total.loc")][0]?.getAttribute("data-rw-min"),
      modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
          name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
          points: row.getAttribute("data-rw-min"),
          loc: row.getAttribute("data-rw-loc-min")
        }))
      }))
    };
  });
const number = (value) => Number(value) || 0;

const before = await read();
console.log("BEFORE", JSON.stringify(before));
assert.equal(number(before.total), 0, `до правки награда должна быть 0: ${before.total}`);

const pasted = `
  <h3>Испытания</h3>
  <p>Победите всех врагов на арене.</p>
  <h3>Рекомендуемые элементы</h3>
  <p>Пиро, Гидро, Электро.</p>
  <h3>Список монстров</h3>
  <table><tbody>
    <tr><th>Монстр</th><th>Уровень</th></tr>
    <tr><td>Пиро хиличурл</td><td>38</td></tr>
    <tr><td>Большой хиличурл</td><td>38</td></tr>
    <tr><td>Пиро стрелок</td><td>54</td></tr>
    <tr><td>Митачурл</td><td>71</td></tr>
  </tbody></table>
  <h3>Местоположение</h3>
  <p>Мондштадт, Вольфендом.</p>`;

await setModuleHtml(page, "20001", pasted);
const afterProps = await read();
console.log("AFTER PROPS", JSON.stringify(afterProps));
assert.equal(
  number(afterProps.total),
  270,
  `разделы: Испытания 150 + Рекомендуемые 20 + Враги 80 + Местоположение 20 = 270: ${afterProps.total}`
);
const propRows = afterProps.modules.find((module) => /Подробности/i.test(module.title))?.rows || [];
const points = (pattern) =>
  propRows.find((row) => pattern.test(row.name)) || { points: "", loc: "" };
for (const [pattern, expected, loc] of [
  [/Trials/i, 150, 80],
  [/Recommended/i, 20, 10],
  [/Monster/i, 80, 40],
  [/Location/i, 20, 10]
]) {
  const row = points(pattern);
  assert.equal(number(row.points), expected, `${pattern}: ожидалось ${expected}`);
  assert.equal(number(row.loc), loc, `${pattern}: локализация ${loc}`);
}

await setModuleData(
  page,
  "10177",
  "baseInfo",
  JSON.parse(baseInfoData([["Тип", "Подземелье мастерства"], ["Регион", "Мондштадт"], ["Рекомендуемый уровень", "90"]]))
);
const afterAttributes = await read();
console.log("AFTER ATTRS", JSON.stringify(afterAttributes));
assert.equal(number(afterAttributes.total), 280, `Характеристики +10: ${afterAttributes.total}`);

await setModuleData(page, "10181", "drop_material", JSON.parse(dropMaterialData(["Перо удачи", "Мора"])));
const afterLoot = await read();
console.log("AFTER LOOT", JSON.stringify(afterLoot));
assert.equal(number(afterLoot.total), 300, `итог: 270 + 10 + 20 = 300: ${afterLoot.total}`);
assert.equal(number(afterLoot.loc), 170, `локализация: 140 + 10 + 20 = 170: ${afterLoot.loc}`);

// Switch child pages and back: the reward must not change.
await page.evaluate(() => history.pushState({}, "", `${location.pathname}?page=2`));
await page.waitForTimeout(1500);
await page.evaluate(() => history.pushState({}, "", `${location.pathname}`));
await page.waitForTimeout(1500);
const afterSwitch = await read();
console.log("AFTER SWITCH", JSON.stringify(afterSwitch));
assert.equal(number(afterSwitch.total), 300, `после переключения: ${afterSwitch.total}`);

// Per-module translation checkbox: "Подробности" becomes 140 localization,
// Attributes and Loot stay original: 10 + 140 + 20 = 170.
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find((item) =>
    /Подробности/.test(item.querySelector(".hwgc-rw-mod-title")?.innerText || "")
  );
  const box = card?.querySelector("[data-rw-kind='translation']");
  box.checked = true;
  box.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(500);
const mixed = await read();
console.log("MIXED", JSON.stringify(mixed));
assert.equal(
  number(mixed.total),
  170,
  `смешанная сумма 10 + 140 + 20 = 170: ${mixed.total}`
);
assert.match(mixed.totalLabel, /Сумма|Total/i, `итог не назван суммой: ${mixed.totalLabel}`);

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const card = [...root.querySelectorAll(".hwgc-rw-mod")].find((item) =>
    /Подробности/.test(item.querySelector(".hwgc-rw-mod-title")?.innerText || "")
  );
  const box = card?.querySelector("[data-rw-kind='translation']");
  box.checked = false;
  box.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(500);

// The whole-article estimate uses the same section rules: the edit's
// 300 / 170 plus the Abstract, which the edit did not change: 310 / 180.
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  root?.querySelector("[data-rw-action='editor-total']")?.click();
});
await page.waitForTimeout(2200);
const whole = await read();
console.log("WHOLE ARTICLE", JSON.stringify(whole));
assert.equal(number(whole.total), 310, `вся статья: ожидалось 310: ${whole.total}`);
assert.equal(number(whole.loc), 180, `локализация всей статьи: 180: ${whole.loc}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor domain sections OK");
