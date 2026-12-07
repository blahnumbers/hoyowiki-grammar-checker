// A filter (or the icon) set in the Abstract's header is an Abstract change
// even when the description text stays the same: Icons & Description 10
// (owner, 2026-12-05).  The editor keeps the header in its store
// (headerModuleData.filter_values), which the draft page carries.
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { customModule, openEditor, readReward, routeEditor, setDraft } from "./helpers/editor-page.mjs";

const entryId = "900101";
const filters = (...values) => ({
  type: {
    key: { key: "type", text: "Type:" },
    values,
    value_types: values.map((value, index) => ({ id: String(3100 + index), value, mi18n_key: `filter_${3100 + index}` }))
  }
});
const apiPage = {
  name: "Test article",
  desc: "<p>Short article description.</p>",
  version: "1",
  menu_name: "Books",
  filter_values: filters("World"),
  modules: [customModule("18", "Text", "<p>Article body text.</p>")]
};

const { context } = await launchExtension({
  name: "editor-filter",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => apiPage, published: () => apiPage, lang: "en" });
const { page, errors: pageErrors } = await openEditor(context, entryId);

const before = await readReward(page);
assert.equal(before.original, 0, `before edits the reward must be 0: ${before.original}`);

// A second filter.
await setDraft(page, { ...apiPage, filter_values: filters("World", "Quest") });
const after = await readReward(page);
console.log("AFTER FILTER", JSON.stringify(after.rows));
assert.equal(after.original, 10, `changing an Abstract filter must give 10: ${after.original}`);
assert.ok(
  after.rows.some((row) => /Icons & Description/i.test(row.name) && row.points === 10),
  `no Abstract row worth 10: ${JSON.stringify(after.rows)}`
);

// A new icon instead.
await setDraft(page, { ...apiPage, icon_url: "https://example.com/new-icon.png" });
const icon = await readReward(page);
console.log("AFTER ICON", JSON.stringify(icon.rows));
assert.ok(
  icon.rows.some((row) => /Icons & Description/i.test(row.name) && row.points === 10),
  `icon change was not detected: ${JSON.stringify(icon.rows)}`
);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor abstract filter OK");
