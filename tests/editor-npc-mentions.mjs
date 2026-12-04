import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "900913";

const mentionsHtml = `
  <table><tbody>
    <tr><td>
      <div class="custom-entry-wrapper" name="Рэйндоттир">Рэйндоттир</div>
      <div class="custom-entry-wrapper" name="Царица">Царица</div>
    </td></tr>
    <tr><td id="mention-text">Разговор о прошлом Анастасии. Рэйндоттир: Небесный порядок стёр из твоей памяти лишь третьего Сошедшего.</td></tr>
  </tbody></table>`;

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">NPC Archive / Тестовая статья</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="93_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Упоминания</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div class="tw-flex tw-gap-3"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="mentions-content">${mentionsHtml}</div></div>
      </div>
    </div>
  </div></div>
  <div class="ed-bottom"><div class="ed-bottom-btn">
    <div class="et-button">Отправить</div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  modules: [
    {
      id: "93",
      name: "Упоминания",
      components: [{ component_id: "customize", data: JSON.stringify({ data: mentionsHtml }) }]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "npc-mentions",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
});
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(2600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1800);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (value) => Number(value) || 0;
    const totals = [...root.querySelectorAll(".hwgc-rw-total")].map((node) => ({
      cls: node.className,
      value: number(node.getAttribute("data-rw-min"))
    }));
    return {
      original: (totals.find((t) => !/\bloc\b/.test(t.cls)) || {}).value || 0,
      localization: (totals.find((t) => /\bloc\b/.test(t.cls)) || {}).value || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      }))
    };
  });

assert.equal((await read()).original, 0, "before editing the reward must be 0");

await page.evaluate(() => {
  document.querySelector("[id='93_customize'] .ed-module-btn-edit")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const cell = document.querySelector("#mention-text");
  if (cell) cell.textContent = "Разговор о прошлом Анастасии был изменён.";
  document.querySelector("[id='93_customize'] .et-button[level='1']")?.click();
});
await page.waitForTimeout(2400);

const result = await read();
console.log("MENTIONS TEXT EDIT", JSON.stringify(result));
assert.equal(result.original, 10, `a text edit inside Mentions must cost 10: ${JSON.stringify(result)}`);
assert.equal(result.localization, 10, `localization of a Mentions text edit must be 10: ${JSON.stringify(result)}`);
assert.ok(
  result.rows.some((row) => /Mentions|Упоминания/i.test(row.name) && row.points === 10),
  `the 10-point edit must be attached to Mentions: ${JSON.stringify(result.rows)}`
);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("npc mentions edit OK");
