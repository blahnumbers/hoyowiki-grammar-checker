import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { tempDir } from "../tests/helpers/extension.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const version = JSON.parse(
  fs.readFileSync(path.join(root, "extension", "manifest.json"), "utf8")
).version;
const entryId = "900701";
const body = "This is a short English article body for the variant check.";

const pageHtml = `<!doctype html><html><head><title>Variant test - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Home / Books / Variant test</div>
<main>
  <div class="detail-header-common-describe">Short description.</div>
  <div class="genshin-entry-child-page-module" id="18_body">
    <div class="entry-common-module-title">Text</div>
    <div class="et-custom-editor"><p>${body}</p></div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Variant test",
  menu_name: "Books",
  desc: "<p>Short description.</p>",
  version: "1",
  modules: [
    {
      id: "18",
      name: "Text",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: `<p>${body}</p>` }) }
      ]
    }
  ]
};

async function verify(target) {
  const extensionPath = path.join(root, "dist", "_variants", target);
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionPath, "manifest.json"), "utf8"));
  assert.equal(manifest.version, version, `${target}: wrong version`);
  if (target !== "firefox") {
    assert.equal(manifest.side_panel, undefined, `${target}: side_panel must not be declared`);
    assert.ok(
      !(manifest.permissions || []).includes("sidePanel"),
      `${target}: sidePanel permission must be removed`
    );
  }

  const userDataDir = tempDir(`hwgc-${target}`);
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    viewport: { width: 1280, height: 900 },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check"
    ]
  });
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const meta = await worker.evaluate(() => {
    const m = chrome.runtime.getManifest();
    return { name: m.name, version: m.version };
  });
  assert.equal(meta.version, version, `${target}: service worker reports another version`);

  await worker.evaluate(async () => {
    await chrome.storage.sync.set({ autoCheck: false, grammar: false, spelling: false, terms: false });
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

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    const shadow = document.querySelector("#hwgc-root")?.shadowRoot;
    shadow?.querySelector("[data-action='open']")?.click();
  });
  await page.waitForTimeout(1600);
  const state = await page.evaluate(() => {
    const shadow = document.querySelector("#hwgc-root")?.shadowRoot;
    const panel = shadow?.querySelector(".hwgc-panel");
    return {
      hasFab: Boolean(shadow?.querySelector(".hwgc-fab")),
      panel: Boolean(panel),
      hidden: panel ? panel.hidden : null,
      dock: Boolean(shadow?.querySelector("[data-action='dock']")),
      title: shadow?.querySelector("[data-role='title']")?.getAttribute("data-title") || ""
    };
  });
  console.log(target, JSON.stringify(state));
  assert.ok(state.hasFab, `${target}: the page button is missing`);
  assert.equal(state.panel && state.hidden, false, `${target}: the floating panel did not open`);
  assert.equal(
    state.dock,
    false,
    `${target}: the dock button must be absent without the Side Panel API`
  );
  assert.ok(/Reward/i.test(state.title), `${target}: wrong panel title ${state.title}`);
  assert.deepEqual(errors, [], `${target}: page errors ${errors.join("; ")}`);

  await context.close();
}

await verify("opera");
await verify("yandex");
console.log("variants OK", version);
