import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-artifact-"));
const separateEntry = "902101";
const sameRowEntry = "902102";

const character = (name, id) =>
  `<custom-entry name="${name}" epid="${id}" amount="0"></custom-entry>`;

const separateRowsHtml = `
  <table><tbody>
    <tr><td>Character</td><td>Reason</td></tr>
    <tr><td>${character("Весна", 1001)}</td><td>Хорошо подходит.</td></tr>
    <tr><td>${character("Мидзуки", 1002)}</td><td>Тоже подходит.</td></tr>
  </tbody></table>`;

// Three characters in one table row: the row is paid once, not per character.
const sameRowHtml = `
  <table><tbody>
    <tr><td>Characters</td><td>Reason</td></tr>
    <tr><td>${character("Figur A", 2001)} ${character("Figur B", 2002)} ${character("Figur C", 2003)}</td><td>Gute Wahl.</td></tr>
  </tbody></table>`;

const descriptionHtml =
  "<p>Древняя история комплекта артефактов, записанная в нескольких частях.</p>";

const pageHtml = (entryId, recommendationsTitle, recommendationsHtml) => `<!doctype html><html><head><title>Артефакт</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Artifacts / Тестовый комплект</div>
  <div class="detail-header-common-describe">Комплект артефактов.</div>
  <div class="genshin-entry-child-page-module" id="40_customize">
    <div class="entry-common-module-title">${recommendationsTitle}</div>
    <div class="et-custom-editor">${recommendationsHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="16_story">
    <div class="entry-common-module-title">Описание</div>
    <div class="et-custom-editor">${descriptionHtml}</div>
  </div>
</main></body></html>`;

const apiPage = (entryId, recommendationsTitle, recommendationsHtml) => ({
  id: entryId,
  name: "Тестовый комплект",
  menu_name: "Artifacts",
  desc: "<p>Комплект артефактов.</p>",
  version: "1",
  modules: [
    {
      id: "40",
      name: recommendationsTitle,
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: recommendationsHtml })
        }
      ]
    },
    {
      id: "16",
      name: "Описание",
      components: [
        {
          component_id: "story",
          data: JSON.stringify({ list: [{ text: descriptionHtml }] })
        }
      ]
    }
  ]
});

const englishPage = (entryId, recommendationsName) => ({
  id: entryId,
  name: "Test Set",
  menu_name: "Artifacts",
  desc: "<p>Artifact set.</p>",
  version: "1",
  modules: [
    { id: "40", name: recommendationsName, components: [] },
    { id: "16", name: "Description", components: [] }
  ]
});

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  viewport: { width: 1440, height: 1000 },
  args: [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
    "--no-first-run",
    "--no-default-browser-check"
  ]
});
let worker = context.serviceWorkers()[0];
if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
await worker.evaluate(async () => {
  await chrome.storage.sync.set({ autoCheck: false, grammar: false, spelling: false, terms: false });
});

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) => {
  const url = new URL(route.request().url());
  const id = url.pathname.split("/").pop();
  const german = id === sameRowEntry;
  return route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: pageHtml(
      id,
      german ? "Empfohlene Figuren" : "Рекомендации по персонажам",
      german ? sameRowHtml : separateRowsHtml
    )
  });
});
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  if (!url.pathname.endsWith("/entry_page_v2")) {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: {} })
    });
  }
  const lang = url.searchParams.get("lang") || "ru-ru";
  const requestedId = String(url.searchParams.get("entry_page_id") || "");
  const german = requestedId === sameRowEntry;
  const page =
    lang === "en-us"
      ? englishPage(requestedId, german ? "" : "Recommended Characters")
      : apiPage(
          requestedId,
          german ? "Empfohlene Figuren" : "Рекомендации по персонажам",
          german ? sameRowHtml : separateRowsHtml
        );
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page } })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

async function readReward(entryId, lang) {
  await context.addCookies([{ name: "mi18nLang", value: lang, domain: ".hoyolab.com", path: "/" }]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=${lang}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForTimeout(3000);
  const result = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (text) => Number(String(text || "").replace(/[^\d]/g, "")) || 0;
    return {
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
        points: number(row.querySelector(".hwgc-rw-points")?.innerText),
        loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
      }))
    };
  });
  await page.close();
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  return result;
}

const separate = await readReward(separateEntry, "ru-ru");
console.log("ARTIFACT SEPARATE ROWS", JSON.stringify(separate));
const separateRecommendations = separate.rows.find(
  (row) => row.name === "Recommended Characters"
);
assert.ok(
  separateRecommendations,
  `Recommended Characters row is missing: ${JSON.stringify(separate.rows)}`
);
assert.equal(
  separateRecommendations.qty,
  "2",
  `two character rows: ${JSON.stringify(separateRecommendations)}`
);
assert.equal(
  separateRecommendations.points,
  100,
  `2 characters × 50: ${JSON.stringify(separateRecommendations)}`
);
assert.equal(
  separateRecommendations.loc,
  80,
  `2 characters × 40 localization: ${JSON.stringify(separateRecommendations)}`
);

const separateDescription = separate.rows.find((row) => row.name === "Story (pushed)");
assert.ok(
  separateDescription,
  `Description row is missing: ${JSON.stringify(separate.rows)}`
);
assert.equal(
  separateDescription.points,
  100,
  `artifact Description costs 100: ${JSON.stringify(separateDescription)}`
);
assert.equal(
  separateDescription.loc,
  100,
  `artifact Description localization is 100: ${JSON.stringify(separateDescription)}`
);

const sameRow = await readReward(sameRowEntry, "de-de");
console.log("ARTIFACT SAME ROW", JSON.stringify(sameRow));
const sameRowRecommendations = sameRow.rows.find(
  (row) => row.name === "Recommended Characters"
);
assert.ok(
  sameRowRecommendations,
  `Localized Recommendations row is missing: ${JSON.stringify(sameRow.rows)}`
);
assert.equal(
  sameRowRecommendations.qty,
  "1",
  `three characters in one row are paid as one row: ${JSON.stringify(sameRowRecommendations)}`
);
assert.equal(
  sameRowRecommendations.points,
  50,
  `one row costs 50: ${JSON.stringify(sameRowRecommendations)}`
);
assert.equal(
  sameRowRecommendations.loc,
  40,
  `one row localization is 40: ${JSON.stringify(sameRowRecommendations)}`
);

await context.close();
console.log("artifact rewards OK");
