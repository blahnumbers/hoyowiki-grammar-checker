// Content pushed by staff (the editor's "content notification", which marks
// the module in the store's moduleIdsUsedPGCContent) is not the writer's
// work: it pays nothing, in the current edit and in the whole article.  The
// writer's own changes to it afterwards are paid over the pushed state.
import assert from "node:assert/strict";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";
import { customModule, readReward, routeEditor, setDraft } from "./helpers/editor-page.mjs";

const entryId = "900706";
const articlePage = (text) => ({
  name: "Тестовая статья",
  desc: "<p>Короткое описание статьи.</p>",
  version: "1",
  menu_name: "Книги",
  modules: [customModule("18", "Текст", text)]
});
const PUBLISHED = "<p>Старый текст статьи.</p>";
const PUSHED = "<p>Текст, загруженный из уведомления сотрудников.</p>";

const { context } = await launchExtension({
  name: "notification-load",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => articlePage(PUBLISHED), published: () => articlePage(PUBLISHED) });

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, { waitUntil: "domcontentloaded", timeout: 60000 });
await openRewardPanel(page);
assert.equal((await readReward(page)).original, 0, "до загрузки награда 0");

// Staff content is loaded into the Text module.
await setDraft(page, articlePage(PUSHED), { moduleIdsUsedPGCContent: [18] });
const loaded = await readReward(page);
assert.equal(loaded.original, 0, `контент из уведомления не должен давать награду: ${JSON.stringify(loaded.rows)}`);

// The whole article does not pay it either (the description is paid: it
// is not staff content).
await page.evaluate(() =>
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-action='editor-total']")?.click()
);
await page.waitForTimeout(1500);
const full = await page.evaluate(() =>
  [...document.querySelector("#hwgc-root").shadowRoot.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
    title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
    text: card.innerText,
    points: [...card.querySelectorAll(".hwgc-rw-rule")].reduce((sum, row) => sum + (Number(row.getAttribute("data-rw-min")) || 0), 0)
  }))
);
console.log("FULL AFTER LOAD", JSON.stringify(full.map(({ title, points }) => ({ title, points }))));
const text = full.find((card) => card.title === "Текст");
assert.ok(text, "модуль «Текст» в оценке статьи");
assert.equal(text.points, 0, `контент из уведомления не должен давать награду: ${text.text}`);
assert.ok(/уведомлени/.test(text.text), `карточка объясняет 0: ${text.text}`);

// The writer then adds a section of their own: that pays.
await page.evaluate(() =>
  document.querySelector("#hwgc-root").shadowRoot.querySelector("[data-rw-action='editor-delta']")?.click()
);
await setDraft(page, articlePage(`${PUSHED}<h2>Примечания</h2><p>Собственная заметка автора о книге.</p>`), {
  moduleIdsUsedPGCContent: [18]
});
const edited = await readReward(page);
console.log("EDITED AFTER LOAD", JSON.stringify(edited.rows));
assert.ok(edited.original > 0, `правка автора после загрузки должна оплачиваться: ${JSON.stringify(edited.rows)}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("notification load OK");
