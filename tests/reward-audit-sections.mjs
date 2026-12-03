import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-sections-"));

const entries = {};

function makeEntry(id, menu, name, modules, filters = []) {
  const body = modules
    .map(
      (module) =>
        `<div class="genshin-entry-child-page-module" id="${module.id}_${module.key || "module"}">` +
        `<div class="entry-common-module-title">${module.title}</div>` +
        `<div class="et-custom-editor">${module.html || ""}</div>` +
        `</div>`
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><title>${name}</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / ${menu} / ${name}</div>
  <div class="detail-header-common-describe">Test article.</div>
  ${body}
</main></body></html>`;
  const page = {
    id,
    name,
    menu_name: menu,
    desc: "<p>Test article.</p>",
    version: "1",
    filter_values: {
      test: {
        value_types: filters.map((filterId) => ({
          id: String(filterId),
          value: "",
          mi18n_key: ""
        }))
      }
    },
    modules: modules.map((module) => ({
      id: String(module.id),
      name: module.title,
      components: [
        {
          component_id: module.component || "customize",
          data: JSON.stringify(
            module.component === "baseInfo"
              ? { list: [] }
              : module.component === "gallery_character"
                ? {
                    list: [
                      {
                        key: "A",
                        img: "https://example.com/audit.png",
                        imgDesc: ""
                      }
                    ]
                  }
                : module.component === "talent"
                  ? { list: module.items || [] }
                  : { data: module.html || "" }
          )
        }
      ]
    }))
  };
  entries[id] = { html, page };
}

const table = (rows = 1, cells = 2) =>
  `<table><tbody>${Array.from({ length: rows }, (_, row) =>
    `<tr>${Array.from({ length: cells }, (_, cell) =>
      `<td>Cell ${row + 1}-${cell + 1}</td>`
    ).join("")}</tr>`
  ).join("")}</tbody></table>`;

makeEntry("903301", "Enemy and Monster Cards", "Test Enemy Card", [
  { id: "62", title: "Attributes", component: "baseInfo" },
  {
    id: "63",
    title: "Skills",
    component: "talent",
    items: [{ name: "Skill A" }, { name: "Skill B" }],
    html: table(2)
  },
  {
    id: "64",
    title: "Gallery",
    component: "gallery_character",
    html: '<img src="https://example.com/audit.png">'
  }
]);

makeEntry("903302", "Story Quests", "Test Story Quest", [
  { id: "1", title: "Attributes", component: "baseInfo" },
  {
    id: "117",
    title: "Quest Information",
    html:
      "<h3>Properties</h3>" +
      table(2) +
      "<h3>Starting Location</h3>" +
      table(1) +
      "<h3>Quest Objectives</h3>" +
      table(2)
  }
]);

makeEntry("903303", "Books", "Test Book", [
  { id: "17", title: "Attributes", component: "baseInfo" },
  {
    id: "42",
    title: "Contents",
    html:
      "<h3>Vol. 1</h3><p>A long book text.</p>" +
      "<h3>Vol. 2</h3><p>More book text.</p>" +
      table(2)
  }
]);

makeEntry("903304", "Offering System", "Test Offering", [
  { id: "1", title: "Attributes", component: "baseInfo" },
  {
    id: "2",
    title: "Additional Capabilities",
    html: "<h3>Additional Capabilities</h3>" + table(3)
  }
]);

makeEntry(
  "903305",
  "Teyvat's Resources",
  "Test Event Rewards",
  [
    { id: "13", title: "Attributes", component: "baseInfo" },
    {
      id: "41",
      title: "Event Rewards",
      html: table(4) + table(4)
    }
  ],
  ["4229"]
);

makeEntry(
  "903306",
  "Teyvat's Resources",
  "Test Event Shop",
  [
    { id: "13", title: "Attributes", component: "baseInfo" },
    {
      id: "41",
      title: "Properties",
      html:
        "<h3>Festive Shopping</h3>" +
        table(4) +
        "<h3>Words to a Good Friend</h3>" +
        table(2) +
        "<h3>Moonlit Vestments</h3>" +
        table(2) +
        "<h3>Extra Shop</h3>" +
        table(2)
    }
  ],
  ["4230"]
);

makeEntry("903307", "Teyvat's Resources", "Test Nested Resource", [
  { id: "13", title: "Attributes", component: "baseInfo" },
  {
    id: "41",
    title: "Properties",
    html:
      "<table><tbody><tr><td><h1>Source</h1></td></tr></tbody></table>" +
      "<h3>Dropped By</h3>" +
      table(2) +
      "<h3>Interactive Map</h3>" +
      '<table><tbody><tr><td><custom-image url="https://example.com/map.png"></custom-image></td></tr></tbody></table>' +
      "<h3>Paimon's Bargains</h3>" +
      table(2) +
      "<h3>Crafting</h3>" +
      table(2) +
      "<table><tbody><tr><td><h1>Utility</h1></td></tr></tbody></table>" +
      "<h3>Character Ascension</h3>" +
      table(2) +
      "<h3>Weapon Ascension</h3>" +
      table(2) +
      "<h3>Character Talent Level-Up</h3>" +
      table(2) +
      "<h3>Conversion</h3>" +
      table(2) +
      "<h3>Related Materials</h3>" +
      table(1)
  }
]);

makeEntry("903308", "Weapons", "Test Weapon", [
  { id: "8", title: "Attributes", component: "baseInfo" },
  {
    id: "39",
    title: "Properties",
    html:
      "<table><tbody><tr><td><h1>Source</h1></td></tr></tbody></table>" +
      "<h3>Forging</h3>" +
      table(2) +
      "<table><tbody><tr><td><h1>Related Weapons</h1></td></tr></tbody></table>" +
      table(1)
  }
]);

makeEntry("903309", "NPC Archive", "Test NPC", [
  { id: "20", title: "Attributes", component: "baseInfo" },
  {
    id: "36",
    title: "Properties",
    html:
      "<h3>Related Books</h3>" +
      table(1) +
      "<h3>Visited Worlds</h3>" +
      table(2)
  }
]);

const mentionHtml = `
  <table><tbody>
    <tr><td>
      <p><strong>Dialogue one</strong></p>
      <p>Alice: First mention.</p>
    </td></tr>
    <tr><td>
      <p><strong>Dialogue two</strong></p>
      <p>Bob: Second mention.</p>
    </td></tr>
  </tbody></table>`;

makeEntry("903310", "Affiliations", "Test Affiliation", [
  { id: "1", title: "Attributes", component: "baseInfo" },
  { id: "2", title: "Mentions", html: mentionHtml }
]);

makeEntry("903311", "Card Box", "Test Card Box", [
  { id: "10151", title: "Attributes", component: "baseInfo" },
  {
    id: "10153",
    title: "Properties",
    html:
      "<table><tbody><tr><td><h1>Source</h1></td></tr></tbody></table>" +
      "<h3>Shop</h3>" +
      table(2) +
      "<h3>Source</h3>" +
      table(2) +
      "<h3>Soundtracks</h3>" +
      table(1)
  }
]);

makeEntry("903312", "Character Cards", "Test Character Card", [
  { id: "47", title: "Attributes", component: "baseInfo" },
  {
    id: "50",
    title: "Properties",
    html:
      "<h3>Dynamic Skin</h3>" +
      table(1) +
      "<h3>Card Shop</h3>" +
      table(2)
  }
]);

makeEntry("903313", "Teyvat's Resources", "Test Resource Child Headings", [
  { id: "13", title: "Attributes", component: "baseInfo" },
  {
    id: "41",
    title: "Properties",
    html:
      "<h2>Forging</h2>" +
      "<h3>Weapon A</h3>" +
      table(2) +
      "<h3>Weapon B</h3>" +
      table(2) +
      "<h2>Cooking</h2>" +
      "<h3>Dish A</h3>" +
      table(2)
  }
]);

const anthologyQuest = (name, place) =>
  `<h2>Информация о задании ${name}</h2>` +
  `<table><tbody><tr><td>Условия открытия</td><td>Ранг приключений 28</td></tr></tbody></table>` +
  `<h3>Начальная точка</h3>` +
  `<table><tbody><tr><td>${place}</td></tr></tbody></table>` +
  `<h3>Запись в путевом дневнике</h3>` +
  `<table><tbody><tr><td>${name}: история задания.</td></tr></tbody></table>`;

// The English anthology has no "Starting Location" sub-heading: the location
// is a table with a custom-image.  This must still produce a Location row.
const anthologyQuestWithMap = (name) =>
  `<h2>Информация о задании ${name}</h2>` +
  `<table><tbody><tr><td>Условия открытия</td><td>Ранг приключений 28</td></tr></tbody></table>` +
  `<table><tbody><tr><td><custom-image url="https://example.com/map.png"></custom-image></td></tr></tbody></table>` +
  `<h3>Запись в путевом дневнике</h3>` +
  `<table><tbody><tr><td>${name}: история задания.</td></tr></tbody></table>`;

makeEntry("903314", "Travelers' Tales", "Test Anthology", [
  { id: "10084", title: "Attributes", component: "baseInfo" },
  {
    id: "10088",
    title: "Anthology Chapter",
    html:
      anthologyQuest("Quest A", "Liyue") +
      anthologyQuest("Quest B", "Mondstadt") +
      anthologyQuestWithMap("Quest C")
  }
]);

makeEntry("903315", "Teyvat's Resources", "Test Resource Extra Modules", [
  { id: "13", title: "Attributes", component: "baseInfo" },
  {
    id: "41",
    title: "Location",
    html:
      "<h3>Source</h3>" +
      table(2) +
      "<h3>Soundtrack</h3>" +
      table(1)
  },
  { id: "42", title: "Crafting", html: table(1) },
  {
    id: "43",
    title: "Event Rewards & Shop",
    html: table(2) + table(18)
  },
  {
    id: "44",
    title: "Prime Ice Construct Archive",
    html: "<h3>Temporary Constructs</h3>" + table(2)
  },
  { id: "45", title: "Firearm Customization", html: table(2) + table(2) }
]);

makeEntry("903316", "Offering System", "Test Offering Extras", [
  { id: "1", title: "Attributes", component: "baseInfo" },
  { id: "2", title: "Electrograna", html: table(2) },
  { id: "3", title: "Miscellaneous", html: table(1) + table(1) }
]);

makeEntry("903317", "World Quests", "Test Quest Extras", [
  { id: "1", title: "Attributes", component: "baseInfo" },
  {
    id: "2",
    title: "Quest Information",
    html: "<h3>Properties</h3>" + table(1)
  },
  { id: "3", title: "Quest Guide", html: table(2) },
  { id: "4", title: "Post Quest Interactions", html: table(2) }
]);

makeEntry("903318", "World Quests", "Test Legacy Quest Info", [
  { id: "1", title: "Attributes", component: "baseInfo" },
  { id: "2", title: "Quest Infomation", html: table(4) }
]);

makeEntry("903319", "Wildlife", "Test Wildlife Map", [
  { id: "1", title: "Attributes", component: "baseInfo" },
  { id: "2", title: "Teyvat Interactive Map", html: "<p>Map</p>" }
]);

makeEntry("903320", "Teyvat's Resources", "Test Exploration Ability", [
  { id: "13", title: "Attributes", component: "baseInfo" },
  {
    id: "41",
    title: "Properties",
    html: "<h3>Exploration Ability</h3>" + table(2)
  }
]);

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
  await chrome.storage.sync.set({
    autoCheck: false,
    grammar: false,
    spelling: false,
    terms: false
  });
});
await context.addCookies([
  { name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }
]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) => {
  const id = new URL(route.request().url()).pathname.split("/").pop();
  return route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: entries[id].html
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
  const id = String(url.searchParams.get("entry_page_id") || "");
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      retcode: 0,
      message: "OK",
      data: { page: entries[id].page }
    })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      retcode: 0,
      message: "OK",
      data: { user_info: { uid: "" } }
    })
  })
);

async function readReward(id) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(
    `https://wiki.hoyolab.com/pc/genshin/entry/${id}?lang=en-us`,
    { waitUntil: "domcontentloaded", timeout: 60000 }
  );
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
  await page.waitForTimeout(3500);
  const result = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const number = (text) =>
      Number(String(text || "").replace(/[^\d]/g, "")) || 0;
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

const rowsFor = (result, name) =>
  result.rows.filter((row) => row.name === name);
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

const enemyCards = await readReward("903301");
console.log("AUDIT ENEMY CARDS", JSON.stringify(enemyCards.rows));
assert.equal(rowsFor(enemyCards, "Skills")[0]?.qty, "2");
assert.equal(sum(rowsFor(enemyCards, "Skills"), "points"), 30);
assert.equal(sum(rowsFor(enemyCards, "Skills"), "loc"), 30);

const story = await readReward("903302");
console.log("AUDIT STORY", JSON.stringify(story.rows));
assert.equal(rowsFor(story, "Properties")[0]?.points, 50);
assert.equal(rowsFor(story, "Starting Location / Additional Location")[0]?.points, 20);
assert.ok(rowsFor(story, "Quest objectives")[0]?.points > 0);

const book = await readReward("903303");
console.log("AUDIT BOOK", JSON.stringify(book.rows));
assert.equal(rowsFor(book, "Text")[0]?.points, 60);
assert.equal(rowsFor(book, "Text")[0]?.loc, 60);

const offering = await readReward("903304");
console.log("AUDIT OFFERING", JSON.stringify(offering.rows));
assert.equal(rowsFor(offering, "Additional Capabilities")[0]?.points, 50);

const eventRewards = await readReward("903305");
console.log("AUDIT EVENT REWARDS", JSON.stringify(eventRewards.rows));
assert.equal(rowsFor(eventRewards, "Events")[0]?.qty, "2");
assert.equal(sum(rowsFor(eventRewards, "Events"), "points"), 200);
assert.equal(sum(rowsFor(eventRewards, "Events"), "loc"), 140);

const eventShop = await readReward("903306");
console.log("AUDIT EVENT SHOP", JSON.stringify(eventShop.rows));
assert.equal(rowsFor(eventShop, "Events")[0]?.points, 100);
assert.equal(rowsFor(eventShop, "Events")[0]?.loc, 70);
assert.equal(rowsFor(eventShop, "Exchange").length, 3);
assert.equal(sum(rowsFor(eventShop, "Exchange"), "points"), 60);

const nested = await readReward("903307");
console.log("AUDIT NESTED RESOURCE", JSON.stringify(nested.rows));
assert.equal(rowsFor(nested, "Obtaining")[0]?.points, 20);
assert.equal(rowsFor(nested, "Location")[0]?.points, 20);
assert.equal(rowsFor(nested, "Exchange")[0]?.points, 20);
assert.equal(rowsFor(nested, "Forging")[0]?.points, 50);
assert.equal(rowsFor(nested, "Character Ascension")[0]?.points, 20);
assert.equal(rowsFor(nested, "Weapon Ascension")[0]?.points, 20);
assert.equal(rowsFor(nested, "Talent Ascension")[0]?.points, 20);
assert.equal(rowsFor(nested, "Conversion")[0]?.points, 20);
assert.equal(rowsFor(nested, "Related Items")[0]?.points, 20);
assert.ok(!nested.rows.some((row) => row.name === "Source" || row.name === "Utility"));

const weapon = await readReward("903308");
console.log("AUDIT WEAPON", JSON.stringify(weapon.rows));
assert.equal(rowsFor(weapon, "Source")[0]?.points, 20);
assert.equal(rowsFor(weapon, "Forging")[0]?.points, 20);
assert.equal(rowsFor(weapon, "Related Weapons")[0]?.points, 20);

const npc = await readReward("903309");
console.log("AUDIT NPC", JSON.stringify(npc.rows));
assert.equal(rowsFor(npc, "Related Items")[0]?.points, 20);
assert.equal(rowsFor(npc, "Relationships")[0]?.qty, "2");
assert.equal(rowsFor(npc, "Relationships")[0]?.points, 60);

const affiliation = await readReward("903310");
console.log("AUDIT AFFILIATION", JSON.stringify(affiliation.rows));
assert.equal(rowsFor(affiliation, "Mentions")[0]?.qty, "2");
assert.equal(rowsFor(affiliation, "Mentions")[0]?.points, 80);
assert.equal(rowsFor(affiliation, "Mentions")[0]?.loc, 60);

const cardBox = await readReward("903311");
console.log("AUDIT CARD BOX", JSON.stringify(cardBox.rows));
assert.equal(rowsFor(cardBox, "Source")[0]?.points, 20);
assert.equal(rowsFor(cardBox, "Shop")[0]?.points, 20);
assert.equal(rowsFor(cardBox, "Soundtrack")[0]?.points, 20);

const characterCard = await readReward("903312");
console.log("AUDIT CHARACTER CARD", JSON.stringify(characterCard.rows));
assert.equal(rowsFor(characterCard, "Shop")[0]?.points, 20);
assert.equal(
  rowsFor(characterCard, "Properties-Dynamic Skin")[0]?.points,
  30
);

const childHeadings = await readReward("903313");
console.log("AUDIT RESOURCE CHILD HEADINGS", JSON.stringify(childHeadings.rows));
assert.equal(rowsFor(childHeadings, "Forging")[0]?.qty, "2");
assert.equal(rowsFor(childHeadings, "Forging")[0]?.points, 100);
assert.equal(rowsFor(childHeadings, "Cooking")[0]?.qty, "1");
assert.equal(rowsFor(childHeadings, "Cooking")[0]?.points, 50);

const anthology = await readReward("903314");
console.log("AUDIT ANTHOLOGY", JSON.stringify(anthology.rows));
assert.equal(rowsFor(anthology, "Quest Information").length, 3);
assert.equal(sum(rowsFor(anthology, "Quest Information"), "points"), 150);
assert.equal(rowsFor(anthology, "Location").length, 3);
assert.equal(sum(rowsFor(anthology, "Location"), "points"), 60);
assert.equal(rowsFor(anthology, "Dialogue").length, 3);
assert.equal(sum(rowsFor(anthology, "Dialogue"), "points"), 15);
assert.equal(rowsFor(anthology, "Chronicle Log").length, 3);
assert.equal(sum(rowsFor(anthology, "Chronicle Log"), "points"), 60);
assert.equal(sum(rowsFor(anthology, "Chronicle Log"), "loc"), 60);

const resourceExtras = await readReward("903315");
console.log("AUDIT RESOURCE EXTRAS", JSON.stringify(resourceExtras.rows));
assert.equal(rowsFor(resourceExtras, "Location")[0]?.points, 20);
assert.equal(rowsFor(resourceExtras, "Location")[0]?.loc, 10);
assert.equal(rowsFor(resourceExtras, "Events")[0]?.points, 100);
assert.equal(rowsFor(resourceExtras, "Events")[0]?.loc, 70);
assert.equal(
  rowsFor(resourceExtras, "Prime Ice Construct Archive")[0]?.points,
  20
);
assert.equal(sum(rowsFor(resourceExtras, "Forging"), "points"), 150);
assert.equal(sum(rowsFor(resourceExtras, "Forging"), "loc"), 120);

const offeringExtras = await readReward("903316");
console.log("AUDIT OFFERING EXTRAS", JSON.stringify(offeringExtras.rows));
assert.equal(rowsFor(offeringExtras, "Electrograna")[0]?.points, 20);
assert.equal(rowsFor(offeringExtras, "Miscellaneous")[0]?.qty, "2");
assert.equal(rowsFor(offeringExtras, "Miscellaneous")[0]?.points, 40);

const questExtras = await readReward("903317");
console.log("AUDIT QUEST EXTRAS", JSON.stringify(questExtras.rows));
assert.equal(rowsFor(questExtras, "Walkthrough")[0]?.points, 50);
assert.equal(rowsFor(questExtras, "Walkthrough")[0]?.loc, 40);
assert.equal(rowsFor(questExtras, "Additional Information")[0]?.points, 20);
assert.equal(rowsFor(questExtras, "Additional Information")[0]?.loc, 20);

const legacyQuest = await readReward("903318");
console.log("AUDIT LEGACY QUEST INFO", JSON.stringify(legacyQuest.rows));
assert.equal(rowsFor(legacyQuest, "Properties")[0]?.points, 50);
assert.equal(rowsFor(legacyQuest, "Properties")[0]?.loc, 30);

const wildlifeMap = await readReward("903319");
console.log("AUDIT WILDLIFE MAP", JSON.stringify(wildlifeMap.rows));
assert.equal(rowsFor(wildlifeMap, "Teyvat Interactive Map")[0]?.points, 10);

const exploration = await readReward("903320");
console.log("AUDIT EXPLORATION ABILITY", JSON.stringify(exploration.rows));
assert.equal(rowsFor(exploration, "Exploration Ability")[0]?.points, 20);
assert.equal(rowsFor(exploration, "Exploration Ability")[0]?.loc, 10);

await context.close();
console.log("audit sections OK");
