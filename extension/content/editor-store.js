// Runs in the page itself (manifest: "world": "MAIN"), only to read the
// HoYoWiki editor's draft.  The editor keeps the draft in its Vuex store
// (state.editor.module) and changes it when a module is confirmed; nothing
// reaches the server before the article is submitted.  This script turns
// the store into a page in the shape the entry API returns and posts it to
// the extension (reward.js), which scores it with the same reader as the
// published page and the moderator audit.
//
// The store, as observed on the live editor (2026-12-07):
// - initEntryPageData: the page as the editor opened it, API-shaped.
// - customModuleData[moduleId]: a free-form module; .data is its markup.
// - <type>ModuleData (baseInfo, talent, story...): one structured module,
//   the API payload plus moduleId / componentId and editor fields.  An empty
//   one ({} or no payload) means the type is kept elsewhere:
// - headerChildEntryData.{story, voice, textual_research}: the blocks shown
//   inside the Abstract (Additional Information lives only here).
// - editDesc (empty until edited) / headerModuleData.desc: the description;
//   headerModuleData also holds the name, icon and filter_values.
// - moduleEditStatus (by type) / customModuleEditStatus (by module id):
//   which modules are open for editing.
// - moduleIdsUsedPGCContent: modules filled with content staff pushed.
// - draftPageData: a draft or rejected version loaded into the editor.
(() => {
  if (window.__hwgcEditorStore) return;
  window.__hwgcEditorStore = true;

  const SOURCE = "hwgc-editor-store";
  const EDITOR_FIELDS = new Set([
    "layout",
    "style",
    "moduleName",
    "childComponentsMap",
    "componentId",
    "moduleId",
    "canEdit",
    "canCorrect"
  ]);

  const store = () => {
    const root = document.querySelector("#__nuxt");
    const vm = root && root.__vue__;
    return (vm && vm.$store) || null;
  };
  const editorState = () => {
    const current = store();
    const editor = current && current.state && current.state.editor;
    return (editor && editor.module) || null;
  };

  // The API payload of a store object: without the editor's own fields.
  const payload = (value) => {
    const out = {};
    for (const key of Object.keys(value || {})) {
      if (!EDITOR_FIELDS.has(key)) out[key] = value[key];
    }
    return out;
  };
  const hasPayload = (value) =>
    Boolean(value && typeof value === "object" && value.componentId && Object.keys(payload(value)).length);

  // The editor parses an ascension material ("$[{...}]$" in the API) into
  // an object; write it back as the API does.
  const apiValue = (value) => {
    if (!value || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map(apiValue);
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] =
        key === "materials" && Array.isArray(item)
          ? item.map((material) =>
              material && typeof material === "object" ? `$${JSON.stringify(Array.isArray(material) ? material : [material])}$` : material
            )
          : apiValue(item);
    }
    return out;
  };

  function draftPage(state) {
    const init = state.initEntryPageData;
    if (!init || !Array.isArray(init.modules)) return null;
    // Structured modules: their type's object, else the Abstract's block.
    const live = new Map();
    for (const [key, value] of Object.entries(state)) {
      if (!/ModuleData$/.test(key) || key === "customModuleData" || key === "headerModuleData") continue;
      if (hasPayload(value)) live.set(`${value.moduleId}|${value.componentId}`, payload(value));
    }
    for (const value of Object.values(state.headerChildEntryData || {})) {
      const key = value && `${value.moduleId}|${value.componentId}`;
      if (hasPayload(value) && !live.has(key)) live.set(key, payload(value));
    }
    const custom = state.customModuleData || {};
    const modules = init.modules.map((module) => {
      const own = custom[module.id];
      return {
        ...module,
        name: (own && own.moduleName) || module.name,
        components: (module.components || []).map((component) => {
          if (component.component_id === "customize" && own) {
            return { ...component, data: JSON.stringify({ data: own.data || "" }) };
          }
          const value = live.get(`${module.id}|${component.component_id}`);
          return value ? { ...component, data: JSON.stringify(apiValue(value)) } : component;
        })
      };
    });
    // Free-form modules added in the editor.
    for (const [id, own] of Object.entries(custom)) {
      if (modules.some((module) => String(module.id) === String(id))) continue;
      modules.push({
        id: String(id),
        name: (own && own.moduleName) || "",
        components: [{ component_id: "customize", data: JSON.stringify({ data: (own && own.data) || "" }) }]
      });
    }
    // The header: name, icon and filters as edited.
    const header = state.headerModuleData || {};
    const own = {};
    for (const key of ["name", "icon_url", "header_img_url", "filter_values"]) {
      if (header[key] != null && header[key] !== "") own[key] = header[key];
    }
    return { ...init, ...own, desc: state.editDesc || header.desc || init.desc || "", modules };
  }

  // Module ids open for editing.  moduleEditStatus is keyed by component
  // type ("header" is the Abstract, module 0).
  function openModules(state, page) {
    const open = [];
    for (const [type, value] of Object.entries(state.moduleEditStatus || {})) {
      if (!value) continue;
      if (type === "header") open.push("0");
      for (const module of page.modules) {
        if ((module.components || []).some((component) => component.component_id === type)) open.push(String(module.id));
      }
    }
    for (const [id, value] of Object.entries(state.customModuleEditStatus || {})) {
      if (value) open.push(String(id));
    }
    return [...new Set(open)];
  }

  // moduleIdsUsedPGCContent: an array of ids, or an object keyed by id.
  const staffModules = (value) =>
    (Array.isArray(value) ? value : Object.keys(value || {}).filter((key) => value[key])).map(String);

  let last = "";
  function send(force) {
    if (!/\/editor\//.test(location.pathname)) return;
    const state = editorState();
    if (!state) return;
    const page = draftPage(state);
    if (!page) return;
    const message = JSON.stringify({
      page,
      initPage: state.initEntryPageData,
      open: openModules(state, page),
      staffModules: staffModules(state.moduleIdsUsedPGCContent),
      draftLoaded: Boolean(state.draftPageData && Object.keys(state.draftPageData).length)
    });
    if (!force && message === last) return;
    last = message;
    window.postMessage({ source: SOURCE, message }, location.origin);
  }

  let timer = 0;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => send(false), 250);
  };

  // The extension asks again after it (re)loads.
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "hwgc-reward") return;
    if (event.data.type === "editor-store-request") send(true);
  });

  // Once Nuxt has started: watch the editor's state deeply (a confirmed
  // module, an import, another article), whether it changes through a
  // mutation or directly.
  const start = setInterval(() => {
    const root = document.querySelector("#__nuxt");
    const vm = root && root.__vue__;
    if (!vm || !vm.$store) return;
    clearInterval(start);
    vm.$watch(() => vm.$store.state.editor && vm.$store.state.editor.module, schedule, { deep: true });
    send(true);
  }, 500);
})();
