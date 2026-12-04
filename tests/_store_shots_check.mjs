import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { tempDir } from "./helpers/extension.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const outDir = path.resolve(__dirname, "..", "store", "screenshots");
const userDataDir = tempDir("hwgc-shots-check");

const demoId = "990001";
const demoText =
  "Древний дракон, существовавший ещё задолго до Заоблачного предела. В давно забытые времена он был преданным соратником Властелина камня, но в конечном счёте отступил и был заточён глубоко под землёй. За долгие тысячелетия его силы иссякли, а бесконечные муки исказили его облик. Глухой лязг оков и утробный драконий рык воспоминаниями разносятся по горным вершинам.";

const pageHtml = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: linear-gradient(160deg, #1c2331 0%, #161c28 55%, #121722 100%);
    color: #e7ecf5;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
  }
  .top {
    height: 56px; display: flex; align-items: center; gap: 18px; padding: 0 22px;
    background: #10151f; border-bottom: 1px solid #232c3d;
  }
  .brand { font-weight: 800; font-size: 17px; color: #eef3fc; letter-spacing: .2px; }
  .brand span { color: #8ea6ff; }
  .game { font-size: 13px; color: #aab6c9; background: #1a2231; border: 1px solid #2a3548; border-radius: 8px; padding: 5px 10px; }
  .search {
    flex: 1; max-width: 430px; height: 30px; border-radius: 999px;
    background: #19202c; border: 1px solid #2a3548; color: #7f8ca3;
    display: flex; align-items: center; padding: 0 12px; font-size: 12px;
  }
  .lang { margin-left: auto; font-size: 12px; color: #aab6c9; border: 1px solid #2a3548; border-radius: 8px; padding: 5px 9px; }
  .crumb { padding: 22px 0 10px; font-size: 12px; color: #8b98ad; }
  .wrap { padding: 0 44px 40px; max-width: 980px; }
  h1 { margin: 0 0 6px; font-size: 30px; letter-spacing: .2px; }
  .tag {
    display: inline-block; font-size: 11px; color: #cfd8e8; background: #232c3d;
    border-radius: 6px; padding: 3px 8px; margin-bottom: 12px;
  }
  .desc { font-size: 14px; line-height: 1.7; color: #c9d3e3; max-width: 760px; }
  .desc p { margin: 0 0 10px; }
  .card {
    margin-top: 22px; background: rgba(35, 44, 61, .55); border: 1px solid #2b364a;
    border-radius: 12px; padding: 16px 18px;
  }
  .card h2 { margin: 0 0 12px; font-size: 16px; color: #eef3fc; }
  .row { display: flex; gap: 18px; font-size: 13px; padding: 7px 0; border-top: 1px solid #2b364a; }
  .row:first-of-type { border-top: 0; }
  .key { width: 150px; color: #8b98ad; }
  .val { color: #dbe4f2; }
  .hero {
    margin-top: 22px; height: 150px; border-radius: 12px;
    background: radial-gradient(420px 180px at 30% 40%, #3a4a6b, #1a2130 70%);
    border: 1px solid #2b364a;
  }
</style></head>
<body>
  <div class="top">
    <div class="brand">HoYo<span>Wiki</span></div>
    <div class="game">Genshin Impact</div>
    <div class="search">Поиск</div>
    <div class="lang">RU</div>
  </div>
  <div class="wrap">
    <div class="crumb">Главная / Враги и монстры / Аждаха</div>
    <h1>Аждаха</h1>
    <div class="tag">Враги, достойные упоминания</div>
    <div class="desc"><p>${demoText}</p></div>
    <div class="card">
      <h2>Характеристики</h2>
      <div class="row"><div class="key">Имя:</div><div class="val">Аждаха</div></div>
      <div class="row"><div class="key">Тип:</div><div class="val">Враги, достойные упоминания</div></div>
      <div class="row"><div class="key">Регион:</div><div class="val">Ли Юэ</div></div>
    </div>
    <div class="hero"></div>
  </div>
</body></html>`;

const apiPage = {
  id: demoId,
  name: "Аждаха",
  desc: `<p>${demoText}</p>`,
  version: "1",
  menu_name: "Враги и монстры",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: `<p>${demoText}</p>` }) }
      ]
    }
  ]
};

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  locale: "ru-RU",
  viewport: { width: 1280, height: 800 },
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
  await chrome.storage.sync.set({ autoCheck: false, grammar: true, spelling: true, terms: true });
});

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${demoId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage } })
  })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
page.on("pageerror", () => {});
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${demoId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(2400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(500);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-check']")?.click();
  root?.querySelector("[data-action='check']")?.click();
});
await page.waitForFunction(
  () =>
    (document
      .querySelector("#hwgc-root")
      ?.shadowRoot?.querySelectorAll(".hwgc-issue").length || 0) > 0,
  { timeout: 40000 }
).catch(() => {});
await page.waitForTimeout(1600);
await page.mouse.move(300, 760);
await page.screenshot({ path: path.join(outDir, "check-ru-1280x800.png") });
await context.close();
console.log("check screenshot OK");
