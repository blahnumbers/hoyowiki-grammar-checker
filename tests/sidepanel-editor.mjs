import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-side-editor-"));

const articleHtml = `<!doctype html><html lang="en"><head><title>Side panel editor test</title></head>
<body><main class="genshin-entry-page">
  <h1>Test article</h1>
  <p>I recieve a letter from a friend and I beleive it is important.</p>
  <p>The quick brown fox jumps over the lazy dog near the river bank.</p>
</main></body></html>`;

const editorHtml = `<!doctype html><html lang="en"><head><title>Editor</title></head>
<body><main class="genshin-entry-page"><h1>Editor</h1><p>Edit entries here.</p></main></body></html>`;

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
const extensionId = worker.url().split("/")[2];
await worker.evaluate(async () => {
  await chrome.storage.sync.set({ autoCheck: false, grammar: false, spelling: false, terms: false });
});

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: articleHtml })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: {} })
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
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/1?lang=en-us", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => document.querySelector("#hwgc-root")?.shadowRoot, {
  timeout: 20000
});

const panel = await context.newPage();
const panelErrors = [];
panel.on("pageerror", (error) => panelErrors.push(error.message));
await panel.goto(`chrome-extension://${extensionId}/sidepanel/sidepanel.html`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await panel.waitForFunction(
  () => document.querySelector("#side-root")?.shadowRoot?.querySelector(".hwgc-panel"),
  { timeout: 20000 }
);

// SPA navigation to the editor, as the site does when "Edit Entries" opens.
await page.evaluate(() => history.pushState({}, "", "/pc/genshin/editor/123"));
await page.waitForTimeout(4000);

const state = await panel.evaluate(() => {
  const shadow = document.querySelector("#side-root")?.shadowRoot;
  return {
    panel: Boolean(shadow?.querySelector(".hwgc-panel")),
    notice: Boolean(shadow?.querySelector(".side-notice")),
    text: (shadow?.textContent || "").trim().slice(0, 160),
    noticeText: (shadow?.querySelector(".side-notice")?.innerText || "").trim()
  };
});
console.log("SIDE EDITOR", JSON.stringify(state));
assert.ok(state.panel || state.notice, "side panel became blank after SPA navigation");
assert.ok(state.text, "side panel has no visible content after SPA navigation");
assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
assert.deepEqual(panelErrors, [], `side panel errors: ${panelErrors.join("; ")}`);

await context.close();
console.log("sidepanel editor OK");
