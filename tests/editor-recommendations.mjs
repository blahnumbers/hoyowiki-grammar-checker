// Character Archive recommendations in the editor: only recommendations
// added over the published article are paid, at the sheet rates (the same code as the
// article view and the audit).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, readReward, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entry = (name) => `<custom-entry name="${name}" epid="" amount="0"></custom-entry>`;
const head = (...names) => `<tr><td>${names.map(entry).join("")} ${names.join(" + ")}</td></tr>`;
const note = (text, ...names) => `<tr><td>${text} ${names.map(entry).join("")}</td></tr>`;

// Like the real module (11163, Russian), the content starts with "Обзор
// талантов": a known section title that, taken as the module title, makes
// the module look like a Talent Overview module.
const recommendations = `
  <h1>Обзор талантов</h1>
  <table><tbody><tr><td>Talent priority: burst, skill, normal attack.</td></tr></tbody></table>
  <h1>Рекомендации по оружию</h1>
  <h3>Поддержка</h3>
  <table><tbody>${head("Sword A")}${note("Notes: good.")}${head("Sword B")}</tbody></table>
  <h3>Основной урон</h3>
  <table><tbody>${head("Sword A")}${note("Notes: also good.")}</tbody></table>
  <h1>Рекомендации по артефактам</h1>
  <h3>Полные комплекты</h3>
  <table><tbody>${head("Set A")}${note("Set Bonus: 2-Piece...", "Set A")}</tbody></table>
  <h3>Комбинация 2/2</h3>
  <table><tbody>${head("Set A", "Set B")}${note("Set Bonus:", "Set A", "Set B")}</tbody></table>
  <table><tbody>${head("Set A", "Set C")}</tbody></table>`;

const apiPage = (lang) => ({
  name: "Test Character",
  desc: "",
  version: "1",
  menu_name: "Character Archive",
  modules: [
    {
      id: "34",
      // As on 11163, the English page has another module under id 34.
      name: lang === "en-us" ? "Media" : "Рекомендации по оружию, артефактам и отрядам",
      components: [{ component_id: "customize", data: JSON.stringify({ data: recommendations }) }]
    }
  ]
});

const { context } = await launchExtension({
  name: "editor-recommendations",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => apiPage("ru-ru"), published: (id, lang) => apiPage(lang) });

async function edit(entryId, markup) {
  const { page, errors } = await openEditor(context, entryId);
  await setModuleHtml(page, "34", markup);
  const result = await readReward(page);
  await page.close();
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  return result;
}

// A new weapon in the Support list: 50 / 40.  "Sword B" again in the same
// list is not new (weapons are paid once).
{
  const result = await edit(
    "900950",
    recommendations.replace(
      `${head("Sword B")}</tbody>`,
      `${head("Sword B")}${head("Sword C")}${head("Sword B")}</tbody>`
    )
  );
  console.log("NEW WEAPON", JSON.stringify(result.rows));
  assert.equal(result.original, 50, `one new weapon: ${JSON.stringify(result.rows)}`);
  assert.equal(result.localization, 40, `one new weapon localization: ${JSON.stringify(result.rows)}`);
}

// A third 2+2 suggestion: the tier goes from 1-2 (50 / 30) to 3-4 (100 / 70),
// so the edit pays the step, 50 / 40.
{
  const result = await edit("900951", `${recommendations}<table><tbody>${head("Set B", "Set C")}</tbody></table>`);
  console.log("NEW 2+2", JSON.stringify(result.rows));
  assert.equal(result.original, 50, `third 2+2 suggestion: ${JSON.stringify(result.rows)}`);
  assert.equal(result.localization, 40, `third 2+2 suggestion localization: ${JSON.stringify(result.rows)}`);
}

// Only a note changes: a content edit (10), no recommendation is paid.
{
  const result = await edit(
    "900952",
    recommendations.replace("Notes: good.", "Notes: good, especially at refinement 5 with a longer explanation.")
  );
  console.log("NOTE EDIT", JSON.stringify(result.rows));
  assert.equal(result.original, 10, `note edit: ${JSON.stringify(result.rows)}`);
  // Only the base edit reward (named after the module), no recommendation.
  assert.ok(
    result.rows.length === 1 && result.rows[0].points === 10,
    `no recommendation row for a note edit: ${JSON.stringify(result.rows)}`
  );
}

await context.close();
console.log("editor recommendations OK");
