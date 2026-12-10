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

const BASE_CSS = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    background: #eef1f7;
    color: #1f2733;
  }
  .top {
    height: 56px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 24px;
    background: #fff;
    border-bottom: 1px solid #e2e7f0;
  }
  .brand { font-weight: 800; font-size: 17px; letter-spacing: .2px; color: #2a3category; }
  .brand { color: #2a3550; }
  .brand span { color: #6d82ed; }
  .crumb { color: #7c8aa0; font-size: 13px; }
  .pill {
    margin-left: auto;
    font-size: 12px;
    color: #5b6b85;
    background: #f0f3fa;
    border: 1px solid #e0e6f2;
    border-radius: 999px;
    padding: 4px 10px;
  }
  .wrap { display: flex; gap: 18px; padding: 18px 24px; align-items: flex-start; }
  .side {
    width: 196px;
    background: #fff;
    border: 1px solid #e2e7f0;
    border-radius: 12px;
    padding: 12px;
    font-size: 13px;
  }
  .side h4 { margin: 0 0 8px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #93a0b6; }
  .side a {
    display: block;
    padding: 7px 9px;
    margin-bottom: 2px;
    border-radius: 7px;
    color: #43536e;
    text-decoration: none;
  }
  .side a.active { background: #eaf0ff; color: #3c56c9; font-weight: 600; }
  .canvas { flex: 1; max-width: 840px; }
  .card {
    background: #fff;
    border: 1px solid #e2e7f0;
    border-radius: 12px;
    padding: 16px 18px;
    box-shadow: 0 1px 2px rgba(24, 39, 75, .04);
    margin-bottom: 14px;
  }
  .card-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid #eef1f7;
    margin-bottom: 12px;
  }
  .card-title { font-weight: 700; font-size: 15px; }
  .tag { font-size: 11px; color: #5b6b85; background: #f2f5fb; border-radius: 6px; padding: 2px 7px; }
  .btn {
    margin-left: auto;
    border: 0;
    border-radius: 8px;
    padding: 7px 14px;
    font-size: 13px;
    font-weight: 650;
    color: #fff;
    background: #6d82ed;
    cursor: pointer;
  }
  .btn.ghost { background: #f0f3fa; color: #43536e; }
  .muted { color: #8b98ad; font-size: 12px; }
  .article-title { margin: 0 0 4px; font-size: 22px; }
  .text { font-size: 14px; line-height: 1.65; color: #2c3646; }
  .text p { margin: 0 0 8px; }
`;

async function launch() {
  const userDataDir = tempDir("hwgc-shots-reward");
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    viewport: { width: 1280, height: 800 },
    locale: "ru-RU",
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
  return context;
}

async function openPanel(page, view = "reward") {
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(600);
  await page.evaluate((target) => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector(`[data-action='${target}']`)?.click();
  }, view);
  await page.waitForTimeout(2200);
}

// ---------------------------------------------------------------- editor ---
const editorId = "900555";
const editorHtml = `<!doctype html><html lang="ru"><head><style>
${BASE_CSS}
.ed-module-btn-edit {
  margin-left: auto;
  width: 24px; height: 24px; display: grid; place-items: center;
  border-radius: 6px; background: #f0f3fa; color: #6d82ed; cursor: pointer; font-size: 13px;
}
.ed-module-btn { margin-left: 8px; }
.et-button {
  border: 0; border-radius: 8px; padding: 7px 14px; font-size: 13px; font-weight: 650;
  color: #fff; background: #6d82ed; cursor: pointer;
}
.ed-module-filter { display: flex; gap: 6px; margin-left: 10px; }
.c-entry-tag-item {
  font-size: 11px; color: #5b6b85; background: #f2f5fb;
  border: 1px solid #e3e9f4; border-radius: 999px; padding: 2px 8px;
}
.ProseMirror {
  min-height: 74px; border: 1px dashed #dfe5f0; border-radius: 8px;
  padding: 10px 12px; font-size: 14px; line-height: 1.65; color: #2c3646; background: #fcfdff;
}
.section-label { margin: 18px 0 8px; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: #93a0b6; }
</style></head>
<body>
  <div class="top">
    <div class="brand">HoYo<span>Wiki</span></div>
    <div class="crumb">Книги / Тестовая статья</div>
    <div class="pill">Редактор · Режим исправлений</div>
  </div>
  <div class="wrap">
    <aside class="side">
      <h4>Статья</h4>
      <a class="active" href="#">Текст</a>
      <a href="#">Характеристики</a>
      <a href="#">Галерея</a>
      <a href="#">Подробности</a>
      <a href="#">Лор</a>
      <h4 style="margin-top:14px">Действия</h4>
      <a href="#">Предпросмотр</a>
      <a href="#">История версий</a>
      <a href="#">Отправить на проверку</a>
    </aside>
    <main class="canvas">
      <div class="card">
        <div class="card-head">
          <div>
            <h1 class="article-title">Тестовая статья</h1>
            <div class="muted">Книги · последняя версия 100 · en-us → ru-ru</div>
          </div>
          <button class="btn ghost">Сохранить</button>
          <button class="btn">Отправить</button>
        </div>
        <div class="text"><p>Короткое описание статьи в шапке.</p></div>
      </div>
      <div class="section-label">Модули статьи</div>
      <div class="ed-module" id="18_body">
        <div class="ed-module-wrapper card">
          <div class="ed-module-top card-head">
            <div class="ed-module-title card-title">Текст</div>
            <div class="tag">#18</div>
            <div class="ed-module-btn-edit">✎</div>
            <div class="ed-module-filter">
              <span class="c-entry-tag-item">Сюжет</span>
            </div>
            <div class="ed-module-btn"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
          <div class="ed-module-content">
            <div class="ProseMirror" id="body-text">Основной текст статьи.</div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-head">
          <div class="card-title">Галерея</div>
          <div class="tag">#82</div>
          <div class="muted" style="margin-left:auto">2 изображения</div>
        </div>
        <div class="text"><p>Превью галереи и подписи к изображениям.</p></div>
      </div>
    </main>
  </div>
</body></html>`;
const editorApi = {
  id: editorId,
  name: "Тестовая статья",
  desc: "<p>Короткое описание статьи.</p>",
  version: "1",
  menu_name: "Книги",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Основной текст статьи.</p>" })
        }
      ]
    }
  ]
};

{
  const context = await launch();
  await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
  );
  await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ retcode: 0, message: "OK", data: { page: editorApi } })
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
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${editorId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(3000);
  await openPanel(page, "reward");
  await page.evaluate(() => {
    document.querySelector(".ed-module-btn-edit")?.click();
    document.querySelector("#body-text").textContent =
      "Обновлённый текст статьи, добавленный писателем в режиме редактирования: новая сцена, реплики и описание локации.";
    document.querySelector(".ed-module-btn .et-button[level='1']")?.click();
  });
  await page.waitForFunction(
    () => {
      const root = document.querySelector("#hwgc-root")?.shadowRoot;
      const total = root?.querySelector(".hwgc-rw-total")?.innerText || "";
      return Number(String(total).replace(/\D/g, "")) >= 60;
    },
    { timeout: 10000 }
  );
  await page.mouse.move(640, 780);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(outDir, "editor-delta-ru-1280x800.png") });
  await context.close();
}

// ----------------------------------------------------------------- audit ---
const auditId = "testaudit123456";
const auditEntryId = "13739";
const baseInfo = JSON.stringify({ list: [{ key: "Имя:", value: ["<p>Test entry</p>"] }] });
const oldGallery = JSON.stringify({
  list: [
    { key: "A", img: "https://example.com/a.png", imgDesc: "" },
    { key: "B", img: "https://example.com/b.png", imgDesc: "" }
  ]
});
const newGallery = JSON.stringify({
  list: [
    { key: "A", img: "https://example.com/a.png", imgDesc: "" },
    { key: "B", img: "https://example.com/b.png", imgDesc: "" },
    { key: "C", img: "https://example.com/c.png", imgDesc: "" }
  ]
});
const oldCustom = JSON.stringify({
  data: `<h3>Связи</h3><p><custom-entry name="Rel A" epid="1" amount="0"></custom-entry></p><h3>Связанные задания</h3><p><custom-entry name="Quest A" epid="2" amount="0"></custom-entry></p>`
});
const newCustom = JSON.stringify({
  data: `<h3>Связи</h3><p><custom-entry name="Rel A" epid="1" amount="0"></custom-entry><custom-entry name="Rel B" epid="3" amount="0"></custom-entry></p><h3>Связанные задания</h3><p><custom-entry name="Quest A" epid="2" amount="0"></custom-entry><custom-entry name="Quest B" epid="4" amount="0"></custom-entry></p><h3>Связанные предметы</h3><p><custom-entry name="Item A" epid="5" amount="0"></custom-entry></p>`
});
function makePage(name, version, gallery, custom) {
  return {
    id: auditEntryId,
    name,
    desc: "<p>Описание статьи.</p>",
    version,
    menu_name: "NPC Archive",
    modules: [
      { id: "10071", name: "Характеристики", components: [{ component_id: "baseInfo", data: baseInfo }] },
      { id: "10072", name: "Галерея", components: [{ component_id: "gallery_character", data: gallery }] },
      { id: "10073", name: "Временная шкала", components: [{ component_id: "timeline", data: "" }] },
      { id: "10074", name: "Подробности", components: [{ component_id: "customize", data: custom }] }
    ]
  };
}
const oldPage = makePage("Test entry", "100", oldGallery, oldCustom);
const newPage = makePage("Test entry", "200", newGallery, newCustom);
const defaults = (first, add) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(first), max_score: String(first) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(add) }
];
const scores = {
  scores: [
    { module_id: "0", module_name: "Abstract", default_scores: defaults(10, 10) },
    { module_id: "10071", module_name: "Attributes", default_scores: defaults(10, 10) },
    { module_id: "10072", module_name: "Gallery", default_scores: defaults(20, 20) },
    { module_id: "10073", module_name: "Timeline", default_scores: defaults(0, 100) },
    { module_id: "10074", module_name: "Properties", default_scores: defaults(50, 500) }
  ]
};

const entryHtml = `<!doctype html><html lang="ru"><head><style>
${BASE_CSS}
body { background: #fff; }
.entry { padding: 18px 20px; }
.entry h1 { margin: 0 0 6px; font-size: 21px; }
.entry .meta { color: #8b98ad; font-size: 12px; margin-bottom: 14px; }
.entry h3 { font-size: 14px; margin: 14px 0 6px; color: #3b4a63; }
.entry p { margin: 0 0 8px; font-size: 13px; line-height: 1.6; color: #2c3646; }
.entry custom-entry {
  display: inline-block; background: #f2f5fb; border: 1px solid #e3e9f4;
  border-radius: 6px; padding: 3px 8px; margin-right: 6px; font-size: 12px; color: #43536e;
}
</style></head>
<body><div class="entry">
  <h1>Test entry</h1>
  <div class="meta">Новая версия · 200 · NPC Archive</div>
  <h3>Связи</h3>
  <p><custom-entry>Rel A</custom-entry><custom-entry>Rel B</custom-entry></p>
  <h3>Связанные задания</h3>
  <p><custom-entry>Quest A</custom-entry><custom-entry>Quest B</custom-entry></p>
  <h3>Связанные предметы</h3>
  <p><custom-entry>Item A</custom-entry></p>
</div></body></html>`;

{
  const auditHtml = `<!doctype html><html><head><style>
${BASE_CSS}
.audit-head { padding: 16px 24px 0; }
.audit-head h1 { margin: 0 0 4px; font-size: 22px; }
.diff-chips { display: flex; align-items: center; gap: 8px; margin: 10px 0 14px; }
.chip {
  font-size: 12px; border-radius: 999px; padding: 3px 10px;
  background: #f2f5fb; color: #5b6b85; border: 1px solid #e3e9f4;
}
.chip.new { background: #eaf7ef; color: #2c7a4b; border-color: #cfe9d9; }
.arrow { color: #93a0b6; font-size: 13px; }
.frame-card {
  margin: 0 24px 24px; background: #fff; border: 1px solid #e2e7f0;
  border-radius: 12px; overflow: hidden; box-shadow: 0 1px 2px rgba(24,39,75,.05);
}
.frame-card iframe { display: block; width: 100%; height: 420px; border: 0; }
</style></head>
<body>
  <div class="top">
    <div class="brand">HoYo<span>Wiki</span></div>
    <div class="crumb">Аудит / Test entry / Сравнение версий</div>
    <div class="pill">Проверка версии 200</div>
  </div>
  <div class="audit-head">
    <h1>Сравнение версий статьи</h1>
    <div class="muted">Изменения, которые предлагает автор: 2 модуля, 4 записи.</div>
    <div class="diff-chips">
      <span class="chip">Версия 100 · опубликовано</span>
      <span class="arrow">→</span>
      <span class="chip new">Версия 200 · на проверке</span>
    </div>
  </div>
  <div class="frame-card">
    <iframe id="auditContentIframe" src="/pc/genshin/entry/${auditEntryId}?audit_lang=ru-ru"></iframe>
  </div>
</body></html>`;

  const context = await launch();
  await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: auditHtml
    })
  );
  await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: entryHtml
    })
  );
  await context.route("https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/**", (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    let payload;
    if (pathname.endsWith("/get_audit_content")) {
      payload = { retcode: 0, message: "OK", data: { page: newPage, audit_scores: {} } };
    } else if (pathname.endsWith("/entry_page_v2")) {
      payload = { retcode: 0, message: "OK", data: { page: oldPage } };
    } else if (pathname.endsWith("/score/default_module_score")) {
      payload = { retcode: 0, message: "OK", data: scores };
    } else {
      payload = { retcode: -1, message: "unexpected" };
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
  page.on("pageerror", () => {});
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(3000);
  await openPanel(page, "reward");
  await page.waitForFunction(
    () =>
      Boolean(
        document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(".hwgc-rw-mod.audit")
      ),
    { timeout: 30000 }
  );
  await page.mouse.move(640, 780);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(outDir, "audit-ru-1280x800.png") });
  await context.close();
}

console.log("reward screenshots OK");
