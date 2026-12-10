import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { customModule, openEditor, routeEditor } from "./helpers/editor-page.mjs";

const entryId = "909997";

const words = (count, prefix) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`).join(" ");
const loreText = words(100, "loreword");
const eventText = words(50, "eventword");


const apiPage = {
  id: entryId,
  name: "New Lore Article",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  author_uid: "237301566",
  modules: [
    { id: "95", name: "Lore", components: [] },
    { id: "73", name: "Events", components: [] },
    { id: "10082", name: "Timeline", components: [] }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-whole-lore",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);

// The draft fills Lore and Events; the published modules are empty.
const draft = {
  ...apiPage,
  modules: [
    customModule("95", "Lore", `<p>${loreText}</p>`),
    customModule("73", "Events", `<p>${eventText}</p>`),
    { id: "10082", name: "Timeline", components: [] }
  ]
};
await routeEditor(context, { draft: () => draft, published: () => apiPage, uid: "237301566" });
const { page, errors } = await openEditor(context, entryId);
await page.waitForFunction(
  () =>
    Boolean(
      document
        .querySelector("#hwgc-root")
        ?.shadowRoot?.querySelector("[data-rw-action='editor-total']")
    ),
  { timeout: 30000 }
);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-rw-action='editor-total']")?.click();
});
await page.waitForTimeout(800);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const number = (value) => Number(value) || 0;
  return {
    total: number(root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min")),
    modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      }))
    }))
  };
});
console.log("WHOLE LORE", JSON.stringify(result, null, 1));

const byTitle = (title) => result.modules.find((module) => module.title === title);
const timeline = byTitle("Timeline");
assert.ok(
  !timeline || timeline.rows.length === 0,
  `empty Timeline must not be rewarded: ${JSON.stringify(timeline)}`
);
assert.ok(
  result.modules.some((module) =>
    module.rows.some((row) => /^(Lore \(by words\)|Лор \(по словам\))$/.test(row.name) && row.points === 70)
  ),
  `Lore must be paid by English words (100 × 0.65 → 70): ${JSON.stringify(result)}`
);
assert.ok(
  result.modules.some((module) =>
    module.rows.some((row) => /^(Lore \(by words\)|Лор \(по словам\))$/.test(row.name) && row.points === 40)
  ),
  `Events must be paid as lore too (50 × 0.65 = 32.5, rounded up → 40): ${JSON.stringify(result)}`
);
assert.ok(
  result.modules.some((module) =>
    module.rows.some((row) => row.points === 70 && row.loc === 50)
  ),
  `localization must be 70% of the original: ${JSON.stringify(result)}`
);
assert.equal(result.total, 110, `whole article total must be 70 + 40: ${JSON.stringify(result)}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor whole lore OK");
