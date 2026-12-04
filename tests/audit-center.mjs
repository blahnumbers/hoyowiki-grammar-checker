import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";

const rows = Array.from(
  { length: 8 },
  (_, index) => `
    <tr>
      <td>${13730 + index}</td>
      <td>Article ${index + 1}</td>
      <td>en-us</td>
      <td>Definitions</td>
      <td>237301566</td>
      <td>2026.11.30 15:57:38</td>
      <td><a href="/pc/genshin/audit/abc${index}">Review</a></td>
    </tr>`
).join("");

const pageHtml = `<!doctype html><html lang="ru"><head><title>Центр проверки</title></head>
<body><main>
  <h1>Центр проверки</h1>
  <table><thead><tr><th>ID</th><th>Title</th><th>Language</th><th>Category</th></tr></thead>
  <tbody>${rows}</tbody></table>
</main></body></html>`;

const { context, worker } = await launchExtension({
  name: "audit-center",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);

await context.route("https://wiki.hoyolab.com/pc/genshin/audit_center**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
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
await page.goto("https://wiki.hoyolab.com/pc/genshin/audit_center", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(2200);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  if (!root) return null;
  const number = (value) => Number(value) || 0;
  const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
    cls: node.className,
    value: number(node.getAttribute("data-rw-min"))
  }));
  return {
    original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
    localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
    modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      points: number(card.querySelector(".hwgc-rw-rule")?.getAttribute("data-rw-min")),
      virtual: card.classList.contains("virtual")
    })),
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].length
  };
});

console.log("AUDIT CENTER", JSON.stringify(result));
assert.equal(result.original, 0, `на странице списка награда должна быть 0: ${result.original}`);
assert.equal(result.localization, 0, `локализация на странице списка: ${result.localization}`);
assert.equal(result.modules.length, 0, `не должно быть модулей: ${JSON.stringify(result.modules)}`);
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);

await context.close();
console.log("audit center OK");
