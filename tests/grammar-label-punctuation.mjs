import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-label-punctuation-"));

const prose = "The archive is open and ready for visitors";
const articleHtml = `<!doctype html><html lang="en"><head><title>Label test</title></head>
<body><main class="genshin-entry-page">
  <h2>Attributes</h2>
  <p>${prose}</p>
  <table><tbody><tr><td>Elemental Mastery</td><td>HP ATK DEF</td></tr></tbody></table>
  <p>Another complete sentence for article length.</p>
</main></body></html>`;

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
    grammar: true,
    spelling: false,
    terms: false,
    language: "auto",
    onlyAuthorText: false,
    includeTables: true
  });
});

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: articleHtml })
);

// The public LanguageTool endpoint does not always return this picky rule;
// synthesise the match so the label/sentence filter is tested directly.
await context.route("https://api.languagetool.org/**", async (route) => {
  const request = route.request();
  const body = request.postData() || "";
  const params = new URLSearchParams(body);
  const text = params.get("text") || "";
  const matches = [];
  const add = (needle) => {
    const offset = text.indexOf(needle);
    if (offset < 0) return;
    matches.push({
      offset,
      length: needle.length,
      message: "Please add a punctuation mark at the end of paragraph",
      shortMessage: "Punctuation",
      rule: { id: "PUNCTUATION_PARAGRAPH_END", issueType: "style" },
      replacements: []
    });
  };
  add("Attributes");
  add("Elemental Mastery");
  add("HP ATK DEF");
  add(prose);
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ matches })
  });
});

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/1?lang=en-us", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(
  () => document.querySelector("#hwgc-root")?.shadowRoot,
  { timeout: 20000 }
);

await worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.sendMessage(tab.id, { type: "RUN_CHECK", openPanel: true });
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return Boolean(root && root.querySelectorAll(".hwgc-issue").length);
  },
  { timeout: 60000 }
);
await page.waitForTimeout(700);

const cards = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return [...root.querySelectorAll(".hwgc-issue")].map((card) => ({
    rule: (card.querySelector(".hwgc-rule")?.textContent || "").trim(),
    message: (card.querySelector(".hwgc-msg")?.textContent || "").trim(),
    context: (card.querySelector(".hwgc-ctx")?.textContent || "").trim(),
    marked: (card.querySelector(".hwgc-ctx mark")?.textContent || "").trim(),
    id: card.getAttribute("data-id") || ""
  }));
});
console.log(JSON.stringify(cards, null, 1));

const paragraphCards = cards.filter((card) =>
  /PUNCTUATION_PARAGRAPH_END/i.test(card.rule)
);
assert.equal(
  paragraphCards.length,
  1,
  `only the prose paragraph should get a missing-period warning: ${JSON.stringify(paragraphCards)}`
);
assert.match(
  paragraphCards[0].context,
  /archive is open/i,
  `the warning must point at the prose paragraph: ${JSON.stringify(paragraphCards[0])}`
);
assert.ok(
  !paragraphCards.some((card) =>
    /Attributes|Elemental Mastery|HP ATK DEF/i.test(card.marked)
  ),
  `table/heading labels must not be treated as sentences: ${JSON.stringify(paragraphCards)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("label punctuation OK");
