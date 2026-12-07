// Loot (drop_material) opened in the editor without changes pays nothing.
// The editor keeps the published list in its own form: items parsed out of
// the API's "$[…]$" strings, a fresh random id on every save, re-uploaded
// icons, numbers where the API has strings.  None of that is a change
// (article 13747 paid 10 for an untouched loot list).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, readReward, routeEditor } from "./helpers/editor-page.mjs";
import { dropMaterialData } from "./helpers/page-api.mjs";

const entryId = "900913";
const names = ["Перо удачи", "Мора", "Опыт искателя приключений"];

const page = (loot) => ({
  id: entryId,
  name: "Святилище",
  desc: "<p>Подземелье в Мондштадте.</p>",
  version: "1",
  menu_name: "Подземелье",
  modules: [
    {
      id: "10181",
      name: "Трофеи",
      components: [{ component_id: "drop_material", data: loot }]
    }
  ]
});

const published = page(dropMaterialData(names));
// The editor's copies of the same list.
const parsed = JSON.stringify({
  list: names.map((name, index) => ({
    id: `drop_material${95052 + index}`,
    ep_id: String(index + 1),
    icon: `https://upload-os-bbs.hoyolab.com/fresh/${index}.png`,
    name,
    amount: "1"
  }))
});
const wrapped = JSON.stringify({
  list: names.map((name, index) => [{ ep_id: index + 1, icon: `https://cdn.example/${index}.png`, name, amount: 1 }])
});
const withIds = JSON.stringify({
  list: names.map(
    (name, index) =>
      `$[${JSON.stringify([{ id: `drop_material${700 + index}`, ep_id: index + 1, icon: "", name, amount: 1 }])}]$`
  )
});

const { context } = await launchExtension({
  name: "editor-loot-unchanged",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);

const failures = [];
for (const [label, loot] of [
  ["objects", parsed],
  ["arrays", wrapped],
  ["ids", withIds]
]) {
  await routeEditor(context, { draft: () => page(loot), published: () => published });
  const { page: tab, errors } = await openEditor(context, entryId);
  const reward = await readReward(tab);
  console.log(label.toUpperCase(), reward.original, JSON.stringify(reward.rows));
  if (reward.original !== 0) failures.push(`${label}: ${reward.original} ${JSON.stringify(reward.rows)}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await tab.close();
  await context.unrouteAll({ behavior: "ignoreErrors" });
}

// A real change still pays: one more item.
await routeEditor(context, {
  draft: () => page(dropMaterialData([...names, "Камень"])),
  published: () => published
});
{
  const { page: tab } = await openEditor(context, entryId);
  const reward = await readReward(tab);
  console.log("ADDED", reward.original, JSON.stringify(reward.rows));
  assert.ok(reward.original > 0, `новый предмет не оплачен: ${JSON.stringify(reward.rows)}`);
  await tab.close();
}

await context.close();
assert.deepEqual(failures, [], `неизменённые трофеи оплачены:\n${failures.join("\n")}`);
console.log("editor loot unchanged OK");
