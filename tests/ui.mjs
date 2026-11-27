import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-ui-"));

const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  viewport: { width: 1200, height: 900 },
  args: [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
    "--no-first-run",
    "--no-default-browser-check"
  ]
});

let worker = context.serviceWorkers()[0];
if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
const extensionId = new URL(worker.url()).host;
console.log("extension id:", extensionId);

const errors = [];
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

await page.goto(`chrome-extension://${extensionId}/options/options.html`, {
  waitUntil: "domcontentloaded"
});
await page.waitForTimeout(1200);
const options = await page.evaluate(() => ({
  title: document.title,
  h1: document.querySelector("h1")?.textContent,
  stats: document.getElementById("glossaryStats")?.textContent?.replace(/\s+/g, " ").trim(),
  save: document.getElementById("saveBtn")?.textContent
}));
console.log("options:", options);
if (!options.h1?.includes("HoYoWiki")) throw new Error("options header missing");
if (!options.stats?.includes("Терминов")) throw new Error("glossary stats missing");
await page.screenshot({ path: path.resolve(__dirname, "options.png"), fullPage: false });

await page.fill("#dictInput", "ТестТермин");
await page.click("#dictAddBtn");
await page.waitForTimeout(500);
const dictState = await page.evaluate(() => ({
  count: document.getElementById("dictCount")?.textContent,
  entries: [...document.querySelectorAll(".dict-entry .dict-text")].map((el) => el.textContent)
}));
console.log("dictionary:", dictState);
if (!dictState.entries.includes("ТестТермин")) {
  throw new Error("options: слово не добавилось в личный словарь");
}

page.on("dialog", (dialog) => dialog.accept());
await page.click("#dictClear");
await page.waitForTimeout(300);

await page.click("#testBtn");
await page.waitForFunction(
  () => {
    const text = document.getElementById("testResult")?.textContent || "";
    return text && !text.includes("Проверяю");
  },
  { timeout: 45000 }
);
const testResult = await page.evaluate(() => document.getElementById("testResult")?.textContent || "");
console.log("LT test:", testResult);
if (!testResult.includes("Соединение работает")) {
  throw new Error(`LanguageTool test failed: ${testResult}`);
}

const popup = await context.newPage();
popup.on("pageerror", (error) => errors.push(error.message));
await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`, {
  waitUntil: "domcontentloaded"
});
await popup.waitForTimeout(800);
const popupInfo = await popup.evaluate(() => ({
  title: document.title,
  heading: document.querySelector("h1")?.textContent,
  status: document.getElementById("statusTitle")?.textContent,
  button: document.getElementById("checkBtn")?.textContent
}));
console.log("popup:", popupInfo);
if (!popupInfo.heading?.includes("HoYoWiki")) throw new Error("popup header missing");
await popup.screenshot({ path: path.resolve(__dirname, "popup.png"), fullPage: false });

if (errors.length) {
  console.log("UI errors:", errors);
  throw new Error(`UI errors: ${errors.join(" | ")}`);
}
console.log("UI OK");
await context.close();
