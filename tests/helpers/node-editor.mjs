// Editor tests on Node: the same calls as tests/helpers/editor-page.mjs
// (routeEditor, openEditor, setDraft, setModuleData, setModuleHtml,
// readReward), answered by the scoring core (editorView) instead of the
// extension in a browser.  A test switches by importing these and making
// its context with nodeContext() instead of launchExtension().
//
// What the panel does around editorView is done here the same way: the
// draft is the editor store's page (initEntryPageData; editor-store.js
// changes it only through the store's other objects, which these tests
// leave empty), the base is the published page (an empty page when the
// article was never published), modules loaded from a notification are
// their own base, and the English page is the reference.  Tests of the
// panel itself (held scores of open modules, the baseline snapshot, store
// merging, toggles) stay in the browser.
import { coreWindow, rulesFor, repoRoot } from "./core-node.mjs";
import fs from "node:fs";
import path from "node:path";

export const customModule = (id, name, html) => ({
  id: String(id),
  name,
  components: [{ component_id: "customize", data: JSON.stringify({ data: html }) }]
});

const SPECIAL_LORE_AUTHOR = "237301566";
const checklistFile = path.join(repoRoot, "tests", "golden", "fixtures", "checklist.json");

/**
 * A stand-in for a browser context: the article language (the mi18nLang
 * cookie) and the routes of routeEditor.
 */
export function nodeContext({ lang = "ru-ru", checklist = true } = {}) {
  return {
    lang,
    routes: null,
    checklist: checklist && fs.existsSync(checklistFile) ? JSON.parse(fs.readFileSync(checklistFile, "utf8")) : {},
    async addCookies(cookies) {
      const cookie = cookies.find((item) => item.name === "mi18nLang");
      if (cookie) this.lang = cookie.value;
    },
    async unrouteAll() {
      this.routes = null;
    },
    async close() {}
  };
}

export async function routeEditor(context, { draft, published, staffModules, uid = "" } = {}) {
  context.routes = { draft, published, staffModules, uid };
}

class EditorSession {
  constructor(context, entryId) {
    const { draft, published, staffModules, uid } = context.routes;
    this.entryId = String(entryId);
    this.lang = context.lang;
    this.checklist = context.checklist;
    this.draft = { id: this.entryId, ...draft(this.entryId) };
    this.staffModules = (staffModules ? staffModules(this.entryId) : []).map(String);
    this.uid = uid;
    const publishedPage = published ? published(this.entryId, this.lang) : null;
    this.published = publishedPage ? { id: this.entryId, ...publishedPage } : null;
    const englishPage = published && !/^en(?:-|$)/i.test(this.lang) ? published(this.entryId, "en-us") : null;
    this.englishPage = englishPage ? { id: this.entryId, ...englishPage } : null;
    // Modules from a notification: each as it first shows as pushed.
    this.staff = {};
  }

  // The page the extension reads from the store (editor-store.js draftPage).
  page() {
    return { ...this.draft, desc: this.draft.desc || "" };
  }

  score() {
    const { core } = coreWindow(this.lang);
    const page = this.page();
    for (const id of this.staffModules) {
      if (this.staff[id]) continue;
      const module = id === "0" ? { desc: page.desc || "" } : (page.modules || []).find((item) => String(item.id) === id);
      if (module) this.staff[id] = module;
    }
    const rules = rulesFor(core, this.checklist);
    const english = this.englishPage ? core.englishReference(this.englishPage) : null;
    const pages = [page, this.published, english && english.page].filter(Boolean);
    const env = {
      rules,
      english,
      lang: String(this.lang).toLowerCase(),
      // The editor shows no tags; its empty filters are not proof.
      placeName: core.placeNameState(pages, () => false, false),
      filterIds: core.filterIdsOf(pages),
      variant: {},
      tier: {},
      translation: {},
      ascendReuse: {},
      sectionChoices: Object.create(null)
    };
    const analysis = core.articleAnalysis({
      entryId: this.entryId,
      page,
      english,
      caps: rules.caps,
      pageMenu: page.menu_name || ""
    });
    const basePage = this.published || { id: this.entryId, desc: "", modules: [], version: "0" };
    return core.editorView({
      env,
      analysis,
      draftPage: page,
      basePage,
      staff: this.staff,
      english,
      checklist: core.checklistScope(rules.checklist[this.entryId] || null),
      specialLore: this.uid === SPECIAL_LORE_AUTHOR
    });
  }
}

export async function openEditor(context, entryId) {
  const page = new EditorSession(context, entryId);
  page.close = async () => {};
  return { page, errors: [] };
}

export async function setDraft(page, draft, extra = {}) {
  if (extra && Object.keys(extra).length) throw new Error("node-editor: store fields other than the page need the browser");
  page.draft = { id: page.draft.id, ...draft };
}

export async function setModuleData(page, moduleId, componentId, payload, name = "") {
  const id = String(moduleId);
  const component = { component_id: componentId, data: JSON.stringify(payload) };
  const current = page.draft;
  const known = current.modules.some((module) => String(module.id) === id);
  const modules = known
    ? current.modules.map((module) =>
        String(module.id) === id
          ? {
              ...module,
              components: module.components.some((item) => item.component_id === componentId)
                ? module.components.map((item) => (item.component_id === componentId ? component : item))
                : [...module.components, component]
            }
          : module
      )
    : [...current.modules, { id, name, components: [component] }];
  page.draft = { ...current, modules };
}

export const setModuleHtml = (page, moduleId, html, name = "") =>
  setModuleData(page, moduleId, "customize", { data: html }, name);

/**
 * The panel's totals and rows, as readReward reads them in the browser,
 * and more of what the panel shows: each row's module, quantity and rule
 * id, the module cards, and the unrecognised headings (the picker).
 */
export async function readReward(page) {
  const view = page.score();
  const { core } = coreWindow(page.lang);
  if (!view) return { original: 0, localization: 0, rows: [], modules: [], flags: [], text: "" };
  const number = (value) => Number(value) || 0;
  const rows = [];
  const modules = [];
  // The core's arrays belong to the jsdom window's realm: copy into Node's.
  const lines = Array.from(view.warnings || [], String);
  const flags = Array.from(view.sectionFlags || [], (flag) => ({ key: flag.key, title: flag.title, module: flag.module || "" }));
  for (const flag of flags) lines.push(`«${flag.title}»${flag.module ? ` (${flag.module})` : ""}`);
  for (const item of view.modules) {
    const title = String(item.module.title || "").trim();
    const card = { title, rows: [] };
    lines.push(title);
    for (const row of item.rows) {
      const figures = core.rowFigures(row.rule, row, false);
      const shown = {
        module: title,
        name: String(figures.name || "").trim(),
        ruleId: row.rule && row.rule.id != null ? String(row.rule.id) : "",
        qty: number(row.quantity),
        points: number(figures.points.min),
        max: number(figures.points.max),
        loc: number(figures.loc.min),
        locMax: number(figures.loc.max)
      };
      rows.push(shown);
      card.rows.push(shown);
      lines.push(shown.name);
    }
    modules.push(card);
  }
  return {
    original: number(view.anyTranslation ? view.mixedMin : view.totalMin),
    localization: number(view.localizationMin),
    rows,
    modules,
    flags,
    text: lines.join("\n")
  };
}

/**
 * What the browser tests read from the panel by hand (page.evaluate over
 * .hwgc-rw-total and .hwgc-rw-rule), in one object: the totals under both
 * names they use, and readReward's rows (numbers, not attribute strings).
 */
export async function panelRead(page) {
  const reward = await readReward(page);
  return {
    ...reward,
    total: reward.original,
    loc: reward.localization
  };
}
