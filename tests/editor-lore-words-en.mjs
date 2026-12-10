// English lore paid by words in the editor: automatic only, for the one
// writer whose account is signed in (owner, 2026-12-08).  Another account
// gets nothing for lore missing from the check list; there is no switch.
import assert from "node:assert/strict";
import { nodeContext, openEditor, readReward, routeEditor, setModuleHtml } from "./helpers/node-editor.mjs";

const SPECIAL_LORE_AUTHOR = "237301566";
const entryId = "909998"; // deliberately absent from the check list
const apiPage = {
  id: entryId,
  name: "New Lore Article",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  modules: [
    { id: "95", name: "Lore", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] },
    { id: "73", name: "Events", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] }
  ]
};
const words = (count) => Array.from({ length: count }, (_, index) => `word${index + 1}`).join(" ");

async function loreFor(uid) {
  const context = nodeContext({ lang: "en-us" });
  await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);
  await routeEditor(context, { draft: () => apiPage, published: () => apiPage, uid });
  const { page, errors } = await openEditor(context, entryId);
  await setModuleHtml(page, "95", `<p>${words(100)}</p>`);
  const reward = await readReward(page);
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  await context.close();
  return reward;
}

const other = await loreFor("100000001");
console.log("OTHER ACCOUNT", JSON.stringify(other.rows));
assert.equal(other.original, 0, `another account is not paid by words: ${JSON.stringify(other.rows)}`);

const writer = await loreFor(SPECIAL_LORE_AUTHOR);
console.log("LORE WRITER", JSON.stringify(writer.rows));
assert.equal(writer.original, 70, `100 words × 0.65 = 65 → 70: ${JSON.stringify(writer.rows)}`);
assert.ok(
  writer.rows.some((row) => row.name === "Lore (by words)"),
  `word-based label missing: ${JSON.stringify(writer.rows)}`
);
assert.ok(!writer.text.includes(SPECIAL_LORE_AUTHOR), "the writer's id must not be shown");
console.log("editor lore words EN OK");
