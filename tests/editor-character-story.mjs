// Character Archive editor (owner's live test, 2026-12-05):
// - the character story ("Описание", a header child of the Abstract module,
//   markup from the real editor) written into an empty block pays Character
//   Stories (pushed) 100 / 100;
// - a Talent Overview added alone to an empty recommendations module pays
//   80 / 60 (it has no cards, only a heading and text).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "900430";
const story =
  "<p>В Снежной фамилия Стривожа обладает немалым весом.<br>Этот древний клан появился на заснеженных землях ещё до наступления смутных времён.</p>";
const talentOverview =
  "<h2>Обзор талантов</h2><p>Весна наносит урон Крио и усиливает отряд своей Взрывной стихией.</p>";

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Галерея персонажей / Играбельные персонажи</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="0_baseInfo">
      <div class="ed-module-wrapper">
        <div class="ed-module-top"><div class="ed-module-title">Аннотация</div></div>
        <div class="ed-module-content">
          <div class="ProseMirror">Весна.</div>
          <div class="ed-module-header-child" id="story-child">
            <div class="ed-module-header-child-container">
              <div class="ed-module-header-child-top">
                <div class="ed-module-header-child-title">Описание</div>
              </div>
              <div class="et-text-tiptap-wrapper ed-module-header-child-desc"><div class="et-text-tiptap"><div class="et-text-tiptap-editor">
                <div class="ProseMirror" id="story"></div>
              </div></div></div>
            </div>
            <div class="ed-module-header-child-btn"><div level="1" class="et-button">Подтвердить</div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="ed-module" id="34_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Рекомендации по оружию, артефактам и отрядам</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div level="1" class="et-button">Подтвердить</div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="recs"></div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Весна",
  desc: "<p>Весна.</p>",
  version: "1",
  menu_name: "Галерея персонажей",
  modules: [
    { id: "6", name: "Описание", components: [{ component_id: "story", data: JSON.stringify({ list: [] }) }] },
    { id: "34", name: "Рекомендации по оружию, артефактам и отрядам", components: [{ component_id: "customize", data: JSON.stringify({ data: "" }) }] }
  ]
};

const { context } = await launchExtension({
  name: "editor-character-story",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(2600);
await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='open-floating']")?.click());
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector("[data-action='view-reward']")?.click());
await page.waitForTimeout(1600);

const read = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    return {
      total: Number(root.querySelector(".hwgc-rw-total.orig")?.getAttribute("data-rw-min")) || 0,
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        points: Number(row.getAttribute("data-rw-min")) || 0,
        loc: Number(row.getAttribute("data-rw-loc-min")) || 0
      }))
    };
  });

assert.equal((await read()).total, 0, "до правки 0");

// The story.
await page.evaluate((html) => {
  document.querySelector("#story").innerHTML = html;
  document.querySelector("#story-child .et-button[level='1']").click();
}, story);
await page.waitForTimeout(2200);
const withStory = await read();
console.log("STORY", JSON.stringify(withStory));
const stories = withStory.rows.find((row) => /Character Stories/.test(row.name));
assert.ok(stories, `строка Character Stories: ${JSON.stringify(withStory.rows)}`);
assert.equal(stories.points, 100);
assert.equal(stories.loc, 100);

// A Talent Overview alone.
await page.evaluate((html) => {
  document.querySelector("[id='34_customize'] .ed-module-btn-edit").click();
  document.querySelector("#recs").innerHTML = html;
  document.querySelector("[id='34_customize'] .ed-module-btn .et-button[level='1']").click();
}, talentOverview);
await page.waitForTimeout(2200);
const withOverview = await read();
console.log("OVERVIEW", JSON.stringify(withOverview));
const overview = withOverview.rows.find((row) => /Talent Overview/.test(row.name));
assert.ok(overview, `строка Talent Overview: ${JSON.stringify(withOverview.rows)}`);
assert.equal(overview.points, 80);
assert.equal(overview.loc, 60);
assert.ok(!withOverview.rows.some((row) => /edit|правк/i.test(row.name) && row.points === 10), "не базовая правка");

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor character story OK");
