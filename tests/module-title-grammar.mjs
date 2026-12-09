import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";
import { routeLanguageTool } from "./helpers/languagetool.mjs";

const entryHtml = `<!doctype html><html lang="ru"><head><title>Test</title></head>
<body><main class="genshin-entry-page">
  <h1>Тестовая статья</h1>
  <div class="genshin-entry-child-page-module">
    <div class="entry-common-module-title"><span>Подробност</span></div>
    <div class="et-custom-editor"><p>Это обычный текст статьи с ашибкой для контроля.</p></div>
  </div>
</main></body></html>`;

const { context, worker } = await launchExtension({
  name: "module-title",
  settings: {
    autoCheck: false,
    grammar: true,
    spelling: true,
    terms: false,
    language: "ru",
    onlyAuthorText: false
  }
});
// LanguageTool: the offline stand-in.
await routeLanguageTool(context);
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/9045**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: entryHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ retcode: 0, message: "OK", data: {} }) })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } }) })
);

const page = await context.newPage();
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/9045?lang=ru-ru", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='check']")?.click();
});
await page.waitForFunction(
  () => (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-issue").length || 0) > 0,
  { timeout: 30000 }
);
const issues = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return [...(root ? root.querySelectorAll(".hwgc-issue") : [])].map((issue) => issue.innerText);
});
console.log("TITLE ISSUES", JSON.stringify(issues).slice(0, 800));
assert.ok(
  issues.some((text) => /Подробност/i.test(text)),
  `module title typo was not checked: ${issues.join(" | ")}`
);
await context.close();
console.log("module title grammar OK");
