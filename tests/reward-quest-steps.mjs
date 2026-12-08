// Owner amounts of 2026-12-08, in the article view:
// - Walkthrough: 50 / 40 per step, a step being a row of the steps table
//   (not of a table under another heading such as Achievements; 8854).
// - Quest objectives: 10 per objective (a list item), at most 50.
// - Loot 20 / 20; Animations 10 / 10 per GIF (the sheet rows; an empty
//   localization column is the original amount).
import assert from "node:assert/strict";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";

const custom = (id, name, html) => ({
  id,
  name,
  components: [{ component_id: "customize", data: JSON.stringify({ data: html }) }]
});
const steps = (count) =>
  `<table><tbody><tr><td><p><strong>Шаги</strong></p></td><td><p><strong>Прохождение</strong></p></td></tr>${Array.from(
    { length: count },
    (_, index) => `<tr><td><p>${index + 1}. Шаг</p></td><td><p>Описание шага ${index + 1}.</p></td></tr>`
  ).join("")}</tbody></table>`;
const objectives = (count) =>
  `<table><tbody><tr><td><ol>${Array.from({ length: count }, (_, index) => `<li><p>Цель ${index + 1}</p></li>`).join("")}</ol></td></tr></tbody></table>`;

const pages = {
  // Quest: 3 steps (+ an achievement table under its own heading), 3 objectives.
  900931: {
    name: "Задание",
    menu_name: "World Quests",
    modules: [
      custom("131", "Подробности", `<h3>Цели задания</h3>${objectives(3)}`),
      custom(
        "132",
        "Прохождение",
        `<h3>Прохождение задания</h3>${steps(3)}<h3>Достижения</h3><table><tbody><tr><td>Достижение</td></tr><tr><td>Название</td></tr></tbody></table>`
      )
    ]
  },
  // Quest: 8 objectives, capped at 5.
  900932: {
    name: "Задание 2",
    menu_name: "World Quests",
    modules: [custom("131", "Подробности", `<h3>Цели задания</h3>${objectives(8)}`)]
  },
  // Wildlife: Loot and two GIFs.
  900933: {
    name: "Зверь",
    menu_name: "Wildlife",
    modules: [
      custom("30", "Трофеи", "<p>Мясо, перо.</p>"),
      custom(
        "31",
        "Анимации",
        '<p><custom-image url="https://act-upload.hoyoverse.com/a/run.gif"></custom-image></p><p><custom-image url="https://act-upload.hoyoverse.com/a/jump.gif"></custom-image></p>'
      )
    ]
  }
};

const { context } = await launchExtension({
  name: "reward-quest-steps",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><html lang=\"ru\"><head><title>Статья - HoYoWiki</title></head><body><main></main></body></html>"
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const id = url.searchParams.get("entry_page_id");
  const page = url.pathname.endsWith("/entry_page_v2") && pages[id] ? { id, desc: "", version: "1", ...pages[id] } : null;
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(page ? { retcode: 0, message: "OK", data: { page } } : { retcode: -1, message: "none", data: null })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

async function rows(id) {
  const page = await context.newPage();
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${id}`, { waitUntil: "domcontentloaded" });
  await openRewardPanel(page);
  await page.waitForFunction(
    () => (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-rw-rule").length || 0) > 0,
    null,
    { timeout: 20000 }
  );
  const result = await page.evaluate(() =>
    [...document.querySelector("#hwgc-root").shadowRoot.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      points: Number(row.getAttribute("data-rw-min")) || 0,
      loc: Number(row.getAttribute("data-rw-loc-min")) || 0
    }))
  );
  await page.close();
  console.log(id, JSON.stringify(result));
  return result;
}
const find = (list, pattern) => list.find((row) => pattern.test(row.name));

const quest = await rows("900931");
assert.deepEqual(
  { points: find(quest, /Walkthrough/)?.points, loc: find(quest, /Walkthrough/)?.loc },
  { points: 150, loc: 120 },
  "прохождение: 3 шага × 50 / 40, таблица достижения не шаг"
);
assert.deepEqual(
  { points: find(quest, /objectives/i)?.points, loc: find(quest, /objectives/i)?.loc },
  { points: 30, loc: 30 },
  "цели задания: 3 × 10"
);
const many = await rows("900932");
assert.equal(find(many, /objectives/i)?.points, 50, "цели задания: не больше 50");
const beast = await rows("900933");
assert.deepEqual(
  { points: find(beast, /Loot/)?.points, loc: find(beast, /Loot/)?.loc },
  { points: 20, loc: 20 },
  "трофеи 20 / 20"
);
assert.deepEqual(
  { points: find(beast, /Animations/)?.points, loc: find(beast, /Animations/)?.loc },
  { points: 20, loc: 20 },
  "анимации: 2 GIF × 10 / 10"
);

await context.close();
console.log("reward quest steps OK");
