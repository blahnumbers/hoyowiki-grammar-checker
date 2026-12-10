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

  const payload = (value) => {
    const out = {};
    for (const key of Object.keys(value || {})) {
      if (!EDITOR_FIELDS.has(key)) out[key] = value[key];
    }
    return out;
  };
  const hasPayload = (value) =>
    Boolean(value && typeof value === "object" && value.componentId && Object.keys(payload(value)).length);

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
    for (const [id, own] of Object.entries(custom)) {
      if (modules.some((module) => String(module.id) === String(id))) continue;
      modules.push({
        id: String(id),
        name: (own && own.moduleName) || "",
        components: [{ component_id: "customize", data: JSON.stringify({ data: (own && own.data) || "" }) }]
      });
    }
    const header = state.headerModuleData || {};
    const own = {};
    for (const key of ["name", "icon_url", "header_img_url", "filter_values"]) {
      if (header[key] != null && header[key] !== "") own[key] = header[key];
    }
    return { ...init, ...own, desc: state.editDesc || header.desc || init.desc || "", modules };
  }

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

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "hwgc-reward") return;
    if (event.data.type === "editor-store-request") send(true);
  });

  const start = setInterval(() => {
    const root = document.querySelector("#__nuxt");
    const vm = root && root.__vue__;
    if (!vm || !vm.$store) return;
    clearInterval(start);
    vm.$watch(() => vm.$store.state.editor && vm.$store.state.editor.module, schedule, { deep: true });
    send(true);
  }, 500);
})();
