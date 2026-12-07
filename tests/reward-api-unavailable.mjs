// The article view scores the API page only.  A failed request is asked
// again; when the page never arrives, the panel says the data could not be
// loaded instead of estimating from the rendered page.
import assert from "node:assert/strict";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";

const articleHtml = `<!doctype html><html lang="ru"><head><title>Статья - HoYoWiki</title></head>
<body><main>
  <div class="breadcrumb">Главная / Книги / Статья</div>
  <div class="genshin-entry-child-page-module" id="18_customize">
    <div class="entry-common-module-title">Текст</div>
    <div class="et-custom-editor"><p>Текст статьи на странице.</p></div>
  </div>
</main></body></html>`;

const apiPage = (id) => ({
  id,
  name: "Статья",
  menu_name: "Книги",
  version: "1",
  desc: "<p>Описание статьи.</p>",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>Текст статьи на странице.</p>" }) }]
    }
  ]
});

const { context } = await launchExtension({
  name: "reward-api-unavailable",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: articleHtml })
);
// 900991 fails once, then answers; 900992 never answers.
const calls = {};
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const id = url.searchParams.get("entry_page_id");
  let payload = { retcode: -1, message: "unavailable", data: null };
  if (url.pathname.endsWith("/entry_page_v2") && url.searchParams.get("lang") === "ru-ru") {
    calls[id] = (calls[id] || 0) + 1;
    if (id === "900991" && calls[id] > 1) payload = { retcode: 0, message: "OK", data: { page: apiPage(id) } };
  }
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const panelText = (page) =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return {
      cards: root?.querySelectorAll(".hwgc-rw-mod").length || 0,
      list: (root?.querySelector("[data-rw='list']")?.innerText || "").replace(/\s+/g, " ")
    };
  });

const errors = [];
{
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/900991", { waitUntil: "domcontentloaded" });
  await openRewardPanel(page);
  await page.waitForFunction(
    () => (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-rw-mod").length || 0) > 0,
    null,
    { timeout: 15000 }
  );
  const state = await panelText(page);
  console.log("RECOVERED", calls["900991"], JSON.stringify(state).slice(0, 200));
  assert.ok(calls["900991"] >= 2, "страница API не запрошена повторно");
  await page.close();
}
{
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/900992", { waitUntil: "domcontentloaded" });
  await openRewardPanel(page);
  await page.waitForFunction(
    () => /Не удалось загрузить данные/.test(document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-rw='list']")?.innerText || ""),
    null,
    { timeout: 20000 }
  );
  const state = await panelText(page);
  console.log("UNAVAILABLE", calls["900992"], JSON.stringify(state).slice(0, 240));
  assert.equal(state.cards, 0, "без данных API разделы не оцениваются по странице");
  await page.close();
}

assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
await context.close();
console.log("reward api unavailable OK");
