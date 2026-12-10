import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "901105";

const homeHtml = `<!doctype html><html lang="ru"><head><title>HoYoWiki</title></head>
<body><main class="genshin-entry-page"><h1>Добро пожаловать</h1></main></body></html>`;

const entryHtml = `<!doctype html><html lang="ru"><head><title>Тест</title></head>
<body><main class="genshin-entry-page">
  <div class="genshin-entry-child-page-module" id="20_baseInfo">
    <div class="entry-common-module-title">Характеристики</div>
    <div class="et-custom-editor"><p>Тестовая статья.</p></div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Тест",
  menu_name: "Архив NPC",
  desc: "",
  version: "1",
  filter_values: {},
  modules: []
};

const { context, worker } = await launchExtension({
  name: "panel-size",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/home**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: homeHtml })
);
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: entryHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);
const page = await context.newPage();
async function open(url, view) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
  await page.waitForTimeout(400);
  await page.evaluate((v) => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(`[data-action='view-${v}']`)?.click(), view);
  await page.waitForTimeout(2500);
  return page.evaluate(() => {
    const p = document.querySelector("#hwgc-root").shadowRoot.querySelector(".hwgc-panel");
    return { height: Math.round(p.getBoundingClientRect().height), styleHeight: p.style.height };
  });
}
await page.setViewportSize({ width: 1440, height: 1000 });
const stored = () => worker.evaluate(() => chrome.storage.local.get("panelSize"));
await open("https://wiki.hoyolab.com/pc/genshin/home", "reward");
assert.deepEqual(await stored(), {}, "an untouched panel saves no size");
const check = await open(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, "check");
assert.deepEqual(check, { height: 344, styleHeight: "" });
const box = await page.evaluate(() => {
  const r = document.querySelector("#hwgc-root").shadowRoot.querySelector(".hwgc-panel").getBoundingClientRect();
  return { x: r.right - 4, y: r.bottom - 4 };
});
await page.mouse.move(box.x, box.y);
await page.mouse.down();
await page.mouse.move(box.x - 60, box.y + 200, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
assert.deepEqual(await stored(), { panelSize: { width: 380, height: 544 } });
assert.deepEqual(await open("https://wiki.hoyolab.com/pc/genshin/home", "reward"), { height: 544, styleHeight: "544px" });
const corner = await page.evaluate(() => {
  const r = document.querySelector("#hwgc-root").shadowRoot.querySelector(".hwgc-panel").getBoundingClientRect();
  return { x: r.right - 4, y: r.bottom - 4 };
});
await page.mouse.move(corner.x, corner.y);
await page.mouse.down();
await page.mouse.move(corner.x, corner.y - 400, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
assert.deepEqual(await stored(), { panelSize: { width: 380, height: 200 } });
await open(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`, "check");
const tabHeights = await page.evaluate(() =>
  [...document.querySelector("#hwgc-root").shadowRoot.querySelectorAll(".hwgc-tab")].map((tab) => Math.round(tab.getBoundingClientRect().height))
);
assert.deepEqual(tabHeights, [24, 24, 24, 24], "filter tabs are squeezed in a short panel");
await context.close();
console.log("panel size OK");
