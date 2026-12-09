// Attributes opened in the editor without changes pay nothing.  A
// Travelers' Tales article's Attributes hold article cards (Персонаж,
// Связанный предмет), a "$[{…}]$" string in the API; the editor may keep
// them parsed.  Neither form is a change (owner, 2026-12-09: entering the
// editor marked Attributes changed, 10 / 10).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, readReward, routeEditor } from "./helpers/editor-page.mjs";

const entryId = "900934";
const card = (epId, name, icon) => ({ ep_id: epId, icon, amount: 0, name, menuId: "2", _menuId: "2" });
const attributes = (cards) => ({
  list: [
    { key: "Имя:", value: ["<p>Записи историй: Кадзуха</p>"], id: "baseInfo28503" },
    { key: "Персонаж:", value: cards[0], id: "baseInfo56433", isMaterial: true },
    { key: "Связанный предмет:", value: cards[1], id: "baseInfo38707", isMaterial: true },
    { key: "Версия выхода:", value: ["<p>5.4</p>"], id: "baseInfo30077" }
  ]
});
const page = (data) => ({
  id: entryId,
  name: "Записи историй: Кадзуха",
  desc: "",
  version: "1",
  menu_name: "Истории путешествий",
  modules: [{ id: "10084", name: "Характеристики", components: [{ component_id: "baseInfo", data: JSON.stringify(data) }] }]
});

const stored = (item) => [`$[${JSON.stringify([item])}]$`];
const published = page(
  attributes([stored(card(22, "Кадзуха", "https://a/1.png")), stored(card(8772, "Путевой дневник", "https://a/2.png"))])
);
const forms = {
  // Parsed into objects, numbers as strings, a re-uploaded icon.
  objects: attributes([
    [card("22", "Кадзуха", "https://b/1.png")],
    [card("8772", "Путевой дневник", "https://b/2.png")]
  ]),
  // One array per value.
  arrays: attributes([[[card(22, "Кадзуха", "")]], [[card(8772, "Путевой дневник", "")]]])
};

const { context } = await launchExtension({
  name: "editor-attributes-unchanged",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);

const failures = [];
for (const [label, data] of Object.entries(forms)) {
  await routeEditor(context, { draft: () => page(data), published: () => published });
  const { page: tab, errors } = await openEditor(context, entryId);
  const reward = await readReward(tab);
  console.log(label.toUpperCase(), reward.original, JSON.stringify(reward.rows));
  if (reward.original !== 0) failures.push(`${label}: ${reward.original} ${JSON.stringify(reward.rows)}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await tab.close();
  await context.unrouteAll({ behavior: "ignoreErrors" });
}

// Another character is a change.
await routeEditor(context, {
  draft: () =>
    page(attributes([[card("23", "Венти", "")], [card("8772", "Путевой дневник", "")]])),
  published: () => published
});
{
  const { page: tab } = await openEditor(context, entryId);
  const reward = await readReward(tab);
  console.log("CHANGED", reward.original, JSON.stringify(reward.rows));
  assert.ok(reward.original > 0, `другой персонаж не оплачен: ${JSON.stringify(reward.rows)}`);
  await tab.close();
}

await context.close();
assert.deepEqual(failures, [], `неизменённые характеристики оплачены:\n${failures.join("\n")}`);
console.log("editor attributes unchanged OK");
