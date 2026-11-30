import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-floating-drag-"));
const entryId = "900901";
const body = "Short English article body for the drag test.";

const pageHtml = `<!doctype html><html><head><title>Drag test - HoYoWiki</title></head>
<body><main>
  <div class="detail-header-common-describe">Short description.</div>
  <div class="genshin-entry-child-page-module" id="18_body">
    <div class="entry-common-module-title">Text</div>
    <div class="et-custom-editor"><p>${body}</p></div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Drag test",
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
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(500);

const rect = () =>
  page.evaluate(() => {
    const panel = document
      .querySelector("#hwgc-root")
      ?.shadowRoot?.querySelector(".hwgc-panel");
    const box = panel.getBoundingClientRect();
    return { left: box.left, top: box.top, width: box.width, height: box.height };
  });

const before = await rect();
console.log("BEFORE", JSON.stringify(before));

const actions = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const dock = root?.querySelector("[data-action='dock']");
  const close = root?.querySelector("[data-action='close']");
  const head = root?.querySelector(".hwgc-head");
  if (!dock || !close || !head) return null;
  const a = dock.getBoundingClientRect();
  const b = close.getBoundingClientRect();
  const h = head.getBoundingClientRect();
  return {
    gap: Math.round(b.left - a.right),
    closeToEdge: Math.round(h.right - b.right)
  };
});
console.log("ACTIONS", JSON.stringify(actions));
assert.ok(actions, "нет кнопок в шапке панели");
assert.ok(
  actions.gap >= -1 && actions.gap <= 10,
  `кнопка выхода должна стоять рядом с кнопкой закрытия: ${JSON.stringify(actions)}`
);
assert.ok(
  actions.closeToEdge <= 12,
  `кнопка закрытия должна быть у правого края шапки: ${JSON.stringify(actions)}`
);
const startX = before.left + 12;
const startY = before.top + 18;
await page.mouse.move(startX, startY);
await page.mouse.down();
await page.mouse.move(startX - 120, startY + 40, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(300);

const after = await rect();
console.log("AFTER", JSON.stringify(after));
assert.ok(after.left < before.left - 100, `панель не сдвинулась влево: ${after.left}`);
assert.ok(after.top > before.top + 20, `панель не сдвинулась вниз: ${after.top}`);
assert.equal(after.width, before.width, "ширина панели изменилась при перетаскивании");

const dockButton = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const button = root?.querySelector("[data-action='dock']");
  return button ? button.getAttribute("title") || "" : "";
});
assert.ok(dockButton, "нет кнопки возврата в боковую панель");

// Resize with the native grip in the bottom-right corner.
const gripX = after.left + after.width - 5;
const gripY = after.top + after.height - 5;
await page.mouse.move(gripX, gripY);
await page.mouse.down();
await page.mouse.move(gripX + 120, gripY + 90, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(900);
const resized = await rect();
console.log("RESIZED", JSON.stringify(resized));
assert.ok(
  resized.width > after.width + 60,
  `ширина не увеличилась: ${after.width} → ${resized.width}`
);
assert.ok(
  resized.height > after.height + 40,
  `высота не увеличилась: ${after.height} → ${resized.height}`
);

// The position and size are saved and restored after reloading the page.
await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(2200);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(700);
const restored = await rect();
console.log("RESTORED", JSON.stringify(restored));
assert.ok(
  Math.abs(restored.left - resized.left) < 6 && Math.abs(restored.top - resized.top) < 6,
  `позиция не восстановилась: ${JSON.stringify(restored)}`
);
assert.ok(
  Math.abs(restored.width - resized.width) < 8 &&
    Math.abs(restored.height - resized.height) < 8,
  `размер не восстановился: ${JSON.stringify(restored)}`
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("floating drag OK");
