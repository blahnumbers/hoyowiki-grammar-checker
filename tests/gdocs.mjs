import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-gdocs-"));

const editorHtml = `<!doctype html>
<html><head><title>Test Doc</title></head>
<body>
  <div id="docs-editor" contenteditable="true" style="min-height:120px">Google Docs editor mock</div>
  <div class="docs-findbar" style="display:none;position:fixed;top:8px;right:8px;background:#fff;padding:8px;border:1px solid #ccc">
    <input class="docs-findbar-input" type="text" aria-label="Find" style="width:220px" />
  </div>
  <script>
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'f') {
        event.preventDefault();
        document.querySelector('.docs-findbar').style.display = 'block';
      }
    });
  </script>
</body></html>`;

const exportHtml = `<!doctype html>
<html><body>
  <h1>Заголовок с ашибкой</h1>
  <p>Это тестовый текст с ашибкой в течении дня.</p>
  <p><a href="#">Ссылка с ашибкой</a></p>
  <p><sup>Надстрочный с ашибкой</sup></p>
  <p>Ещё один обычный текст с ашибкой здесь.</p>
  <p>Primogem и примогемы, Ранг Приключений.</p>
</body></html>`;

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
await worker.evaluate(async () => {
  await chrome.storage.sync.set({
    autoCheck: false,
    grammar: true,
    spelling: true,
    terms: true,
    language: "auto"
  });
});

const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));
await page.route("https://docs.google.com/**", async (route) => {
  const url = new URL(route.request().url());
  if (url.pathname.endsWith("/export")) {
    if (url.searchParams.get("format") === "html") {
      await route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: exportHtml });
    } else {
      await route.fulfill({
        status: 200,
        contentType: "text/plain; charset=utf-8",
        body: "fallback text"
      });
    }
    return;
  }
  if (url.pathname.includes("/document/d/TESTDOC/edit")) {
    await route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml });
    return;
  }
  await route.continue();
});

await page.goto("https://docs.google.com/document/d/TESTDOC/edit", {
  waitUntil: "domcontentloaded",
  timeout: 30000
});
await page.waitForFunction(() => Boolean(document.querySelector("#hwgc-root")), {
  timeout: 20000
});
await worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.sendMessage(tab.id, { type: "RUN_CHECK", openPanel: true });
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return Boolean(root && root.querySelectorAll(".hwgc-issue").length);
  },
  { timeout: 45000 }
);
await page.waitForTimeout(500);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    title: root.querySelector("[data-role='title']")?.textContent,
    sub: root.querySelector("[data-role='sub']")?.textContent,
    cards: [...root.querySelectorAll(".hwgc-issue")].map((card) => ({
      rule: card.querySelector(".hwgc-rule")?.textContent || "",
      message: card.querySelector(".hwgc-msg")?.textContent || "",
      context: card.querySelector(".hwgc-ctx")?.textContent || ""
    }))
  };
});
fs.writeFileSync(
  path.resolve(__dirname, "gdocs-result.json"),
  JSON.stringify(result, null, 2),
  "utf8"
);
console.log("Google Docs panel:", result.title, "|", result.sub);
for (const card of result.cards) {
  console.log(card.rule, "|", card.message, "|", card.context.slice(0, 150).replace(/\n/g, " "));
}

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
assert(result.title.includes("Google Docs"), "Не переключился заголовок панели на Google Docs");
const typoCards = result.cards.filter(
  (card) => card.rule === "HUNSPELL" && card.message.includes("ашибкой")
);
assert(
  typoCards.length === 1 && /[×x]2/.test(typoCards[0].message),
  "Не найдены/лишние опечатки в Google Docs (ожидалась одна карточка ×2)"
);
assert(
  result.cards.some((card) => card.rule === "TERM_SLANG" && card.message.includes("примогемы")),
  "Не найден термин-сленг в Google Docs"
);
console.log("Google Docs checks passed");

await page.locator("#hwgc-root .hwgc-issue").first().click();
await page.waitForFunction(
  () => {
    const input = document.querySelector(".docs-findbar-input");
    return Boolean(input && input.value);
  },
  { timeout: 10000 }
);
const findState = await page.evaluate(() => {
  const input = document.querySelector(".docs-findbar-input");
  const bar = document.querySelector(".docs-findbar");
  const banner = document
    .querySelector("#hwgc-root")
    ?.shadowRoot?.querySelector("[data-role='banner']");
  return {
    value: input ? input.value : "",
    visible: bar ? getComputedStyle(bar).display !== "none" : false,
    banner: banner && !banner.hidden ? banner.textContent : ""
  };
});
assert(findState.visible, "Google Docs: строка поиска не открылась");
assert(
  findState.value && findState.value.includes("ашибкой"),
  `Google Docs: в поиск не подставлен фрагмент ошибки («${findState.value}»)`
);
console.log("Google Docs auto-find passed:", findState.value);
await page.screenshot({ path: path.resolve(__dirname, "gdocs-panel.png") });

// ---------------------------------------------------------------- fallback
const page2 = await context.newPage();
page2.on("pageerror", (error) => console.log("PAGE2 ERROR", error.message));
await page2.route("https://docs.google.com/**", async (route) => {
  const url = new URL(route.request().url());
  if (url.pathname.endsWith("/export")) {
    await route.fulfill({ status: 403, contentType: "text/plain", body: "export disabled" });
    return;
  }
  if (url.pathname.includes("/document/d/TESTDOC2/edit")) {
    await route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml });
    return;
  }
  await route.continue();
});
await page2.goto("https://docs.google.com/document/d/TESTDOC2/edit", {
  waitUntil: "domcontentloaded",
  timeout: 30000
});
await page2.waitForFunction(() => Boolean(document.querySelector("#hwgc-root")), {
  timeout: 20000
});
await worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.sendMessage(tab.id, { type: "RUN_CHECK", openPanel: true });
});
await page2.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const banner = root && root.querySelector("[data-role='banner']");
    return Boolean(banner && !banner.hidden && banner.textContent.includes("вставьте текст"));
  },
  { timeout: 30000 }
);
const removedButtons = await page2.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return root
    ? root.querySelectorAll("[data-action='clipboard'], [data-action='paste']").length
    : -1;
});
assert(removedButtons === 0, "в тулбаре остались лишние кнопки Check Entry");
await page2.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const panel = root?.querySelector("[data-role='paste-panel']");
  if (panel) panel.hidden = false;
});
await page2.locator("#hwgc-root .hwgc-paste-text").fill(
  "Резервный текст с ашибкой в течении дня."
);
await page2.locator("#hwgc-root [data-action='paste-check']").click();
await page2.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return Boolean(root && root.querySelectorAll(".hwgc-issue").length);
  },
  { timeout: 45000 }
);
const fallbackCards = await page2.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return [...(root ? root.querySelectorAll(".hwgc-issue") : [])].map((card) => ({
    rule: card.querySelector(".hwgc-rule")?.textContent || "",
    message: card.querySelector(".hwgc-msg")?.textContent || ""
  }));
});
assert(
  fallbackCards.some((card) => card.rule === "HUNSPELL" && card.message.includes("ашибкой")),
  "Резервная вставка текста не проверяется"
);
console.log("Google Docs paste fallback passed");
await context.close();
