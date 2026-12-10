import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { tempDir } from "../tests/helpers/extension.mjs";

const version = JSON.parse(
  fs.readFileSync(path.resolve("extension", "manifest.json"), "utf8")
).version;
const zipName = `hoyowiki-grammar-checker-${version}-store.zip`;
const stage = path.resolve("dist", "verify-store");
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
const { execFileSync } = await import("node:child_process");
execFileSync("powershell", [
  "-NoProfile",
  "-Command",
  `Expand-Archive -Path 'dist/${zipName}' -DestinationPath '${stage.replace(/'/g, "''")}' -Force`
]);
const extensionPath = stage;
if (!fs.existsSync(path.join(extensionPath, "manifest.json"))) {
  throw new Error("manifest.json is not at the ZIP root");
}
const userDataDir = tempDir("hwgc-store-verify");
const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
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
const meta = await worker.evaluate(() => {
  const m = chrome.runtime.getManifest();
  return { name: m.name, version: m.version, permissions: m.permissions };
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`chrome-extension://${extensionId}/sidepanel/sidepanel.html`, {
  waitUntil: "domcontentloaded",
  timeout: 30000
});
await page.waitForFunction(
  () => Boolean(document.querySelector("#side-root")?.shadowRoot),
  { timeout: 10000 }
);
const rendered = await page.evaluate(() => {
  const shadow = document.querySelector("#side-root").shadowRoot;
  return Boolean(shadow.querySelector(".side-notice"));
});
console.log(JSON.stringify({ meta, rendered, errors }, null, 1));
if (meta.version !== version) throw new Error("wrong version");
if (!rendered) throw new Error("side panel did not render");
for (const name of ["ru_words-1.json", "ru_words-2.json", "glossary-1.json", "glossary-2.json"]) {
  const file = path.join(extensionPath, "data", name);
  if (!fs.existsSync(file)) throw new Error(`reference data missing: ${name}`);
  if (fs.statSync(file).size > 5 * 1024 * 1024) {
    throw new Error(`${name} is above the Firefox 5 MB parser limit`);
  }
}
await context.close();
console.log("store zip verify OK");
