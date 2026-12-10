import assert from "node:assert/strict";
import os from "node:os";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";

const auditId = "testauditlore123";
const entryId = "13888";

const words = Array.from({ length: 100 }, (_, index) => `слово${index + 1}`).join(" ");
const oldEvents = JSON.stringify({ data: "<p>Старое событие.</p>" });
const newEvents = JSON.stringify({ data: `<p>${words}</p>` });

function makePage(version, events) {
  return {
    id: entryId,
    name: "Тестовое событие",
    desc: "<p>Описание.</p>",
    version,
    menu_name: "Definitions",
    icon_url:
      "https://act-upload.hoyoverse.com/event-ugc-hoyowiki/2026/01/01/237301566/icon.png",
    modules: [
      {
        id: "73",
        name: "События",
        components: [{ component_id: "customize", data: events }]
      }
    ]
  };
}

const oldPage = makePage("1", oldEvents);
const newPage = makePage("2", newEvents);
const defaults = () => [
  { type: "FirstTimeEditing", score: "0", min_score: "0", max_score: "0" },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: "50" }
];
const scores = {
  scores: [
    {
      module_id: "73",
      module_name: "События",
      default_scores: defaults()
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "audit-lore",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><iframe id="auditContentIframe" src="/pc/genshin/entry/${entryId}?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Тестовое событие</h1></main></body></html>`
  })
);
// The submission record as get_audit_content returns it (author_uid: the
// writer, auditor_uid: the moderator).
const submission = { author: "237301566", auditor: "0" };
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
  const pathname = new URL(route.request().url()).pathname;
  let payload;
  if (pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: newPage, author_uid: submission.author, auditor_uid: submission.auditor, audit_scores: {} } };
  } else if (pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: oldPage } };
  } else if (pathname.endsWith("/score/default_module_score")) {
    payload = { retcode: 0, message: "OK", data: scores };
  } else {
    payload = { retcode: 0, message: "OK", data: {} };
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await openRewardPanel(page);
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
  { timeout: 30000 }
);
await page.waitForTimeout(800);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const number = (value) => Number(value) || 0;
  return {
    total: number(root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min")),
    modules: [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      score: number(card.querySelector(".hwgc-rw-audit-controls .hwgc-rw-points")?.getAttribute("data-rw-score")),
      sections: [...card.querySelectorAll(".hwgc-rw-audit-section")].map(
        (section) => section.innerText
      )
    }))
  };
});
console.log("AUDIT LORE", JSON.stringify(result));
assert.equal(result.total, 80, `100 words × 0.8 = 80, not the 50 events rule: ${JSON.stringify(result)}`);
assert.ok(
  result.modules.some((row) => row.score === 80),
  `Events must be scored as lore: ${JSON.stringify(result.modules)}`
);

// Another writer: 237301566 only moderates and uploaded the icon.  Not lore
// by words (owner, 2026-12-08).
submission.author = "111111111";
submission.auditor = "237301566";
const other = await context.newPage();
other.on("pageerror", (error) => errors.push(error.message));
await other.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await openRewardPanel(other);
await other.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit"),
  { timeout: 30000 }
);
await other.waitForTimeout(800);
const otherLore = await other.evaluate(() => ({
  total: Number(document.querySelector("#hwgc-root").shadowRoot.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min")) || 0,
  toggle: Boolean(document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-kind='special-lore']")),
  showsId: (document.querySelector("#hwgc-root").shadowRoot.textContent || "").includes("237301566")
}));
console.log("OTHER WRITER", JSON.stringify(otherLore));
assert.equal(otherLore.toggle, false, "переключателя лора по словам быть не должно");
assert.equal(otherLore.showsId, false, "id автора не показывается");
assert.notEqual(otherLore.total, 80, `другой автор оплачен по словам: ${JSON.stringify(otherLore)}`);

assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("audit lore events OK");
