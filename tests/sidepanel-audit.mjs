// The side panel on a moderator audit page: the first render waits at most
// 1.5 s and shows the loading note; when the audit data arrives later, the
// panel must update by itself (it stayed on "loading" until Refresh).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const auditId = "sideaudit123456";
const entryId = "13740";
const API_DELAY = 9000;

const custom = (rows) =>
  JSON.stringify({
    data: `<h3>Связанные задания</h3><p>${rows
      .map((name, index) => `<custom-entry name="${name}" epid="${index + 2}" amount="0"></custom-entry>`)
      .join("")}</p>`
  });
const makePage = (version, rows) => ({
  id: entryId,
  name: "Side audit entry",
  desc: "<p>Описание статьи.</p>",
  version,
  menu_name: "NPC Archive",
  modules: [{ id: "10074", name: "Подробности", components: [{ component_id: "customize", data: custom(rows) }] }]
});
const oldPage = makePage("100", ["Quest A"]);
const newPage = makePage("200", ["Quest A", "Quest B"]);

const { context, worker } = await launchExtension({
  name: "sidepanel-audit",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
const extensionId = worker.url().split("/")[2];

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Тестовая страница аудита.</p><iframe id="auditContentIframe" src="/pc/genshin/entry/${entryId}?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Side audit entry</h1><p>Просмотр статьи.</p></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", async (route) => {
  const pathname = new URL(route.request().url()).pathname;
  let data = null;
  if (pathname.endsWith("/get_audit_content")) data = { page: newPage, audit_scores: {} };
  else if (pathname.endsWith("/entry_page_v2")) data = { page: oldPage };
  else if (pathname.endsWith("/score/default_module_score")) data = { scores: [] };
  // A slow API: the data arrives after the side panel's first render.
  if (pathname.endsWith("/get_audit_content")) await new Promise((resolve) => setTimeout(resolve, API_DELAY));
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(data ? { retcode: 0, message: "OK", data } : { retcode: -1, message: "unexpected" })
  });
});

const page = await context.newPage();
await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => document.querySelector("#hwgc-root")?.shadowRoot, { timeout: 20000 });

const panel = await context.newPage();
panel.on("pageerror", (error) => console.log("SIDEPANEL ERROR", error.message));
await panel.goto(`chrome-extension://${extensionId}/sidepanel/sidepanel.html`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await panel.waitForFunction(
  () => document.querySelector("#side-root")?.shadowRoot?.querySelector(".hwgc-panel"),
  { timeout: 20000 }
);
// No clicks after this point: the panel has to fill in on its own.
const filled = await panel
  .waitForFunction(
    () => document.querySelector("#side-root")?.shadowRoot?.querySelectorAll(".hwgc-rw-mod.audit").length > 0,
    { timeout: API_DELAY + 15000 }
  )
  .then(() => true)
  .catch(() => false);
const summary = await panel.evaluate(
  () => document.querySelector("#side-root")?.shadowRoot?.querySelector("[data-rw='summary']")?.innerText || ""
);
assert.ok(filled, `боковая панель аудита осталась на загрузке: ${JSON.stringify(summary)}`);

await context.close();
console.log("sidepanel audit OK");
