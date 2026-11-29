import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "..", "extension");
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hwgc-audit-unchanged-"));
const entryId = "900906";
const auditId = "unchangedaudit1";

const table = `<table><tbody>
  <tr>
    <td colspan="1" rowspan="1" colwidth="492"><p><strong><span>Шаги</span></strong></p></td>
    <td colspan="1" rowspan="1"><p><strong><span>Прохождение</span></strong></p></td>
  </tr>
  <tr><td colspan="1" rowspan="1" colwidth="492"><p>1. Первый шаг</p></td><td colspan="1" rowspan="1"><p>Описание шага</p></td></tr>
  <tr><td colspan="1" rowspan="1" colwidth="492"><p>2. Второй шаг</p></td><td colspan="1" rowspan="1"><p>Описание шага</p></td></tr>
</tbody></table>`;

const page = {
  id: entryId,
  name: "Сапожник без сапог",
  desc: "",
  version: "1785926954",
  menu_name: "Quests",
  modules: [
    {
      id: "131",
      name: "Подробности",
      components: [{ component_id: "customize", data: JSON.stringify({ data: table }) }]
    },
    {
      id: "133",
      name: "Диалоги",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({
            data: "<p>Реплика первая.</p><p>Реплика вторая.</p>"
          })
        }
      ]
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
  scores: [
    { module_id: "131", module_name: "Properties", default_scores: defaults(10, 200) },
    { module_id: "133", module_name: "Dialogue", default_scores: defaults(10, 200) }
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
await worker.evaluate(async (id) => {
  await chrome.storage.sync.set({ autoCheck: false, grammar: false, spelling: false, terms: false });
  await chrome.storage.local.set({
    translationChecklist: {
      by_entry: {
        [id]: [
          {
            sheet: "Quests",
            kind: "quest",
            scope: "module",
            entry_id: Number(id),
            dialogue: 40,
            reward: 40,
            localization: 40
          }
        ]
      }
    },
    translationChecklistMeta: { generated_at: new Date().toISOString() }
  });
}, entryId);

await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);
await context.route("https://wiki.hoyolab.com/pc/genshin/audit/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html><body><main><h1>Аудит</h1><p>Сравнение версий.</p><iframe id="auditContentIframe" src="/pc/genshin/entry/${entryId}?audit_lang=ru-ru"></iframe></main></body></html>`
  })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><html><body><main><h1>Статья</h1><p>Просмотр внутри аудита.</p></main></body></html>"
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let payload;
  if (url.pathname.endsWith("/get_audit_content")) {
    payload = { retcode: 0, message: "OK", data: { page, audit_scores: {} } };
  } else if (url.pathname.endsWith("/entry_page_v2")) {
    payload = { retcode: 0, message: "OK", data: { page } };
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

const tab = await context.newPage();
const errors = [];
tab.on("pageerror", (error) => errors.push(error.message));
await tab.goto(`https://wiki.hoyolab.com/pc/genshin/audit/${auditId}?audit_lang=ru-ru`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await tab.waitForTimeout(1200);
await tab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await tab.waitForTimeout(300);
await tab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await tab.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return Boolean(root?.querySelector("[data-rw='summary'] .hwgc-rw-total"));
  },
  { timeout: 30000 }
);
await tab.waitForTimeout(600);

const result = await tab.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  const danger = root.querySelector(".hwgc-rw-warning-danger");
  return {
    total: root.querySelector("[data-rw='summary'] .hwgc-rw-total")?.innerText || "",
    banner: root.querySelector("[data-rw='banner']")?.innerText || "",
    danger: danger
      ? {
          text: danger.innerText,
          background: getComputedStyle(danger).backgroundColor
        }
      : null,
    rows: [...root.querySelectorAll(".hwgc-rw-mod.audit")].map((card) => ({
      title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
      points: card.querySelector(".hwgc-rw-points")?.innerText || ""
    }))
  };
});
console.log("AUDIT", JSON.stringify(result));

const number = (text) => Number(String(text).replace(/[^\d]/g, "")) || 0;
assert.equal(number(result.total), 0, `в неизменённой статье награда должна быть 0: ${result.total}`);
assert.ok(
  !result.rows.some((row) => /Диалог/i.test(row.title) && number(row.points) > 0),
  `диалоги получили награду без изменений: ${JSON.stringify(result.rows)}`
);
assert.match(
  result.banner,
  /Ширина колонок изменена/,
  `нет предупреждения о колонках в аудите: ${result.banner}`
);
assert.ok(
  result.danger,
  `предупреждение аудита не выделено красным: ${result.banner}`
);
assert.match(
  result.danger.background,
  /232,\s*72,\s*72/,
  `у предупреждения аудита нет красного фона: ${result.danger.background}`
);

// The moderator's score dialog on an unchanged article: any positive score is
// above the expected 0 and must warn immediately.
await tab.evaluate(() => {
  const holder = document.createElement("div");
  holder.innerHTML = `
    <div class="ed-scores-pop">
      <div class="ed-scores-pop-container">
        <div class="ed-scores-pop-content">
          <div class="ed-scores-pop-content-page">
            <div class="curModuleScores_UjNtb">
              <div class="selfScore_KIwXS"><div>Мой результат</div>
                <div class="ed-number-input"><input type="text" class="ed-number-input-inner" value="500"></div>
              </div>
            </div>
          </div>
        </div>
        <div class="ed-scores-pop-bottom">
          <div class="auditResult_apODm">
            <div class="left_llqvP selfScore_xb5Mk"><span>Самооценка редактора</span> <span class="score_ybN6A">500</span></div>
            <div class="right_lLzde">
              <div class="auditScore_cHC4"><span>Оценка повторной проверки</span> <span class="score_ybN6A" id="audit-total">500</span></div>
              <div class="auditorScore_5KBHo"><div class="auditorScoreText_srmuj">Мой результат</div> <span class="score_ybN6A">0</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(holder.firstElementChild);
});
await tab.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return /выше ожидаемой/i.test(
      root?.querySelector("[data-rw='banner']")?.innerText || ""
    );
  },
  { timeout: 8000 }
);
const siteWarning = await tab.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  return root?.querySelector("[data-rw='banner']")?.innerText || "";
});
console.log("SITE WARNING", JSON.stringify(siteWarning));
assert.match(
  siteWarning,
  /На сайте выбрана награда 500/,
  `нет предупреждения о завышенной награде: ${siteWarning}`
);
assert.match(
  siteWarning,
  /выше ожидаемой награды/,
  `нет формулировки о превышении: ${siteWarning}`
);
assert.ok(
  !/10\s*%/.test(siteWarning),
  `в предупреждении остался процент: ${siteWarning}`
);

// Lowering the score to the expected 0 removes the warning.
await tab.evaluate(() => {
  document.querySelector("#audit-total").textContent = "0";
  const input = document.querySelector(".ed-scores-pop input");
  if (input) input.value = "0";
});
await tab.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return !/выше ожидаемой/i.test(
      root?.querySelector("[data-rw='banner']")?.innerText || ""
    );
  },
  { timeout: 8000 }
);

assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
await context.close();
console.log("audit unchanged columns OK");
