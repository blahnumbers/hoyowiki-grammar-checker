import fs from "node:fs";
import path from "node:path";
import { coreWindow, repoRoot, rulesFor, scoreArticleView } from "./core-node.mjs";

const SPECIAL_LORE_AUTHOR = "237301566";
const checklistFile = path.join(repoRoot, "tests", "golden", "fixtures", "checklist.json");
const storedChecklist = fs.existsSync(checklistFile) ? JSON.parse(fs.readFileSync(checklistFile, "utf8")) : {};

export function articleRead({ id, lang = "ru-ru", html = "", pageFor, checklist = true }) {
  const entryId = String(id);
  const apis = {};
  for (const code of new Set([lang, "en-us"])) {
    const page = pageFor(entryId, code);
    if (page) apis[code] = { retcode: 0, message: "OK", data: { page: { id: entryId, ...page } } };
  }
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html);
  const { view, snapshot: windowSnapshot } = scoreArticleView({
    id: entryId,
    lang,
    html: body ? body[1] : html,
    apis,
    checklist: checklist ? storedChecklist : {}
  });
  const snapshot = structuredClone(windowSnapshot);
  const warnings = Array.from(view.warnings || [], String);
  const flags = Array.from(view.sectionFlags || [], (flag) => ({ key: flag.key, title: flag.title, module: flag.module || "" }));
  const rows = snapshot.rows.map((row) => ({
    module: row.module,
    name: row.name,
    ruleId: row.ruleId,
    qty: row.qty,
    points: row.min,
    max: row.max,
    loc: row.locMin,
    locMax: row.locMax,
    included: row.included
  }));
  const modules = [];
  let next = 0;
  for (const item of view.modules) {
    const cardRows = rows.slice(next, next + item.rows.length);
    next += item.rows.length;
    modules.push({ title: String(item.module.title || "").trim(), included: item.included !== false, rows: cardRows });
  }
  const original = snapshot.totals.sum ? snapshot.totals.sum.min : snapshot.totals.orig.min;
  const lines = [...warnings, ...(snapshot.unrecognized || []), ...rows.map((row) => `${row.module}\n${row.name}`)];
  const totalsList = [snapshot.totals.sum, snapshot.totals.orig, snapshot.totals.loc].filter(Boolean).map((total) => total.min);
  return {
    totalsList,
    original,
    localization: snapshot.totals.loc.min,
    total: original,
    loc: snapshot.totals.loc.min,
    totals: snapshot.totals,
    rows,
    modules,
    flags,
    warnings,
    text: lines.join("\n")
  };
}

export function asAttributes(read) {
  const row = (item) => ({
    name: item.name,
    ruleId: item.ruleId,
    qty: String(item.qty),
    points: String(item.points),
    max: String(item.max),
    loc: String(item.loc),
    locMax: String(item.locMax)
  });
  return {
    totals: read.totalsList.map(String),
    total: String(read.original),
    rows: read.rows.map(row),
    modules: read.modules.map((module) => ({ title: module.title, rows: module.rows.map(row) }))
  };
}

function globRegExp(glob) {
  let out = "";
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      out += ".*";
      i += 1;
    } else if (c === "*") out += "[^/]*";
    else out += c.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

export function nodeRoutes() {
  const routes = [];
  let cookieLang = "";
  const matches = (pattern, url) =>
    typeof pattern === "function" ? pattern(new URL(url)) : pattern instanceof RegExp ? pattern.test(url) : globRegExp(pattern).test(url);
  async function request(url) {
    for (const { pattern, handler } of routes) {
      if (!matches(pattern, url)) continue;
      let answer = null;
      let fallThrough = false;
      const route = {
        request: () => ({ url: () => url, method: () => "GET", headers: () => ({}) }),
        fulfill: async (options = {}) => {
          answer = { status: options.status || 200, body: options.json !== undefined ? JSON.stringify(options.json) : options.body || "" };
        },
        continue: async () => {
          fallThrough = true;
        },
        fallback: async () => {
          fallThrough = true;
        },
        abort: async () => {
          answer = { status: 0, body: "" };
        }
      };
      await handler(route, route.request());
      if (answer) return answer;
      if (!fallThrough) return null;
    }
    return null;
  }
  const context = {
    async route(pattern, handler) {
      routes.unshift({ pattern, handler });
    },
    async unrouteAll() {
      routes.length = 0;
    },
    async addCookies(cookies) {
      const cookie = cookies.find((item) => item.name === "mi18nLang");
      if (cookie) cookieLang = cookie.value;
    },
    async close() {},
    async readAudit(url, { checklist = true, auditTypes = {}, auditScores = {} } = {}) {
      const address = new URL(url);
      const auditId = (address.pathname.match(/\/audit\/([0-9a-z]+)/i) || [])[1] || "";
      const lang = address.searchParams.get("audit_lang") || address.searchParams.get("lang") || "en-us";
      const api = async (pathAndQuery) => {
        const answer = await request(`https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/${pathAndQuery}`);
        try {
          const payload = answer && answer.status === 200 ? JSON.parse(answer.body) : null;
          return payload && payload.retcode === 0 ? payload.data : null;
        } catch (_) {
          return null;
        }
      };
      const auditPage = await request(url);
      const frame = /<iframe[^>]*src="[^"]*\/entry\/(\d+)/.exec((auditPage && auditPage.body) || "");
      const newData = await api(`get_audit_content?lang=${encodeURIComponent(lang)}&audit_content_id=${auditId}`);
      const newPage = (newData && newData.page) || null;
      const entryId = String((frame && frame[1]) || (newPage && newPage.id) || "");
      const { core } = coreWindow(lang);
      let english = null;
      if (!/^en(?:-|$)/i.test(lang)) {
        const englishData = await api(`entry_page_v2?entry_page_id=${entryId}&lang=en-us`);
        if (englishData && englishData.page) english = core.englishReference(englishData.page);
      }
      const oldData = await api(`entry_page_v2?entry_page_id=${entryId}&lang=${encodeURIComponent(lang)}`);
      const scoreData = await api(`score/default_module_score?lang=${encodeURIComponent(lang)}&entry_page_id=${entryId}`);
      const data = {
        auditId,
        entryId,
        lang,
        newPage,
        oldPage: (oldData && oldData.page) || null,
        audit: newData || null,
        scores: (scoreData && scoreData.scores) || []
      };
      const rules = rulesFor(core, checklist ? storedChecklist : {});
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
      const submitter = newData && newData.author_uid != null ? String(newData.author_uid) : "";
      const view = core.auditView({
        env,
        data,
        english,
        englishKey: english ? entryId : "",
        checklist: core.checklistScope(rules.checklist[entryId] || null),
        specialLore: submitter === SPECIAL_LORE_AUTHOR,
        auditTypes,
        auditScores
      });
      const hasLocalization = view.rows.some((row) => row.localization);
      const localization = hasLocalization ? core.auditLocalizationTotal(view) : 0;
      const cards = Array.from(
        view.rows.filter((row) => !core.isUnchangedAuditRow(row)),
        (row) => ({
          id: String(row.id),
          title: String(row.name || "Модуль"),
          type: row.type,
          points: Number(row.score) || 0,
          loc: Number(row.localization) || 0,
          suggested: Number(row.suggested) || 0,
          sections: Array.from(row.sectionRows || [], (section) => ({
            title: String(section.title || ""),
            points: Number(section.score) || 0,
            loc: Number(section.localization) || 0
          }))
        })
      );
      return {
        original: Number(view.total) || 0,
        total: Number(view.total) || 0,
        localization,
        totalsList: hasLocalization ? [Number(view.total) || 0, localization] : [Number(view.total) || 0],
        cards,
        warnings: Array.from(view.warnings || [], String)
      };
    },
    async read(url, { checklist = true } = {}) {
      const address = new URL(url);
      const id = (address.pathname.match(/\/entry\/(\d+)/) || [])[1] || "";
      const lang = address.searchParams.get("lang") || cookieLang || "ru-ru";
      const page = await request(url);
      const html = page && page.status === 200 ? page.body : "";
      const pages = {};
      for (const code of new Set([lang, "en-us"])) {
        const answer = await request(
          `https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2?entry_page_id=${id}&lang=${code}`
        );
        let payload = null;
        try {
          payload = answer && answer.status === 200 ? JSON.parse(answer.body) : null;
        } catch (_) {
          payload = null;
        }
        pages[code] = payload && payload.retcode === 0 && payload.data && payload.data.page ? payload.data.page : null;
      }
      return articleRead({ id, lang, html, pageFor: (_, code) => pages[code] || null, checklist });
    }
  };
  return context;
}

export function panelRows(read) {
  return {
    original: read.original,
    localization: read.localization,
    total: read.original,
    rows: read.rows.map((row) => ({ name: row.name, qty: String(row.qty), points: row.points, loc: row.loc }))
  };
}
