import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";

const entryHtml = `<!doctype html><html lang="ru"><head><title>Тест</title></head>
<body><main class="genshin-entry-page">
  <h1>Одетта</h1>
  <p>В тексте есть ашибка, которую проверка должна найти.</p>
  <div class="custom-post-wrapper">
    <div class="custom-post-list">
      <div class="custom-post-item">
        <div class="card_P6NnE">
          <div class="post-title">фплох ъъъъ форма ссылки на HoYoLab</div>
          <div class="post-body">Этот текст взят из карточки внешней ссылки и не является текстом статьи.</div>
        </div>
      </div>
    </div>
  </div>
</main></body></html>`;

const { context, worker } = await launchExtension({
  name: "skip-post",
  settings: {
    autoCheck: false,
    grammar: false,
    spelling: true,
    terms: false,
    language: "ru"
  }
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/9041**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: entryHtml })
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
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/9041?lang=ru-ru", {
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
  () =>
    (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-issue").length ||
      0) > 0,
  { timeout: 30000 }
);

const issues = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  if (!root) return [];
  return [...root.querySelectorAll(".hwgc-issue")].map((issue) => issue.innerText);
});
console.log("ISSUES", JSON.stringify(issues).slice(0, 1200));
assert.ok(
  issues.every((text) => !/фплох|ъъъъ/i.test(text)),
  `проверялся текст внутри ссылки-карточки HoYoLab: ${issues.join(" | ")}`
);
assert.ok(
  issues.some((text) => /ашибка/i.test(text)),
  `проверка не запустилась или не нашла контрольную ошибку: ${issues.join(" | ")}`
);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("skip custom post OK");
