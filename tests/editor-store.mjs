// editor-store.js reads the HoYoWiki editor's Vuex store from the page's
// own world and posts the draft as an API-shaped page.  The fake store
// below has the shape observed on the live editor (2026-12-07): structured
// modules by type with their moduleId/componentId, free-form modules by id,
// Additional Information under headerChildEntryData, ascension materials
// parsed into objects.
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const material = { ep_id: 2678, icon: "https://example.com/m.png", name: "Mora", amount: 20000 };
const initPage = {
  id: "900970",
  name: "Test Character",
  desc: "<p>Published description.</p>",
  version: "3",
  menu_name: "Character Archive",
  modules: [
    { id: "1", name: "Attributes", components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [{ key: "Name", value: ["<p>Test</p>"], id: "baseInfo1" }] }) }] },
    { id: "2", name: "Ascend", components: [
      { component_id: "ascension", data: JSON.stringify({ list: [{ key: "Lv.20", materials: [`$${JSON.stringify([material])}$`] }] }) },
      { component_id: "map", data: JSON.stringify({ url: "https://example.com/map" }) }
    ] },
    { id: "6", name: "Story", components: [{ component_id: "story", data: JSON.stringify({ list: [{ title: "Details", desc: "Old story." }] }) }] },
    { id: "27", name: "Additional Information", components: [{ component_id: "textual_research", data: "" }] },
    { id: "34", name: "Lore", components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>Old lore.</p>" }) }] }
  ]
};
const editorFields = (moduleId, componentId) => ({
  layout: "", style: "", moduleName: "", childComponentsMap: {}, componentId, moduleId, canEdit: true, canCorrect: true
});
const editorState = {
  initEntryPageData: initPage,
  editDesc: "",
  headerModuleData: { desc: "<p>Published description.</p>", name: "Test Character" },
  baseInfoModuleData: { list: [{ key: "Name", value: ["<p>Test</p>"], id: "baseInfo1" }, { key: "Title", value: ["<p>New</p>"], id: "baseInfo2" }], ...editorFields("1", "baseInfo") },
  ascensionModuleData: { list: [{ key: "Lv.20", materials: [material] }], ...editorFields("2", "ascension") },
  storyModuleData: { list: [{ title: "Details", desc: "Old story. More story.", id: "s1" }], ...editorFields("6", "story") },
  researchModuleData: { ...editorFields("27", "textual_research") },
  headerChildEntryData: {
    story: { list: [{ title: "Details", desc: "Old story." }], ...editorFields("6", "story") },
    textual_research: { list: [{ title: "Record", desc: "A new record." }], ...editorFields("27", "textual_research") }
  },
  dropMaterialModuleData: {},
  customModuleData: {
    34: { data: "<p>Old lore. New lore.</p>", ...editorFields("34", "customize"), moduleName: "Lore" },
    90: { data: "<p>A module added in the editor.</p>", ...editorFields("90", "customize"), moduleName: "New Module" }
  },
  moduleEditStatus: { header: false, baseInfo: false, story: true },
  customModuleEditStatus: { 34: false, 90: true },
  moduleIdsUsedPGCContent: [27],
  draftPageData: {}
};

const editorHtml = `<!doctype html><html lang="en"><body>
  <div id="__nuxt"></div>
  <script>
    window.__posts = [];
    window.addEventListener("message", (event) => {
      if (event.data && event.data.source === "hwgc-editor-store") window.__posts.push(JSON.parse(event.data.message));
    });
    const state = { editor: { module: ${JSON.stringify(editorState)} } };
    document.getElementById("__nuxt").__vue__ = {
      $store: { state },
      $watch(getter, callback) { window.__changed = callback; }
    };
  </script>
</body></html>`;

const { context } = await launchExtension({
  name: "editor-store",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ retcode: 0, message: "OK", data: {} }) })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ retcode: 0, message: "OK", data: {} }) })
);

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/editor/900970?lang=en-us", { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__posts.length > 0, null, { timeout: 15000 });

const first = await page.evaluate(() => window.__posts[window.__posts.length - 1]);
const modules = new Map(first.page.modules.map((module) => [String(module.id), module]));
const data = (id, index = 0) => {
  const raw = modules.get(id).components[index].data;
  return raw ? JSON.parse(raw) : raw;
};

assert.equal(first.page.desc, "<p>Published description.</p>", "description: headerModuleData while editDesc is empty");
assert.equal(data("1").list.length, 2, "Attributes: the store's list");
assert.deepEqual(
  data("2").list[0].materials,
  [`$${JSON.stringify([material])}$`],
  "ascension materials written back in the API's $[...]$ form"
);
assert.deepEqual(data("2", 1), { url: "https://example.com/map" }, "a component without a store object keeps its data");
assert.equal(data("6").list[0].desc, "Old story. More story.", "Story: storyModuleData, not the Abstract's copy");
assert.equal(data("27").list[0].title, "Record", "Additional Information: the Abstract's block");
assert.equal(data("34").data, "<p>Old lore. New lore.</p>", "free-form module: customModuleData");
assert.equal(modules.get("90")?.name, "New Module", "a module added in the editor is on the page");
for (const field of ["layout", "moduleId", "componentId", "canEdit"]) {
  assert.ok(!(field in data("1")), `editor field ${field} left out`);
}
assert.deepEqual([...first.open].sort(), ["6", "90"], "open modules: story (by type) and 90 (by id)");
assert.deepEqual(first.staffModules, ["27"]);
assert.equal(first.draftLoaded, false);
assert.equal(first.initPage.version, "3");

// A change in the store (a confirmed module) posts the page again.
await page.waitForFunction(() => typeof window.__changed === "function", null, { timeout: 5000 });
await page.evaluate(() => {
  const state = document.getElementById("__nuxt").__vue__.$store.state.editor.module;
  state.editDesc = "<p>Edited description.</p>";
  state.customModuleEditStatus[90] = false;
  window.__changed();
});
await page.waitForFunction(() => window.__posts.some((post) => post.page.desc === "<p>Edited description.</p>"), null, {
  timeout: 5000
});
const second = await page.evaluate(() => window.__posts[window.__posts.length - 1]);
assert.deepEqual([...second.open].sort(), ["6"], "module 90 confirmed");

assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
await context.close();
console.log("editor store OK");
