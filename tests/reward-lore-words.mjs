import assert from "node:assert/strict";
import os from "node:os";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";

const entryId = "901109";

// The heading is a word too: 99 + "Лор" = 100 words.
const ruWords = Array.from({ length: 99 }, (_, index) => `слово${index + 1}`).join(" ");
const enWords = Array.from({ length: 50 }, (_, index) => `word${index + 1}`).join(" ");
const ruHtml = `<h1>Лор</h1><p>${ruWords}</p>`;
const enHtml = `<h1>Lore</h1><p>${enWords}</p>`;

const pageHtml = (lang) => `<!doctype html><html lang="${lang}"><head><title>Лор-тест</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Главная / Архив NPC / Лор-тест</div>
  <div class="genshin-entry-child-page-module" id="68_customize">
    <div class="entry-common-module-title">${lang === "en-us" ? "Lore" : "Лор"}</div>
    <div class="et-custom-editor">${lang === "en-us" ? enHtml : ruHtml}</div>
  </div>
</main></body></html>`;

const apiPage = (lang) => ({
  id: entryId,
  name: "Лор-тест",
  menu_name: "Архив NPC",
  desc: "",
  version: "1",
  icon_url: "https://act-upload.hoyoverse.com/event-ugc-hoyowiki/2026/01/01/237301566/icon.png",
  modules: [
    {
      id: "68",
      name: lang === "en-us" ? "Lore" : "Лор",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: lang === "en-us" ? enHtml : ruHtml })
        }
      ]
    }
  ]
});

const { context, worker } = await launchExtension({
  name: "lore-words",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) => {
  const lang = new URL(route.request().url()).searchParams.get("lang") || "ru-ru";
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: pageHtml(lang)
  });
});
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  if (url.pathname.endsWith("/entry_page_v2")) {
    const lang = url.searchParams.get("lang") || "ru-ru";
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage(lang) } })
    });
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: {} })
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await openRewardPanel(page);

const readReward = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (value) => Number(value) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.getAttribute("data-rw-min"))
    }));
    return {
      original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
      localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      }))
    };
  });

// The article view has no author: an icon uploaded by 237301566 does not
// make the lore theirs (owner, 2026-12-08), and nothing switches lore to
// words by hand.  The word rates are checked where the writer is known:
// editor-lore-words*.mjs (the signed-in account), audit-lore-events.mjs
// (the submission's author).
for (const lang of ["ru-ru", "en-us"]) {
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=${lang}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await openRewardPanel(page);
  await page.waitForTimeout(800);
  const reward = await readReward();
  const panel = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return { text: root.textContent || "", toggle: Boolean(root.querySelector("[data-rw-kind='special-lore']")) };
  });
  console.log("LORE", lang, JSON.stringify(reward));
  assert.ok(
    !reward.rows.some((row) => /\(by words\)|\(по словам\)/.test(row.name)),
    `${lang}: lore paid by words in the article view: ${JSON.stringify(reward.rows)}`
  );
  assert.equal(panel.toggle, false, `${lang}: a lore-by-words switch is shown`);
  assert.ok(!panel.text.includes("237301566"), `${lang}: the writer's id is shown`);
}
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("lore words OK");
