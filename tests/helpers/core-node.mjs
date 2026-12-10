import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(__dirname, "..", "..");
const extensionDir = path.join(repoRoot, "extension");

const manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));
const contentScripts = manifest.content_scripts.find((entry) => entry.js.includes("content/reward.js")).js;
const CORE_SCRIPTS = contentScripts.filter(
  (file) => file === "content/i18n.js" || file.startsWith("content/scoring/")
);
const sources = new Map(
  CORE_SCRIPTS.map((file) => [file, fs.readFileSync(path.join(extensionDir, file), "utf8")])
);

const readData = (file) => JSON.parse(fs.readFileSync(path.join(extensionDir, "data", file), "utf8"));
let ruleFiles = null;
function bundledRules() {
  if (!ruleFiles) {
    ruleFiles = { rules: readData("rewards_rules_normalized.json"), caps: readData("reward_caps.json") };
  }
  return ruleFiles;
}

const windows = new Map();

export function coreWindow(lang = "en-us") {
  if (windows.has(lang)) return windows.get(lang);
  const { window } = new JSDOM(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"></head><body></body></html>`, {
    url: `https://wiki.hoyolab.com/pc/genshin/entry/0?lang=${lang}`,
    runScripts: "outside-only"
  });
  window.document.cookie = `mi18nLang=${lang}; path=/`;
  for (const [file, source] of sources) window.eval(`${source}\n//# sourceURL=${file}`);
  const core = window.HWGC_CORE;
  const i18n = window.__HWGC_I18N__;
  core.configure({ t: (key, fallback) => (i18n && i18n.t(key)) || fallback || key });
  const pageDocument = (html = "", title = "") =>
    new window.DOMParser().parseFromString(
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${title}</title></head><body>${html}</body></html>`,
      "text/html"
    );
  const loaded = { window, core, pageDocument };
  windows.set(lang, loaded);
  return loaded;
}

export function rulesFor(core, storedChecklist = {}) {
  const { rules, caps } = bundledRules();
  return core.rulesData(
    rules,
    caps,
    storedChecklist.translationChecklist || { by_entry: {} },
    storedChecklist.translationChecklistMeta || null
  );
}

export function scoreArticleView({ id, lang, html = "", title = "", apis = {}, checklist = {} }) {
  const { core, pageDocument } = coreWindow(lang);
  const document = pageDocument(html, title);
  const pageOf = (code) => (apis[code] && apis[code].data && apis[code].data.page) || null;
  const page = pageOf(lang);
  const english = /^en(?:-|$)/i.test(lang) || !pageOf("en-us") ? null : core.englishReference(pageOf("en-us"));
  const rules = rulesFor(core, checklist);
  const pages = [page, english && english.page].filter(Boolean);
  const env = {
    rules,
    english,
    lang: String(lang).toLowerCase(),
    placeName: core.placeNameState(pages, () => core.documentShowsPlaceNameFilter(document), true),
    filterIds: core.filterIdsOf(pages),
    variant: {},
    tier: {},
    translation: {},
    ascendReuse: {},
    sectionChoices: Object.create(null)
  };
  const analysis = core.articleAnalysis({
    entryId: String(id),
    page,
    english,
    caps: rules.caps,
    breadcrumbMenu: () => core.menuFromBreadcrumb(document)
  });
  const view = core.articleView({
    env,
    analysis,
    checklist: core.checklistScope(rules.checklist[String(id)] || null),
    pages: [page, english && english.page]
  });
  const snapshot = core.articleViewSnapshot(view, env.translation);
  return { analysis, view, snapshot };
}

export function scoreAuditFirstFill({ id, lang, apis = {}, checklist = {} }) {
  const { core } = coreWindow(lang);
  const pageOf = (code) => (apis[code] && apis[code].data && apis[code].data.page) || null;
  const newPage = pageOf(lang);
  const entryId = String(id);
  const english = /^en(?:-|$)/i.test(lang) || !pageOf("en-us") ? null : core.englishReference(pageOf("en-us"));
  const rules = rulesFor(core, checklist);
  const data = {
    auditId: `9${id}`,
    entryId,
    lang,
    newPage,
    oldPage: { ...newPage, desc: "", modules: [], version: "0" },
    audit: { page: newPage, audit_scores: {} },
    scores: [{ module_id: "0", module_name: "Abstract", default_scores: [] }]
  };
  const pages = [newPage, english && english.page].filter(Boolean);
  const env = {
    rules,
    english,
    lang: String(lang).toLowerCase(),
    placeName: core.placeNameState(pages, () => false, false),
    filterIds: core.filterIdsOf(pages),
    variant: {},
    tier: {},
    translation: {},
    ascendReuse: {},
    sectionChoices: Object.create(null)
  };
  const view = core.auditView({
    env,
    data,
    english,
    englishKey: english ? entryId : "",
    checklist: core.checklistScope(rules.checklist[entryId] || null)
  });
  const totals = {
    orig: Number(view.total) || 0,
    loc: view.rows.some((row) => row.localization) ? core.auditLocalizationTotal(view) : undefined
  };
  return { view, totals };
}
