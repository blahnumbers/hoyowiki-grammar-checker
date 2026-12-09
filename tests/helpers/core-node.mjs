// The scoring core on Node: the extension's own scripts (i18n.js and the
// scoring files, in manifest order) run inside a jsdom window, which gives
// them the browser's HTML parser, DOMParser, Range and TreeWalker.  No
// browser, no extension, no panel: tests call the core directly.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(__dirname, "..", "..");
const extensionDir = path.join(repoRoot, "extension");

const manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));
const contentScripts = manifest.content_scripts.find((entry) => entry.js.includes("content/reward.js")).js;
// The scripts the core needs: the interface strings and the scoring files.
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

/**
 * A window showing `html` at the article's URL, with the core loaded.
 * Returns { window, core }: core is the window's HWGC_CORE, configured
 * with the window's interface strings (the article's language).
 */
export function coreWindow({ id = "", lang = "en-us", html = "", title = "" } = {}) {
  const dom = new JSDOM(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${title}</title></head><body>${html}</body></html>`,
    { url: `https://wiki.hoyolab.com/pc/genshin/entry/${id}?lang=${lang}`, runScripts: "outside-only" }
  );
  const { window } = dom;
  window.document.cookie = `mi18nLang=${lang}; path=/`;
  for (const [file, source] of sources) window.eval(`${source}\n//# sourceURL=${file}`);
  const core = window.HWGC_CORE;
  const i18n = window.__HWGC_I18N__;
  core.configure({ t: (key, fallback) => (i18n && i18n.t(key)) || fallback || key });
  return { window, core };
}

/** The rule tables as the panel builds them, with a stored check list. */
export function rulesFor(core, storedChecklist = {}) {
  const { rules, caps } = bundledRules();
  return core.rulesData(
    rules,
    caps,
    storedChecklist.translationChecklist || { by_entry: {} },
    storedChecklist.translationChecklistMeta || null
  );
}

/**
 * The article view of an API page, as the panel computes it on a published
 * article (first fill, nothing toggled).  pages: { [lang]: API response }.
 * Returns the core's view and its snapshot (articleViewSnapshot).
 */
export function scoreArticleView({ id, lang, html = "", title = "", apis = {}, checklist = {} }) {
  const { window, core } = coreWindow({ id, lang, html, title });
  const pageOf = (code) => (apis[code] && apis[code].data && apis[code].data.page) || null;
  const page = pageOf(lang);
  const english = /^en(?:-|$)/i.test(lang) || !pageOf("en-us") ? null : core.englishReference(pageOf("en-us"));
  const rules = rulesFor(core, checklist);
  const pages = [page, english && english.page].filter(Boolean);
  const env = {
    rules,
    english,
    lang: String(lang).toLowerCase(),
    placeName: core.placeNameState(pages, () => core.documentShowsPlaceNameFilter(window.document), true),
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
    breadcrumbMenu: () => core.menuFromBreadcrumb(window.document)
  });
  const view = core.articleView({
    env,
    analysis,
    checklist: core.checklistScope(rules.checklist[String(id)] || null),
    pages: [page, english && english.page]
  });
  const snapshot = core.articleViewSnapshot(view, env.translation);
  window.close();
  return { analysis, view, snapshot };
}
