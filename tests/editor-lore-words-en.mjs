import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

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

const { context, worker } = await launchExtension({
  name: "editor-lore-en",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors } = await openEditor(context, entryId);

const words = (count) => Array.from({ length: count }, (_, index) => `word${index + 1}`).join(" ");
await setModuleHtml(page, "95", `<p>${words(100)}</p>`);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (value) => Number(value) || 0;
    return {
      total: number(root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min")),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      })),
      counts: [...root.querySelectorAll(".hwgc-rw-mod .hwgc-rw-counts")].map((n) => n.innerText)
    };
  });

// Without the author icon the automatic detection is off: nothing is paid until
// the moderator turns on the word-based lore toggle.
const before = await read();
console.log("EN LORE BEFORE TOGGLE", JSON.stringify(before));
assert.equal(before.total, 0, `lore must wait for the toggle: ${JSON.stringify(before)}`);

await page.evaluate(() => {
  document
    .querySelector("#hwgc-root")
    ?.shadowRoot?.querySelector("[data-rw-kind='special-lore']")
    ?.click();
});
await page.waitForTimeout(1200);
const result = await read();
console.log("EN LORE AFTER TOGGLE", JSON.stringify(result));
assert.ok(result.total > 0, `English lore must be paid by words: ${JSON.stringify(result)}`);
assert.equal(result.total, 70, `100 words × 0.65 = 65 → 70: ${JSON.stringify(result)}`);
assert.ok(
  result.rows.some((row) => /ID 237301566/i.test(row.name)),
  `word-based label missing: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor lore words EN OK");
