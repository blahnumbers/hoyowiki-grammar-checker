// The check list comes only from the live Google Sheet (stored after a
// download); the extension has no bundled copy.  When it cannot be
// downloaded, the panel says so instead of silently using old amounts.
import assert from "node:assert/strict";
import fs from "node:fs";
import { extensionPath, launchExtension } from "./helpers/extension.mjs";

assert.ok(
  !fs.existsSync(`${extensionPath}/data/translation_checklist.json`),
  "the extension must not bundle a copy of the check list"
);

const entryId = "901105";
const pageHtml = `<!doctype html><html lang="ru"><head><title>Фруд</title></head>
<body><main class="genshin-entry-page"><h1>Фруд</h1></main></body></html>`;
const apiPage = { id: entryId, name: "Фруд", menu_name: "NPC Archive", desc: "", version: "1", filter_values: {}, modules: [] };

async function panelNote(checklist) {
  const { context } = await launchExtension({
    name: `checklist-source-${checklist}`,
    settings: { autoCheck: false, grammar: false, spelling: false, terms: false },
    checklist
  });
  await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
  await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
    route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
  );
  await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
    const url = new URL(route.request().url());
    const payload = url.pathname.endsWith("/entry_page_v2")
      ? { retcode: 0, message: "OK", data: { page: apiPage } }
      : { retcode: 0, message: "OK", data: {} };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
  await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } }) })
  );
  const page = await context.newPage();
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']")?.click());
  await page.waitForFunction(
    () => /чек-лист/i.test(document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-rw='note-text']")?.textContent || ""),
    { timeout: 40000 }
  );
  const note = await page.evaluate(() => document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw='note-text']").textContent);
  await context.close();
  return note;
}

// The sheet is unreachable in tests (helpers/extension.mjs) and nothing is stored.
const missing = await panelNote(false);
assert.match(missing, /Чек-лист не загружен/, `no "not loaded" note: ${missing}`);

// A stored download: its date is shown.
const loaded = await panelNote(true);
assert.match(loaded, /чек-лист обновлён: \d/, `no check list date: ${loaded}`);
assert.doesNotMatch(loaded, /не загружен/, loaded);

console.log("checklist source OK");
