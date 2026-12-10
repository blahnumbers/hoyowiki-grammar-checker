import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "909996";

const words = Array.from({ length: 100 }, (_, index) => `word${index + 1}`).join(" ");

const apiPage = {
  id: entryId,
  name: "Nuevo lore",
  desc: "",
  version: "1",
  menu_name: "Definiciones",
  author_uid: "237301566",
  modules: [
    { id: "95", name: "Eventos", components: [] }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-lore-es",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "es-es", domain: ".hoyolab.com", path: "/" }]);

await routeEditor(context, { draft: () => apiPage, published: () => apiPage, uid: "237301566" });
const { page, errors } = await openEditor(context, entryId);
await setModuleHtml(page, "95", `<p>${words}</p>`);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const number = (value) => Number(value) || 0;
  return {
    total: number(root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min")),
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      points: number(row.getAttribute("data-rw-min"))
    })),
    counts: [...root.querySelectorAll(".hwgc-rw-mod .hwgc-rw-counts")].map(
      (node) => node.innerText || ""
    )
  };
});
console.log("EDITOR LORE ES", JSON.stringify(result));
assert.equal(
  result.total,
  70,
  `Spanish Events must be paid as lore: 100 × 0.65 → 70: ${JSON.stringify(result)}`
);
assert.ok(
  result.rows.some((row) => /^(Lore \(by words\)|Лор \(по словам\))$/.test(row.name)),
  `word-based lore row missing: ${JSON.stringify(result.rows)}`
);
assert.ok(
  result.counts.some((text) => /\+100/.test(text)),
  `word delta missing: ${JSON.stringify(result.counts)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor lore Spanish OK");
