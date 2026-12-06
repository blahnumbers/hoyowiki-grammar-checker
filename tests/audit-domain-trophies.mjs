// Domain Trophies in the moderator audit: the editor writes a fresh random
// id for every item on each save, and icons get re-uploaded.  An unchanged
// list must not show as changed ("15→15 (+15)", 10 points); a new trophy
// must still be paid.  Old = 11990 as published; new = a copy with one kind
// of difference.
import assert from "node:assert/strict";
import fs from "node:fs";
import { launchExtension } from "./helpers/extension.mjs";

const fixture = JSON.parse(fs.readFileSync(new URL("./golden/fixtures/11990-ru-ru.json", import.meta.url), "utf8"));
const english = fixture.apis["en-us"];
const oldPage = fixture.apis["ru-ru"].data.page;

function variantPage(variant) {
  const page = JSON.parse(JSON.stringify(oldPage));
  for (const module of page.modules) {
    for (const component of module.components) {
      if (component.component_id !== "drop_material") continue;
      const payload = JSON.parse(component.data);
      payload.list = payload.list.map((entry) => {
        const items = JSON.parse(entry.slice(1, -1)).map((item) => {
          if (variant === "ids") return { ...item, id: `drop_material${Math.floor(Math.random() * 99999)}` };
          if (variant === "icons") return { ...item, icon: item.icon.replace(/\.png$/, "_v2.png") };
          if (variant === "keys") return { id: item.id, name: item.name, icon: item.icon, ep_id: item.ep_id, amount: item.amount };
          return item;
        });
        return `$${JSON.stringify(items)}$`;
      });
      if (variant === "added") {
        const trophy = { ep_id: 99999, icon: "https://example.com/new.png", name: "Новый трофей", amount: 0, id: "drop_material1" };
        payload.list.push(`$${JSON.stringify([trophy])}$`);
      }
      component.data = JSON.stringify(payload);
    }
  }
  page.version = String(Number(oldPage.version || 1) + 1);
  return page;
}

let newPage = null;

const { context } = await launchExtension({
  name: "audit-domain-trophies",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><iframe id="auditContentIframe" src="/pc/genshin/entry/11990?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><html><body><main><h1>x</h1></main></body></html>` })
);
await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
  const url = new URL(route.request().url());
  const lang = url.searchParams.get("lang");
  let data = null;
  if (url.pathname.endsWith("/get_audit_content")) data = { page: newPage, audit_scores: {} };
  else if (url.pathname.endsWith("/entry_page_v2")) data = lang === "en-us" ? english.data : { page: oldPage };
  else if (url.pathname.endsWith("/default_module_score")) data = { scores: [] };
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(data ? { retcode: 0, message: "OK", data } : { retcode: -1, message: "x" })
  });
});

async function audit(variant) {
  newPage = variantPage(variant);
  const page = await context.newPage();
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/trophies${variant}?audit_lang=ru-ru`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(900);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']")?.click());
  await page.waitForFunction(
    () => /Всего модулей|Total modules/i.test(document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-rw='summary']")?.innerText || ""),
    { timeout: 30000 }
  );
  await page.waitForTimeout(500);
  const out = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      summary: root.querySelector("[data-rw='summary']")?.innerText.replace(/\s+/g, " ").trim(),
      cards: [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => card.innerText.replace(/\s+/g, " ").slice(0, 220))
    };
  });
  await page.close();
  return out;
}

for (const variant of ["ids", "icons", "keys"]) {
  const out = await audit(variant);
  assert.equal(out.cards.length, 0, `${variant}: unchanged Trophies shown as changed: ${JSON.stringify(out.cards)}`);
}
const added = await audit("added");
assert.ok(
  added.cards.some((card) => /Трофеи/.test(card) && /15→16/.test(card)),
  `a new trophy is not shown: ${JSON.stringify(added.cards)}`
);
assert.ok(!/^0/.test(added.summary), `a new trophy is not paid: ${added.summary}`);
console.log("added:", added.cards[0]);
await context.close();
console.log("audit domain trophies OK");
