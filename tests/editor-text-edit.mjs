// Edits in a free-form module, paid over the published article: a sentence
// added inside an existing row is a content edit (10); a new row is new
// content, paid in full (30 / 20 per relationship row).
import assert from "node:assert/strict";
import { launchExtension, openRewardPanel } from "./helpers/extension.mjs";
import { customModule, readReward, routeEditor, setDraft } from "./helpers/editor-page.mjs";

const rowsHtml = (rows) => rows.map(([name, text]) => `<tr><td>${name}</td><td>${text}</td></tr>`).join("");
const sectionHtml = (rows) => `<h3>Связи</h3><table><tbody>${rowsHtml(rows)}</tbody></table>`;
const ROWS = [
  ["Связь 1", "Описание связи 1"],
  ["Связь 2", "Описание связи 2"]
];
const ODD = "<p>Заметки, которые не относятся ни к одному разделу.</p>";
const articlePage = (rows, odd = ODD) => ({
  name: "Тестовая статья",
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  modules: [customModule("10180", "Подробности", sectionHtml(rows)), customModule("10190", "Странный модуль", odd)]
});
const UNRECOGNISED = /не распознан и не оценён/;

const { context } = await launchExtension({
  name: "editor-text-edit",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => articlePage(ROWS), published: () => articlePage(ROWS) });

async function openEditor(entryId) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await openRewardPanel(page);
  return { page, errors };
}

// A sentence added inside an existing relationship row: content edit, 10.
{
  const { page, errors } = await openEditor("900909");
  assert.equal((await readReward(page)).original, 0, "до правки награда должна быть 0");
  await setDraft(page, articlePage([ROWS[0], ["Связь 2", "Дополнительное предложение в той же строке."]]));
  const textEdit = await readReward(page);
  console.log("TEXT EDIT", JSON.stringify(textEdit.rows));
  assert.equal(textEdit.original, 10, `текст в существующей строке должен стоить 10: ${textEdit.original}`);
  assert.ok(textEdit.localization <= textEdit.original, `локализация больше оригинала: ${JSON.stringify(textEdit)}`);
  // A recognised section, only reworded: no "unrecognised" warning.
  assert.doesNotMatch(textEdit.text, UNRECOGNISED, `ложное предупреждение: ${textEdit.text}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await page.close();
}

// A new table row is new content and is paid in full: 30 / 20.
{
  const { page, errors } = await openEditor("900908");
  await setDraft(page, articlePage([...ROWS, ["Связь 3", "Описание связи 3"]]));
  const newRow = await readReward(page);
  console.log("NEW ROW", JSON.stringify(newRow.rows));
  assert.equal(newRow.original, 30, `новая строка должна стоить 30: ${newRow.original}`);
  assert.equal(newRow.localization, 20, `локализация новой строки должна быть 20: ${newRow.localization}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await page.close();
}

// A module no rule knows, changed: the base edit reward and a warning.
{
  const { page, errors } = await openEditor("900906");
  await setDraft(page, articlePage(ROWS, "<p>Заметки, которые не относятся ни к одному разделу. И ещё одна.</p>"));
  const odd = await readReward(page);
  console.log("UNRECOGNISED", JSON.stringify(odd.rows));
  assert.equal(odd.original, 10, `правка неизвестного модуля = 10: ${JSON.stringify(odd.rows)}`);
  assert.match(odd.text, /не распознан и не оценён: Странный модуль/, `нет предупреждения: ${odd.text}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await page.close();
}

// Three new rows: 90 / 60.
{
  const { page, errors } = await openEditor("900907");
  await setDraft(page, articlePage([...ROWS, ...[3, 4, 5].map((index) => [`Связь ${index}`, `Описание связи ${index}`])]));
  const rows = await readReward(page);
  assert.equal(rows.original, 90, `три новые строки должны стоить 90: ${rows.original}`);
  assert.equal(rows.localization, 60, `локализация трёх строк должна быть 60: ${rows.localization}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await page.close();
}

await context.close();
console.log("editor text edit OK");
