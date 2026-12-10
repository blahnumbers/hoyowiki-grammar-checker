import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { tempDir } from "../tests/helpers/extension.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const outDir = path.resolve(__dirname, "..", "store", "screenshots");
fs.mkdirSync(outDir, { recursive: true });
const userDataDir = tempDir("hwgc-shots");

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

const demoId = "990001";
const demoText =
  "Это тестовый текст с ашибкой и ошибками в течении дня. Мы recieve письма и beleive в лучшее.";
const demoHtml = `<!doctype html><html><head><title>Тестовая статья - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Главная / Книги / Тестовая статья</div>
<main>
  <div class="detail-header-common-describe">Короткое описание тестовой статьи для проверки.</div>
  <div class="genshin-entry-child-page-module" id="18_body">
    <div class="entry-common-module-title">Текст</div>
    <div class="et-custom-editor"><p>${demoText}</p></div>
  </div>
</main></body></html>`;

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${demoId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: demoHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) => {
  const url = new URL(route.request().url());
  const id = url.searchParams.get("entry_page_id");
  const page =
    id === demoId
      ? {
          id: demoId,
          name: "Тестовая статья",
          desc: "<p>Короткое описание тестовой статьи для проверки.</p>",
          version: "1",
          menu_name: "Книги",
          modules: [
            {
              id: "18",
              name: "Текст",
              components: [
                {
                  component_id: "customize",
                  data: JSON.stringify({ data: `<p>${demoText}</p>` })
                }
              ]
            }
          ]
        }
      : null;
  return route.fulfill({
    status: page ? 200 : 404,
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

const page = await context.newPage();
page.on("pageerror", () => {});

async function openFloating(url, view) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(5000);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(600);
  await page.evaluate((target) => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector(`[data-action='${target}']`)?.click();
  }, view);
  await page.waitForTimeout(2000);
}

await openFloating("https://wiki.hoyolab.com/pc/genshin/entry/2212?lang=ru-ru", "view-reward");
await page.screenshot({ path: path.join(outDir, "reward-ru-1280x800.png") });

await openFloating(`https://wiki.hoyolab.com/pc/genshin/entry/${demoId}`, "view-check");
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='check']")?.click();
});
await page.waitForFunction(
  () =>
    (document
      .querySelector("#hwgc-root")
      ?.shadowRoot?.querySelectorAll(".hwgc-issue").length || 0) > 0,
  { timeout: 40000 }
).catch(() => {});
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(outDir, "check-ru-1280x800.png") });

await openFloating("https://wiki.hoyolab.com/pc/genshin/entry/2212?lang=en-us", "view-reward");
await page.screenshot({ path: path.join(outDir, "reward-en-1280x800.png") });

await context.close();
console.log("screenshots OK");
