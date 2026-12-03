import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-npc-sections-"));
const entryId = "901105";

const detailsHtml = `
  <h3>Relaciones</h3>
  <table><tbody>
    <tr><td>Rhinedottir</td><td>Una relación importante.</td></tr>
    <tr><td>Tsaritsa</td><td>Otra relación importante.</td></tr>
  </tbody></table>
  <h3>Misiones relacionadas</h3>
  <table><tbody><tr><td>Misión de prueba</td></tr></tbody></table>
  <h3>Libros y objetos relacionads</h3>
  <table><tbody><tr><td>Libro de prueba</td></tr></tbody></table>`;

const mentionsHtml = `
  <table><tbody>
    <tr><td><div class="common-game-icon">Rhinedottir</div><div class="common-game-icon">Tsaritsa</div></td></tr>
    <tr><td>
      <p><strong>Di?logo de prueba</strong></p>
      <p>Rhinedottir: Primera menci?n sobre el pasado de Anastasia.</p>
      <p>Tsaritsa: Segunda menci?n sobre el pasado de Anastasia.</p>
    </td></tr>
    <tr><td><p>Rhinedottir: Tercera menci?n separada por un salto de l?nea.<br>Tsaritsa: Cuarta menci?n separada por un salto de l?nea.</p></td></tr>
  </tbody></table>`;

const pageHtml = `<!doctype html><html lang="es"><head><title>Tercer Descendido</title></head>
<body><main class="genshin-entry-page">
  <div class="detail-header-common-describe">Descripción del PNJ.</div>
  <div class="genshin-entry-child-page-module" id="20_baseInfo">
    <div class="entry-common-module-title">Atributos</div>
    <div class="et-custom-editor">Nombre: Tercer Descendido</div>
  </div>
  <div class="genshin-entry-child-page-module" id="23_gallery_character">
    <div class="entry-common-module-title">Galería</div>
    <div class="et-custom-editor"><img src="https://example.com/npc.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="36_customize">
    <div class="entry-common-module-title">Propiedades</div>
    <div class="et-custom-editor">${detailsHtml}</div>
  </div>
  <div class="genshin-entry-child-page-module" id="93_customize">
    <div class="entry-common-module-title">Menciones</div>
    <div class="et-custom-editor">${mentionsHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Tercer Descendido",
  desc: "<p>Descripción del PNJ.</p>",
  version: "1",
  menu_name: "NPC Archive",
  modules: [
    {
      id: "20",
      name: "Atributos",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [{ key: "Nombre", value: ["Tercer Descendido"] }] }) }]
    },
    {
      id: "23",
      name: "Galería",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({ list: [{ key: "A", img: "https://example.com/npc.png", imgDesc: "" }] })
        }
      ]
    },
    {
      id: "25",
      name: "Información adicional",
      components: [
        {
          component_id: "textual_research",
          data: JSON.stringify({ list: [{ title: "Información", desc: "Dato adicional." }] })
        }
      ]
    },
    {
      id: "36",
      name: "Propiedades",
      components: [{ component_id: "customize", data: JSON.stringify({ data: detailsHtml }) }]
    },
    {
      id: "93",
      name: "Menciones",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mentionsHtml }) }]
    }
  ]
};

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
await context.addCookies([{ name: "mi18nLang", value: "es-es", domain: ".hoyolab.com", path: "/" }]);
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
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=es-es`, {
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
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
    cls: node.className,
    value: number(node.innerText)
  }));
  return {
    original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
    localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      qty: row.querySelector(".hwgc-rw-qty-static")?.innerText || "",
      points: number(row.querySelector(".hwgc-rw-points")?.innerText),
      loc: number(row.querySelector(".hwgc-rw-loc")?.innerText)
    }))
  };
});

console.log("NPC SECTIONS", JSON.stringify(result));
const row = (name) => result.rows.find((item) => item.name === name);
assert.equal(row("Relationships")?.qty, "2", `two relationships expected: ${JSON.stringify(result.rows)}`);
assert.equal(row("Relationships")?.points, 60, `2 × 30 relationships: ${JSON.stringify(result.rows)}`);
assert.equal(row("Relationships")?.loc, 40, `2 × 20 relationships localization: ${JSON.stringify(result.rows)}`);
assert.equal(
  result.rows.filter((item) => item.name === "Related Items/Related Quests").length,
  2,
  `both related sections expected: ${JSON.stringify(result.rows)}`
);
assert.equal(row("Mentions")?.qty, "2", `icon/name-only rows and the title must not count; each dialogue block counts once: ${JSON.stringify(result.rows)}`);
assert.equal(row("Mentions")?.points, 80, `2 mention blocks ? 40: ${JSON.stringify(result.rows)}`);
assert.equal(row("Mentions")?.loc, 60, `2 mention blocks ? 30 localization: ${JSON.stringify(result.rows)}`);
assert.ok(
  result.rows.some((item) => item.name === "Additional Information" && item.points === 30 && item.loc === 20),
  `Additional Information must be 30 / 20: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("npc sections OK");
