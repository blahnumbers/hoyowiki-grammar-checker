import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, routeEditor, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "909999"; // deliberately absent from the check list



const apiPage = {
  id: entryId,
  name: "New Lore Article",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  icon_url:
    "https://act-upload.hoyoverse.com/event-ugc-hoyowiki/2026/01/01/237301566/icon.png",
  modules: [
    {
      id: "95",
      name: "Лор",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: "" }) }
      ]
    },
    {
      id: "73",
      name: "События",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: "" }) }
      ]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-lore-words",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);

await routeEditor(context, { draft: () => apiPage, published: () => apiPage, uid: "237301566" });
const { page, errors } = await openEditor(context, entryId);

const words = (count, prefix) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`).join(" ");

async function fillModule(module, textId, count, prefix) {
  await setModuleHtml(page, module, `<p>${words(count, prefix)}</p>`);
}

await fillModule("95", "lore-text", 100, "слово");
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) > 0;
  },
  { timeout: 10000 }
);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (value) => Number(value) || 0;
    return {
      total: number(root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min")),
      counts: [...root.querySelectorAll(".hwgc-rw-mod .hwgc-rw-counts")].map(
        (node) => node.innerText || ""
      ),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      }))
    };
  });

const lore = await read();
console.log("LORE ONLY", JSON.stringify(lore));
assert.equal(lore.total, 80, `100 lore words × 0.8 = 80: ${JSON.stringify(lore)}`);
assert.ok(
  lore.rows.some((row) => /^(Lore \(by words\)|Лор \(по словам\))$/.test(row.name)),
  `lore row must say it is paid by words: ${JSON.stringify(lore.rows)}`
);
assert.ok(
  lore.rows.some((row) => row.points === 80 && row.loc === 60),
  `localization must be 70% of the original: ${JSON.stringify(lore.rows)}`
);
assert.ok(
  lore.counts.some((text) => /\+100 слов/.test(text)),
  `lore delta must count words, not characters: ${JSON.stringify(lore.counts)}`
);

await fillModule("73", "events-text", 50, "событие");
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) >= 120;
  },
  { timeout: 12000 }
);

const both = await read();
console.log("LORE AND EVENTS", JSON.stringify(both));
assert.equal(
  both.total,
  120,
  `100 lore + 50 event words = 120: ${JSON.stringify(both)}`
);
assert.ok(
  both.rows.some((row) => row.points === 80) &&
    both.rows.some((row) => row.points === 40),
  `lore/event rows missing: ${JSON.stringify(both.rows)}`
);
assert.ok(
  both.rows.some((row) => row.points === 40 && row.loc === 30),
  `event localization must be 70% of 40: ${JSON.stringify(both.rows)}`
);
assert.ok(
  both.counts.some((text) => /\+50 слов/.test(text)),
  `event delta must also count words: ${JSON.stringify(both.counts)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("editor lore words without checklist OK");
