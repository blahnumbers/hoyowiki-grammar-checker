import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-ui-language-"));
const entryId = "900801";

const bodyText =
  "This is the testt sentence with a eror. The writer recieve many letters and beleive in the best. Rächer of Solnari opened the moongate in Mikawa while Kamai bought a hagoita.";

const pageHtml = `<!doctype html><html><head><title>Test article - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Home / Books / Test article</div>
<main>
  <div class="detail-header-common-describe">Short English description of the article.</div>
  <div class="genshin-entry-child-page-module" id="18_body">
    <div class="entry-common-module-title">Text</div>
    <div class="et-custom-editor"><p>${bodyText}</p></div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Test article",
  menu_name: "Books",
  desc: "<p>Short English description of the article.</p>",
  version: "1",
  modules: [
    {
      id: "18",
      name: "Text",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: `<p>${bodyText}</p>` })
        }
      ]
    }
  ]
};

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  locale: "ru-RU",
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
  await chrome.storage.sync.set({ autoCheck: false, grammar: true, spelling: true, terms: true });
});
await context.addCookies([
  { name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }
]);

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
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
// Slow LanguageTool down so the loading state can be observed.
await context.route("https://api.languagetool.org/**", async (route) => {
  await new Promise((resolve) => setTimeout(resolve, 1200));
  await route.continue();
});

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);

async function panelText() {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    if (!root) return "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let value = "";
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (parent && parent.closest("style, script")) continue;
      value += walker.currentNode.nodeValue + "\n";
    }
    return value;
  });
}

function assertNoCyrillic(text, where) {
  const cyrillic = text.match(/[А-Яа-яЁё]/g) || [];
  if (cyrillic.length) {
    const index = text.search(/[А-Яа-яЁё]/);
    const snippet = text.slice(Math.max(0, index - 70), index + 130).replace(/\s+/g, " ");
    assert.equal(
      cyrillic.length,
      0,
      `${where} must not contain Russian text (${JSON.stringify(
        [...new Set(cyrillic)].slice(0, 20)
      )}): ${snippet}`
    );
  }
}

const rewardText = await panelText();
assertNoCyrillic(rewardText, "reward view");

const checkTitle = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-check']")?.click();
  return root?.querySelector("[data-role='title']")?.getAttribute("data-title") || "";
});
assert.ok(/HoYoWiki Check/i.test(checkTitle), `check view title must be English: ${checkTitle}`);
await page.waitForTimeout(400);

const beforeCheck = await panelText();
assertNoCyrillic(beforeCheck, "check view before a run");
for (const label of ["Errors:", "Warnings:", "Suggestions:", "Grammar", "Terms", "Spelling"]) {
  assert.ok(beforeCheck.includes(label), `missing English label “${label}”: ${beforeCheck.slice(0, 400)}`);
}

const checkButton = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return root?.querySelector("[data-action='check']")?.textContent.trim() || "";
});
assert.equal(checkButton, "Check Entry", `unexpected check button label: ${checkButton}`);

await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='check']")?.click();
});
await page.waitForTimeout(250);
const loading = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const button = root?.querySelector("[data-action='check']");
  return {
    spinner: Boolean(button?.querySelector(".hwgc-spinner")),
    busy: button?.getAttribute("aria-busy"),
    label: button?.textContent.trim() || ""
  };
});
console.log("LOADING", JSON.stringify(loading));
assert.ok(loading.spinner, "the check button has no spinner while checking");
assert.equal(loading.busy, "true", "the check button is not marked busy");
assert.ok(/Checking/i.test(loading.label), `unexpected loading label: ${loading.label}`);

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    if (!root) return false;
    if (root.querySelector(".hwgc-issue")) return true;
    const status = root.querySelector(".hwgc-status, [data-role='status']")?.textContent || "";
    return /\d+\s+(issue|issues)/.test(status);
  },
  { timeout: 40000 }
).catch(() => {});

const afterCheck = await panelText();
assertNoCyrillic(afterCheck, "check view after a run");
const status = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return root?.querySelector("[data-role='status']")?.textContent || "";
});
assert.match(status, /\d+\s+(issue|issues)/, `status must use English units: ${status}`);

const issues = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return [...root.querySelectorAll(".hwgc-issue")].map((article) => ({
    badge: article.querySelector(".hwgc-badge")?.textContent || "",
    label: article.querySelector(".hwgc-sugg-label")?.textContent || ""
  }));
});
console.log("STATUS", JSON.stringify(status), "ISSUES", JSON.stringify(issues.slice(0, 4)));
assert.ok(issues.length > 0, "the check produced no issues to verify the English labels");
for (const issue of issues) {
  assert.ok(
    ["Grammar", "Spelling", "Terms"].includes(issue.badge),
    `unexpected issue badge: ${issue.badge}`
  );
  if (issue.label) assert.equal(issue.label, "Replace:", `replacement label: ${issue.label}`);
}

const contexts = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return [...root.querySelectorAll(".hwgc-ctx mark")]
    .map((node) => node.textContent)
    .join(" ");
});
assert.ok(
  !/Rächer|Solnari|moongate|Mikawa|Kamai|hagoita/i.test(contexts),
  `built-in words were flagged: ${contexts}`
);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("ui language OK");
