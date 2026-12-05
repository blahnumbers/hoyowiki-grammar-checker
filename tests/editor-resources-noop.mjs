// Editing a Teyvat's Resources Properties module without changing it pays
// nothing, before and after a reload of the editor (1915 Butter, RU).  The
// module markup is the real editor DOM (tests/editor-fixtures): entry cards
// with amounts and number inputs, whose icons the editor lazy-loads (a
// placeholder src replaced while the writer scrolls).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension } from "./helpers/extension.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  fs.readFileSync(path.join(__dirname, "golden", "fixtures", "1915-ru-ru.json"), "utf8")
);
const apiPage = fixture.apis["ru-ru"].data.page;
const entryId = String(apiPage.id);
const moduleHtml = (id) => {
  const module = apiPage.modules.find((item) => String(item.id) === id);
  return (module.components || [])
    .map((component) => {
      try {
        return JSON.parse(component.data || "{}").data || "";
      } catch {
        return "";
      }
    })
    .join("");
};
const realProps = fs.readFileSync(path.join(__dirname, "editor-fixtures", "1915-ru-properties.html"), "utf8");
// Icons not loaded yet: the editor shows a placeholder until the card is
// scrolled into view.
const PLACEHOLDER = "/_nuxt/img/avatar.7663739.png";
const props = realProps.replace(/src="[^"]*"( decoding="async" class="d-img-show")/g, `src="${PLACEHOLDER}"$1`);
assert.notEqual(props, realProps, "fixture has card icons");

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Ресурсы Тейвата / Кухонный ингредиент</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="13_baseInfo">
      <div class="ed-module-wrapper">
        <div class="ed-module-top"><div class="ed-module-title">Характеристики</div></div>
        <div class="ed-module-content"><div class="ProseMirror">Тип: Кухонный ингредиент.</div></div>
      </div>
    </div>
    <div class="ed-module" id="41_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Подробности</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div level="1" class="et-button">Подтвердить</div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="props">${props}</div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const { context } = await launchExtension({
  name: "editor-resources-noop",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) => {
  const lang = new URL(route.request().url()).searchParams.get("lang") || "ru-ru";
  const data = fixture.apis[lang]?.data || fixture.apis["ru-ru"].data;
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const pageErrors = [];
const page = await context.newPage();
page.on("pageerror", (error) => pageErrors.push(error.message));

async function openPanel() {
  await page.waitForTimeout(2600);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']")?.click());
  await page.waitForTimeout(1800);
}

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: Number(root.querySelector(".hwgc-rw-total.orig")?.getAttribute("data-rw-min")) || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: Number(row.getAttribute("data-rw-min")) || 0
      }))
    };
  });

await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, { waitUntil: "domcontentloaded", timeout: 60000 });
await openPanel();
const start = await read();
console.log("START", JSON.stringify(start));
assert.equal(start.total, 0, "до правки 0");

// Pencil; the icons load while scrolling; confirm without any change.
await page.evaluate(() => {
  document.querySelector("[id='41_customize'] .ed-module-btn-edit")?.click();
});
await page.waitForTimeout(500);
await page.evaluate((html) => {
  document.querySelector("#props").innerHTML = html;
}, realProps);
await page.waitForTimeout(300);
await page.evaluate(() => {
  document.querySelector("[id='41_customize'] .ed-module-btn .et-button[level='1']").click();
});
await page.waitForTimeout(2200);
const confirmed = await read();
console.log("CONFIRMED", JSON.stringify(confirmed));
assert.equal(confirmed.total, 0, `подтверждение без изменений = 0: ${JSON.stringify(confirmed.rows)}`);

// Reload the editor in the same tab.
await page.reload({ waitUntil: "domcontentloaded" });
await openPanel();
const reloaded = await read();
console.log("RELOADED", JSON.stringify(reloaded));
assert.equal(reloaded.total, 0, `после перезагрузки = 0: ${JSON.stringify(reloaded.rows)}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor resources no-op OK");
