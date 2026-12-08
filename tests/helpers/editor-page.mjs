// Editor tests.  The HoYoWiki editor keeps the draft in its Vuex store, and
// the extension reads it there (extension/content/editor-store.js) as an
// API-shaped page.  A test describes the draft as such a page: the fake
// editor below holds it as the store's initEntryPageData (the store's other
// objects stay empty, so the page is read as it is; tests/editor-store.mjs
// covers how they are merged in), and setDraft() changes it the way
// confirming a module does.  The published page comes from the entry API.

// extraHtml: markup of the editor itself, for what the extension reads from
// the live page (table column widths while a column is dragged).
export function editorHtml(draft, { lang = "ru", staffModules = [], extraHtml = "" } = {}) {
  const store = {
    initEntryPageData: draft,
    editDesc: "",
    headerModuleData: {},
    headerChildEntryData: {},
    customModuleData: {},
    moduleEditStatus: {},
    customModuleEditStatus: {},
    moduleIdsUsedPGCContent: staffModules,
    draftPageData: {}
  };
  return `<!doctype html><html lang="${lang}"><body>
  <div id="__nuxt"></div>
  ${extraHtml}
  <script>
    (() => {
      const watchers = [];
      const state = { editor: { module: ${JSON.stringify(store).replace(/</g, "\\u003c")} } };
      document.getElementById("__nuxt").__vue__ = {
        $store: { state },
        $watch(getter, callback) { watchers.push(callback); }
      };
      window.__hwgcSetDraft = (page, extra) => {
        Object.assign(state.editor.module, { initEntryPageData: page }, extra || {});
        for (const callback of watchers) callback();
      };
    })();
  </script>
</body></html>`;
}

// Serve the editor for every entry id, with the published page from
// published(entryId, lang) (null: never published) and the draft from
// draft(entryId).
// uid: the signed-in account (the writer, in the editor).
export async function routeEditor(context, { draft, published, lang = "ru", staffModules, extraHtml = "", uid = "" } = {}) {
  await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) => {
    const entryId = new URL(route.request().url()).pathname.match(/editor\/(\d+)/)[1];
    const page = { id: entryId, ...draft(entryId) };
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: editorHtml(page, { lang, extraHtml, staffModules: staffModules ? staffModules(entryId) : [] })
    });
  });
  await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
    const url = new URL(route.request().url());
    let payload = { retcode: 0, message: "OK", data: {} };
    if (url.pathname.endsWith("/entry_page_v2")) {
      const entryId = url.searchParams.get("entry_page_id");
      const page = published ? published(entryId, url.searchParams.get("lang") || "") : null;
      payload = page
        ? { retcode: 0, message: "OK", data: { page: { id: entryId, ...page } } }
        : { retcode: -1, message: "not published", data: null };
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
  await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid } } })
    })
  );
}

// Change the draft, as confirming a module (or loading a draft) does.
export async function setDraft(page, draft, extra = {}) {
  await page.evaluate(
    ([next, more]) => {
      const current = document.getElementById("__nuxt").__vue__.$store.state.editor.module.initEntryPageData;
      window.__hwgcSetDraft({ id: current.id, ...next }, more);
    },
    [draft, extra]
  );
  await page.waitForTimeout(700);
}

// Change one module of the draft, as confirming it does: the payload of
// its component (an object; a free-form module's is { data: html }).
export async function setModuleData(page, moduleId, componentId, payload, name = "") {
  await page.evaluate(
    ([id, type, value, title]) => {
      const current = document.getElementById("__nuxt").__vue__.$store.state.editor.module.initEntryPageData;
      const component = { component_id: type, data: JSON.stringify(value) };
      const known = current.modules.some((module) => String(module.id) === id);
      const modules = known
        ? current.modules.map((module) =>
            String(module.id) === id
              ? {
                  ...module,
                  components: module.components.some((item) => item.component_id === type)
                    ? module.components.map((item) => (item.component_id === type ? component : item))
                    : [...module.components, component]
                }
              : module
          )
        : [...current.modules, { id, name: title, components: [component] }];
      window.__hwgcSetDraft({ ...current, modules });
    },
    [String(moduleId), componentId, payload, name]
  );
  await page.waitForTimeout(700);
}

export const setModuleHtml = (page, moduleId, html, name = "") =>
  setModuleData(page, moduleId, "customize", { data: html }, name);

// Open the editor of an entry and its reward panel.
export async function openEditor(context, entryId, { query = "" } = {}) {
  const { openRewardPanel } = await import("./extension.mjs");
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}${query}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await openRewardPanel(page);
  return { page, errors };
}

// A free-form module of the API.
export const customModule = (id, name, html) => ({
  id: String(id),
  name,
  components: [{ component_id: "customize", data: JSON.stringify({ data: html }) }]
});

// The panel's totals and rows.
export async function readReward(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (value) => Number(value) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.getAttribute("data-rw-min"))
    }));
    const orig = totals.find((item) => !/\bloc\b/.test(item.cls));
    const loc = totals.find((item) => /\bloc\b/.test(item.cls));
    return {
      original: orig ? orig.value : 0,
      localization: loc ? loc.value : 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      })),
      text: root.querySelector("[data-role='reward-view']")?.innerText || ""
    };
  });
}
