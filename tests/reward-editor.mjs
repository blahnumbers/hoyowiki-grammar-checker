// The editor's "whole article" view: the draft scored as an article
// (a first fill), read from the editor's store.
import assert from "node:assert/strict";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";
import { customModule, routeEditor } from "./helpers/editor-page.mjs";
import { baseInfoData, textualResearchData } from "./helpers/page-api.mjs";

const component = (id, name, componentId, data) => ({ id, name, components: [{ component_id: componentId, data }] });
const draft = {
  name: "Sapieha",
  desc: "",
  version: "1",
  menu_name: "NPC Archive",
  modules: [
    component("20", "Attributes", "baseInfo", baseInfoData([["Name", "Sapieha"], ["Region", "Snezhnaya"]])),
    component(
      "23",
      "Gallery",
      "gallery_character",
      JSON.stringify({ list: ["a", "b"].map((key) => ({ key, img: `${key}.png`, imgDesc: "" })) })
    ),
    component("10081", "Video Collection", "video_collection", JSON.stringify({ list: [] })),
    component("10082", "Timeline", "timeline", JSON.stringify({ list: [] })),
    component("27", "Additional Information", "textual_research", textualResearchData([["Extra", "Extra info about the character."]])),
    component(
      "7",
      "Voice-Over",
      "voice",
      JSON.stringify({ list: [{ title: "First", desc: "First line." }, { title: "Second", desc: "Second line." }] })
    ),
    customModule("36", "Shop", "<table><tbody><tr><td>Item 1</td></tr><tr><td>Item 2</td></tr><tr><td>Item 3</td></tr></tbody></table>"),
    customModule(
      "68",
      "Properties",
      "<h3>Relationships</h3><ul><li>Relation 1</li><li>Relation 2</li></ul><h3>Related Quests</h3><p>Quest 1</p><h3>Related Items</h3><p>Item 1</p>"
    )
  ]
};

const { context } = await launchExtension({
  name: "editor",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, {
  draft: () => draft,
  published: () => ({ name: "Sapieha", desc: "", version: "1", menu_name: "NPC Archive", modules: [] })
});

const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/editor/13837", { waitUntil: "domcontentloaded", timeout: 60000 });
await openRewardPanel(page);
const hasTotalButton = await page.evaluate(() =>
  Boolean(document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-rw-action='editor-total']"))
);
assert.ok(hasTotalButton, "кнопка «Вся статья» не появилась");
await page.evaluate(() =>
  document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-rw-action='editor-total']")?.click()
);
await page.waitForTimeout(800);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    menu: root.querySelector("[data-rw='menu']")?.value || "",
    whole: Boolean(root.querySelector("[data-rw-action='editor-delta']:not(.active)")),
    total: root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min"),
    modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.getAttribute("data-rw-name") || "",
        shown: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: row.getAttribute("data-rw-min")
      })),
      subs: [...card.querySelectorAll(".hwgc-rw-subhead")].map((head) => head.innerText)
    }))
  };
});
console.log(JSON.stringify(result, null, 2));

const byTitle = (title) => result.modules.find((module) => module.title === title);
assert.equal(result.menu, "NPC Archive", "категория NPC Archive не определена");
assert.ok(result.whole, "полная оценка редактора не открылась");
assert.equal(byTitle("Attributes")?.rows[0]?.points, "10", "Attributes: 10");
assert.equal(byTitle("Gallery")?.rows[0]?.points, "20", "Gallery: 20");
assert.equal(byTitle("Additional Information")?.rows[0]?.points, "30", "Additional Information: 30");
assert.ok(byTitle("Voice-Over")?.rows[0], "Voice-Over is paid");
assert.ok(byTitle("Properties"), "модуль Properties не найден");
// Each section paid by one row is that row, under the section's heading.
assert.deepEqual(
  byTitle("Properties").rows.map((row) => row.shown),
  ["Relationships", "Related Quests", "Related Items"],
  "внутри Properties должны быть три отдельных раздела"
);
assert.deepEqual(byTitle("Properties").subs, [], "одна строка раздела не нуждается в подзаголовке");
assert.equal(byTitle("Properties").rows.length, 3, "каждый раздел Properties — отдельная строка");
assert.equal(Number(result.total), 210, `итог всей статьи: ${result.total}`);

await context.close();
console.log("editor reward OK");
