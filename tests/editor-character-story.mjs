// Character Archive editor (owner's live test, 2026-12-05):
// - the character story ("Описание", the story module the editor shows as a
//   block of the Abstract) written into an empty block pays Character
//   Stories (pushed) 100 / 100;
// - a Talent Overview added alone to an empty recommendations module pays
//   80 / 60 (it has no cards, only a heading and text).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { customModule, openEditor, readReward, routeEditor, setModuleData, setModuleHtml } from "./helpers/editor-page.mjs";

const entryId = "900430";
const story =
  "<p>В Снежной фамилия Стривожа обладает немалым весом.<br>Этот древний клан появился на заснеженных землях ещё до наступления смутных времён.</p>";
const talentOverview =
  "<h2>Обзор талантов</h2><p>Весна наносит урон Крио и усиливает отряд своей Взрывной стихией.</p>";
const apiPage = {
  name: "Весна",
  desc: "<p>Весна.</p>",
  version: "1",
  menu_name: "Галерея персонажей",
  modules: [
    { id: "6", name: "Описание", components: [{ component_id: "story", data: JSON.stringify({ list: [] }) }] },
    customModule("34", "Рекомендации по оружию, артефактам и отрядам", "")
  ]
};

const { context } = await launchExtension({
  name: "editor-character-story",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);
assert.equal((await readReward(page)).original, 0, "до правки 0");

// The story.
await setModuleData(page, "6", "story", { list: [{ title: "Описание", desc: story }] });
const withStory = await readReward(page);
console.log("STORY", JSON.stringify(withStory.rows));
const stories = withStory.rows.find((row) => /Character Stories/.test(row.name));
assert.ok(stories, `строка Character Stories: ${JSON.stringify(withStory.rows)}`);
assert.equal(stories.points, 100);
assert.equal(stories.loc, 100);

// A Talent Overview alone.
await setModuleHtml(page, "34", talentOverview);
const withOverview = await readReward(page);
console.log("OVERVIEW", JSON.stringify(withOverview.rows));
const overview = withOverview.rows.find((row) => /Talent Overview/.test(row.name));
assert.ok(overview, `строка Talent Overview: ${JSON.stringify(withOverview.rows)}`);
assert.equal(overview.points, 80);
assert.equal(overview.loc, 60);
assert.ok(!withOverview.rows.some((row) => /edit|правк/i.test(row.name) && row.points === 10), "не базовая правка");

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor character story OK");
