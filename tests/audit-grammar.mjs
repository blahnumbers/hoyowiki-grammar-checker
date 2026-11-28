import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-grammar-"));

const entryHtml = `<!doctype html><html lang="en"><head><title>Audit entry</title></head>
<body>
  <main class="genshin-entry-page">
    <h1>Audit article</h1>
    <p>I recieve a letter from a friend and I beleive it is important.</p>
    <p>The quick brown fox jumps over the lazy dog near the river bank.</p>
    <p>This sentence is written correctly and should not produce any issue at all.</p>
    <p>Another sentence with recieve and beleive to make the article longer than two hundred characters.</p>
  </main>
</body></html>`;

const auditHtml = `<!doctype html><html lang="en"><head><title>Audit</title></head>
<body>
  <div id="audit-shell">
    <iframe id="auditContentIframe" src="https://wiki.hoyolab.com/pc/genshin/entry/9037?audit_lang=en-us"
      style="width:1200px;height:800px;border:0"></iframe>
  </div>
</body></html>`;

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
    spelling: true,
    terms: false,
    language: "auto"
  });
});

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: auditHtml })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/9037**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: entryHtml })
);

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(
  "https://wiki.hoyolab.com/pc/genshin/audit/6b084d74e5cd9412143343da?audit_lang=en-us",
  { waitUntil: "domcontentloaded", timeout: 60000 }
);
await page.waitForTimeout(2500);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action=open-floating]")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action=check]")?.click();
});
await page.waitForFunction(
  () =>
    (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-issue").length ||
      0) > 0,
  { timeout: 30000 }
);
const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const frame = document.querySelector("#auditContentIframe");
  const frameWindow = frame && frame.contentWindow;
  const highlights =
    frameWindow && frameWindow.CSS && frameWindow.CSS.highlights
      ? [...frameWindow.CSS.highlights.keys()]
      : [];
  return {
    issues: [...root.querySelectorAll(".hwgc-issue")].map((issue) => issue.innerText),
    status: root.querySelector("[data-role='status']")?.innerText || "",
    highlights,
    style: Boolean(frame && frame.contentDocument?.getElementById("hwgc-highlight-style"))
  };
});
console.log(JSON.stringify(result, null, 1).slice(0, 1600));
assert.ok(result.issues.length > 0, "в режиме аудита не найдено ни одной ошибки");
assert.ok(
  result.issues.some((text) => /recieve|beleive/i.test(text)),
  "проверка не прочитала текст из iframe аудита"
);
assert.ok(
  result.highlights.some((name) => /^hwgc-(error|warning|info)$/.test(name)),
  "подсветка не попала в iframe аудита"
);
assert.ok(result.style, "стили подсветки не добавлены в iframe аудита");
assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("audit grammar OK");
