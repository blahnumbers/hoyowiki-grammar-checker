const MODULE = /<div class="genshin-entry-child-page-module" id="(\d+)_customize">\s*<div class="entry-common-module-title">([^<]*)<\/div>\s*<div class="et-custom-editor">([\s\S]*?)<\/div>\s*<\/div>/g;

export function pageCustomModules(pageHtml) {
  return [...pageHtml.matchAll(MODULE)].map(([, id, name, data]) => ({
    id,
    name: name.trim(),
    components: [{ component_id: "customize", data: JSON.stringify({ data: data.trim() }) }]
  }));
}

export function withPageModules(apiPage, pageHtml) {
  const known = new Set((apiPage.modules || []).map((module) => String(module.id)));
  return {
    ...apiPage,
    modules: [...(apiPage.modules || []), ...pageCustomModules(pageHtml).filter((module) => !known.has(module.id))]
  };
}

export const baseInfoData = (pairs) =>
  JSON.stringify({ list: pairs.map(([key, value]) => ({ key, value: [`<p>${value}</p>`] })) });

export const dropMaterialData = (names) =>
  JSON.stringify({
    list: names.map((name, index) => `$[${JSON.stringify([{ ep_id: index + 1, icon: "", name, amount: 1 }])}]$`)
  });

export const textualResearchData = (records) =>
  JSON.stringify({ list: records.map(([title, desc]) => ({ title, desc })) });
