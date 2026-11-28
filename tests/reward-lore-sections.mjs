import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-lore-sections-"));

const scenarios = {
  // Moon-Prayer Night: Events is a lore section, the sheet reward is 2100.
  "9096": {
    name: "Moon-Prayer Night",
    html: `<!doctype html><html><body>
      <div class="breadcrumb">Home / Definitions / Moon-Prayer Night</div>
      <main>
        <div class="genshin-entry-child-page-module" id="50_events">
          <div class="entry-common-module-title">Events</div>
          <div class="et-custom-editor"><p>The night when the moon prays and old stories return to the islands of Nod-Krai.</p></div>
        </div>
      </main></body></html>`,
    modules: [
      {
        id: "50",
        name: "Events",
        components: [
          {
            component_id: "customize",
            data: JSON.stringify({
              data: "<p>The night when the moon prays and old stories return to the islands of Nod-Krai.</p>"
            })
          }
        ]
      }
    ]
  },
  // Mondstadt Archon Quests: two lore rows (1000 + 1400) are summed.
  "3796": {
    name: "Mondstadt Archon Quests",
    html: `<!doctype html><html><body>
      <div class="breadcrumb">Home / Nations / Mondstadt Archon Quests</div>
      <main>
        <div class="genshin-entry-child-page-module" id="95_archon">
          <div class="entry-common-module-title">Archon Quests</div>
          <div class="et-custom-editor"><p>Three Mondstadt Archon Quests and the Paralogism chapter.</p></div>
        </div>
      </main></body></html>`,
    menu: "Nations",
    modules: [
      {
        id: "95",
        name: "Archon Quests",
        components: [
          {
            component_id: "customize",
            data: JSON.stringify({
              data: "<p>Three Mondstadt Archon Quests and the Paralogism chapter.</p>"
            })
          }
        ]
      }
    ]
  },
  // Hiisi Island: separate "Subareas" (3000) and "Lore" (3100) rewards.
  "8826": {
    name: "Hiisi Island",
    html: `<!doctype html><html><body>
      <div class="breadcrumb">Home / Definitions / Hiisi Island</div>
      <main>
        <div class="genshin-entry-child-page-module" id="50_locations">
          <div class="entry-common-module-title">Locations</div>
          <div class="et-custom-editor"><p>Hiisi Island is split into several subareas with their own names and stories.</p></div>
        </div>
        <div class="genshin-entry-child-page-module" id="51_lore">
          <div class="entry-common-module-title">Lore</div>
          <div class="et-custom-editor"><p>The long history of Hiisi Island and the people who lived there.</p></div>
        </div>
      </main></body></html>`,
    modules: [
      {
        id: "50",
        name: "Locations",
        components: [
          {
            component_id: "customize",
            data: JSON.stringify({
              data: "<p>Hiisi Island is split into several subareas with their own names and stories.</p>"
            })
          }
        ]
      },
      {
        id: "51",
        name: "Lore",
        components: [
          {
            component_id: "customize",
            data: JSON.stringify({
              data: "<p>The long history of Hiisi Island and the people who lived there.</p>"
            })
          }
        ]
      }
    ]
  }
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
await context.addCookies([
  { name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }
]);

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) => {
  const id = new URL(route.request().url()).pathname.match(/\/entry\/(\d+)/)?.[1];
  const scenario = scenarios[id];
  if (!scenario) return route.fulfill({ status: 404, body: "not found" });
  return route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: scenario.html
  });
});
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) => {
  const id = new URL(route.request().url()).searchParams.get("entry_page_id");
  const scenario = scenarios[id];
  if (!scenario) return route.fulfill({ status: 404, body: "not found" });
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      retcode: 0,
      message: "OK",
      data: {
        page: {
          id,
          name: scenario.name,
          desc: "",
          version: "1",
          menu_name: scenario.menu || "Definitions",
          modules: scenario.modules
        }
      }
    })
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
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

async function openReward(id) {
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${id}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(2400);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForTimeout(1800);
}

async function read() {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      totals: [...root.querySelectorAll(".hwgc-rw-total")].map((item) => item.innerText),
      modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
        title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
        rows: [...card.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
          name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
          points: row.querySelector(".hwgc-rw-points")?.innerText || ""
        }))
      }))
    };
  });
}
const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;

await openReward("9096");
const moon = await read();
console.log("MOON", JSON.stringify(moon));
assert.ok(number(moon.totals[0]) >= 2100, `Events lore reward: ${moon.totals[0]}`);
assert.ok(number(moon.totals[1]) >= 2100, `Events lore localization: ${moon.totals[1]}`);
const events = moon.modules.find((module) => /Events/i.test(module.title));
assert.ok(events, "Events module is missing");
assert.equal(number(events.rows[0]?.points), 2100, "Events must use the Lore sheet value");

await openReward("3796");
const archon = await read();
console.log("ARCHON", JSON.stringify(archon));
const archonModule = archon.modules.find((module) => /Archon Quests/i.test(module.title));
assert.ok(archonModule, "Archon Quests module is missing");
assert.equal(
  number(archonModule.rows[0]?.points),
  2400,
  "Archon Quests must sum 1000 + 1400 from the Lore sheet"
);

await openReward("8826");
const hiisi = await read();
console.log("HIISI", JSON.stringify(hiisi));
const locations = hiisi.modules.find((module) => /Locations|Areas/i.test(module.title));
const lore = hiisi.modules.find((module) => /Lore/i.test(module.title));
assert.ok(locations && lore, "Locations/Lore modules are missing");
assert.equal(number(locations.rows[0]?.points), 3000, "Subareas reward must be 3000");
assert.equal(number(lore.rows[0]?.points), 3100, "Lore reward must be 3100");
assert.ok(number(hiisi.totals[0]) >= 6100, `Hiisi total: ${hiisi.totals[0]}`);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("lore sections OK");
