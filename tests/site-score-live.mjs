import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-site-score-"));
const entryId = "900907";
const auditId = "sitescore1";

const table = `<table><tbody>
  <tr><td>Шаг</td><td>Описание</td></tr>
  <tr><td>1. Первый шаг</td><td>Описание шага</td></tr>
  <tr><td>2. Второй шаг</td><td>Описание шага</td></tr>
</tbody></table>`;

const oldPage = {
  id: entryId,
  name: "Проверка окна",
  desc: "",
  version: "1",
  menu_name: "Quests",
  modules: [
    {
      id: "131",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>Текст.</p>" }) }]
    },
    {
      id: "132",
      name: "Прохождение",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({
            data: "<p>Дополнительный текст прохождения задания.</p><table><tbody><tr><td>Шаг</td><td>Описание</td></tr><tr><td>1. Первый шаг</td><td>Описание шага</td></tr></tbody></table>"
          })
        }
      ]
    }
  ]
};

const newPage = {
  id: entryId,
  name: "Проверка окна",
  desc: "",
  version: "2",
  menu_name: "Quests",
  modules: [
    {
      id: "131",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: `<p>Текст.</p>${table}` }) }]
    }
  ]
};

const defaults = (min, max) => [
  { type: "FirstTimeEditing", score: "0", min_score: String(min), max_score: String(max) },
  { type: "ErrorCorrection", score: "0", min_score: "10", max_score: "10" },
  { type: "UnpublishedContent", score: "0", min_score: "50", max_score: "100" },
  { type: "Non", score: "0", min_score: "0", max_score: "0" },
  { type: "AddNewContent", score: "0", min_score: "10", max_score: String(max) }
];
const scores = {
  scores: [{ module_id: "131", module_name: "Properties", default_scores: defaults(10, 200) }]
};

// The real popup: `.ed-scores-pop` (writer) and the same popup in the audit
// with "Оценка повторной проверки" / "Мой результат".
const scorePopup = (total, audit) => `
  <div class="ed-scores-pop">
    <div class="ed-scores-pop-overlay"></div>
    <div class="ed-scores-pop-container">
      <div class="ed-scores-pop-header">${audit ? "Оценка повторной проверки" : "Самооценка редактора"}</div>
      <div class="ed-scores-pop-content">
        <div class="ed-scores-pop-content-tabs">
          <div class="ed-scores-pop-content-tabs-item active"><span class="ed-scores-pop-content-tabs-name">Подробности</span></div>
        </div>
        <div class="ed-scores-pop-content-page">
          <div class="ed-scores-pop-content-page-types"><div class="ed-scores-pop-content-page-types-title">Тип</div></div>
          <div class="curModuleScores_UjNtb">
            <div class="selfScore_KIwXS"><div>Мой результат</div>
              <div class="ed-number-input"><div class="ed-number-input-content">
                <input type="text" class="ed-number-input-inner operate" value="${total}">
              </div></div>
            </div>
          </div>
        </div>
      </div>
      <div class="ed-scores-pop-bottom">
        <div class="auditResult_apODm">
          <div class="left_llqvP selfScore_xb5Mk"><span>Самооценка редактора</span> <span class="score_ybN6A">500</span></div>
          <div class="right_lLzde">
            ${
              audit
                ? `<div class="auditScore_cHC4"><span>Оценка повторной проверки</span> <span class="score_ybN6A" id="audit-total">${total}</span></div>
                   <div class="auditorScore_5KBHo"><div class="auditorScoreText_srmuj">Мой результат</div> <span class="score_ybN6A">0</span></div>`
                : `<div class="auditScore_cHC4"><span>Итоговый результат</span> <span class="score_ybN6A" id="writer-total">${total}</span></div>`
            }
          </div>
        </div>
      </div>
    </div>
  </div>`;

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
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);

await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Сравнение версий.</p></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Статья</h1><p>Текст.</p></main></body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload;
  if (url.pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page: newPage, audit_scores: {} } };
  } else if (url.pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page: oldPage } };
  } else if (url.pathname.endsWith("/score/default_module_score")) {
    payload = { retcode: 0, message: "OK", data: scores };
  } else {
    payload = { retcode: -1, message: "unexpected" };
  }
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

async function openPanel(url) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(2200);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForTimeout(2600);
  return { page, errors };
}

const banner = (page) =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const node = root?.querySelector("[data-rw='banner']");
    return { hidden: node?.hidden, text: node?.innerText || "" };
  });

async function waitWarning(page, present) {
  await page.waitForFunction(
    (want) => {
      const root = document.querySelector("#hwgc-root")?.shadowRoot;
      const text = root?.querySelector("[data-rw='banner']")?.innerText || "";
      return /выше ожидаемой/i.test(text) === want;
    },
    present,
    { timeout: 8000 }
  );
}

// ---------------------------------------------------------------- audit ----
const audit = await openPanel(
  `https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`
);
const auditBase = await banner(audit.page);
console.log("AUDIT BASE", JSON.stringify(auditBase));

await audit.page.evaluate((html) => {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  document.body.appendChild(holder.firstElementChild);
}, scorePopup(500, true));
await waitWarning(audit.page, true);
const auditOver = await banner(audit.page);
console.log("AUDIT OVER", JSON.stringify(auditOver));
assert.match(auditOver.text, /500/, `в аудите нет выбранной суммы: ${auditOver.text}`);

await audit.page.evaluate(() => {
  document.querySelector("#audit-total").textContent = "10";
});
await waitWarning(audit.page, false);
console.log("AUDIT CLEARED");

await audit.page.evaluate(() => {
  document.querySelector(".ed-scores-pop")?.remove();
});
await waitWarning(audit.page, false);
assert.deepEqual(audit.errors, [], `ошибки страницы аудита: ${audit.errors.join("; ")}`);

// --------------------------------------------------------------- editor ----
const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Quests / Проверка окна</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="131_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top"><div class="ed-module-title">Подробности</div><div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror">Текст статьи для проверки награды.</div></div>
      </div>
    </div>
    <div class="ed-module" id="132_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top"><div class="ed-module-title">Прохождение</div></div>
        <div class="ed-module-content">
          <p>Дополнительный текст прохождения задания.</p>
          <table><tbody>
            <tr><td>Шаг</td><td>Описание</td></tr>
            <tr><td>1. Первый шаг</td><td>Описание шага</td></tr>
          </tbody></table>
        </div>
      </div>
    </div>
  </div></div>
</body></html>`;
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
const editor = await openPanel(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`);
const editorState = await editor.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return {
    host: Boolean(root),
    reward: Boolean(root?.querySelector("[data-role='reward-view']")),
    status: root?.querySelector("[data-role='status']")?.innerText || "",
    summary: (root?.querySelector("[data-rw='summary']")?.innerText || "").replace(/\s+/g, " ").slice(0, 120),
    banner: root?.querySelector("[data-rw='banner']")?.innerText || ""
  };
});
console.log("EDITOR STATE", JSON.stringify(editorState));
editor.page.on("console", (message) => {
  if (/HWGC-SITE/.test(message.text())) console.log("LOG", message.text().slice(0, 200));
});
await editor.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-rw-action='editor-total']")?.click();
});
await editor.page.waitForTimeout(2500);
const editorTotal = await editor.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return {
    totals: [...(root?.querySelectorAll(".hwgc-rw-total") || [])].map((x) => x.innerText.replace(/\s+/g, " ")),
    menu: root?.querySelector("[data-rw='menu']")?.value || ""
  };
});
console.log("EDITOR TOTAL", JSON.stringify(editorTotal));
const wholeReward = Number(
  String(editorTotal.totals[0] || "").replace(/[^\d]/g, "")
) || 0;
await editor.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-rw-action='editor-delta']")?.click();
});
await editor.page.waitForTimeout(1500);

// Confirm a real edit so the current-edit reward is non-zero.
await editor.page.evaluate(() => {
  document.querySelector("[id='131_customize'] .ed-module-btn-edit")?.click();
  const text = document.querySelector("[id='131_customize'] .ProseMirror");
  if (text) text.textContent = "Новый текст статьи для проверки награды.";
  document.querySelector("[id='131_customize'] .et-button[level='1']")?.click();
});
await editor.page.waitForTimeout(2200);
const editReward = await editor.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const text = root?.querySelector(".hwgc-rw-total.orig")?.innerText || "";
  return Number(String(text).replace(/[^\d]/g, "")) || 0;
});
console.log("EDIT REWARD", editReward, "WHOLE", wholeReward);
assert.ok(editReward > 0, `правка не дала награду: ${editReward}`);
assert.ok(
  wholeReward > editReward * 1.1,
  `награда за всю статью (${wholeReward}) должна быть заметно больше правки (${editReward})`
);

// The score dialog equals the whole-article reward: it is far above the
// current edit, so the warning must use the edit reward, not the article one.
await editor.page.evaluate((html) => {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  document.body.appendChild(holder.firstElementChild);
}, scorePopup(wholeReward, false));
await waitWarning(editor.page, true);
const editorOver = await banner(editor.page);
console.log("EDITOR OVER", JSON.stringify(editorOver));
assert.match(
  editorOver.text,
  /выше ожидаемой награды/,
  `нет предупреждения о завышенной награде: ${editorOver.text}`
);
assert.ok(
  !/10\s*%/.test(editorOver.text),
  `в предупреждении остался процент: ${editorOver.text}`
);
assert.ok(
  !new RegExp(`\\(${wholeReward}\\)`).test(editorOver.text),
  `в предупреждении осталась награда за всю статью: ${editorOver.text}`
);
const danger = await editor.page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const node = root?.querySelector("[data-rw-site-warning]");
  return node
    ? { cls: node.className, bg: getComputedStyle(node).backgroundColor }
    : null;
});
console.log("EDITOR DANGER", JSON.stringify(danger));
assert.ok(danger, "у предупреждения о награде нет своего элемента");
assert.match(danger.cls, /hwgc-rw-warning-danger/, "нет красного класса у предупреждения");
assert.match(danger.bg, /232,\s*72,\s*72/, `нет красного фона: ${danger.bg}`);

await editor.page.evaluate(() => {
  document.querySelector("#writer-total").textContent = "0";
});
await waitWarning(editor.page, false);
console.log("EDITOR CLEARED");

// The total may live only in the slider input, without a numeric label.
await editor.page.evaluate(() => {
  document.querySelector(".ed-scores-pop")?.remove();
});
await editor.page.evaluate(() => {
  const holder = document.createElement("div");
  holder.innerHTML = `
    <div class="ed-scores-pop">
      <div class="ed-scores-pop-header">Самооценка редактора</div>
      <div class="ed-scores-pop-bottom">
        <div class="auditScore_cHC4"><span>Итоговый результат</span>
          <input type="text" class="ed-number-input-inner" value="500">
        </div>
      </div>
    </div>`;
  document.body.appendChild(holder.firstElementChild);
});
await waitWarning(editor.page, true);
const inputOnly = await banner(editor.page);
console.log("EDITOR INPUT ONLY", JSON.stringify(inputOnly));
assert.match(inputOnly.text, /500/, `нет суммы из поля ввода: ${inputOnly.text}`);

assert.deepEqual(editor.errors, [], `ошибки страницы редактора: ${editor.errors.join("; ")}`);

await context.close();
console.log("site score live OK");
