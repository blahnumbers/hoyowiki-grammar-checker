// The editor's "current edit": the draft over the published article, until
// «База» makes the draft of that moment the comparison point.  That point
// survives a reload of the tab.
import assert from "node:assert/strict";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";
import { customModule, readReward, routeEditor, setDraft } from "./helpers/editor-page.mjs";

const gallery = (images) => ({
  id: "23",
  name: "Gallery",
  components: [
    {
      component_id: "gallery_character",
      data: JSON.stringify({ list: images.map((key) => ({ key, img: `${key}.png`, imgDesc: "" })) })
    }
  ]
});
const RELATIONS = "<h3>Relationships</h3><ul><li>Relation 1</li><li>Relation 2</li></ul>";
const articlePage = (images, properties) => ({
  name: "Sapieha",
  desc: "",
  version: "1",
  menu_name: "NPC Archive",
  modules: [gallery(images), customModule("68", "Properties", properties)]
});
const PUBLISHED = articlePage(["a", "b"], RELATIONS);
let draft = PUBLISHED;

const { context } = await launchExtension({
  name: "editor-delta",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => draft, published: () => PUBLISHED });

const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message, error.stack));
await page.goto("https://wiki.hoyolab.com/pc/genshin/editor/13837", { waitUntil: "domcontentloaded", timeout: 60000 });
await openRewardPanel(page);
const panel = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      current: Boolean(root.querySelector("[data-rw-action='editor-delta'].active")),
      baseline: root.querySelector("[data-rw-action='baseline']")?.title || "",
      empty: root.querySelector(".hwgc-rw-empty-row")?.innerText || "",
      baselineVisible: !root.querySelector("[data-rw-action='baseline']")?.hidden
    };
  });

const initial = await readReward(page);
const initialPanel = await panel();
assert.equal(initial.original, 0, `изначально награда должна быть 0: ${initial.original}`);
assert.ok(initialPanel.current, "нет режима текущей правки");
assert.ok(initialPanel.baseline.includes("опубликованная версия"), `база — опубликованная версия: ${initialPanel.baseline}`);
assert.ok(initialPanel.baselineVisible, "кнопка фиксации базы не видна");
assert.ok(initialPanel.empty.includes("Пока ничего не добавлено"), "нет нулевого состояния");

// One gallery image and one section added.
draft = articlePage(["a", "b", "c"], `${RELATIONS}<h3>Related Quests</h3><p>Quest 1</p>`);
await setDraft(page, draft);
const after = await readReward(page);
console.log("AFTER", JSON.stringify(after.rows));
assert.equal(after.original, 30, `после добавления: галерея 10 + связанные предметы 20: ${after.original}`);
assert.ok(after.rows.some((row) => row.name === "Gallery"), "новая галерея не учтена");
assert.ok(after.rows.some((row) => row.name.includes("Related")), "новый раздел не учтён");

// «База»: the draft as it is now becomes the comparison point.
await page.evaluate(() =>
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-action='baseline']").click()
);
await page.waitForTimeout(800);
const reset = await readReward(page);
assert.equal(reset.original, 0, `после «База» награда 0: ${JSON.stringify(reset.rows)}`);
assert.ok(!(await panel()).baseline.includes("опубликованная версия"), "база — момент нажатия");

// Another image after «База»: only it is paid, also after a reload.
draft = articlePage(["a", "b", "c", "d"], `${RELATIONS}<h3>Related Quests</h3><p>Quest 1</p>`);
await setDraft(page, draft);
const later = await readReward(page);
console.log("LATER", JSON.stringify(later.rows));
assert.deepEqual(later.rows.map((row) => row.name), ["Gallery"], `только новая картинка: ${JSON.stringify(later.rows)}`);
await page.reload({ waitUntil: "domcontentloaded" });
await openRewardPanel(page);
const reloaded = await readReward(page);
console.log("RELOADED", JSON.stringify(reloaded.rows));
assert.equal(reloaded.original, later.original, `база пережила перезагрузку: ${JSON.stringify(reloaded.rows)}`);

await context.close();
console.log("editor delta OK");
