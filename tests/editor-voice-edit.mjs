// A voice-over line that already existed and was rewritten pays the base
// edit reward, 10, not another 30 (owner, 2026-12-06).  The editor shows
// voice-over as a block of the Abstract; its data is the voice module.
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, readReward, routeEditor, setModuleData } from "./helpers/editor-page.mjs";

const entryId = "900604";
const voice = (desc) => ({ list: [{ title: "Привет", desc }] });
const apiPage = {
  name: "Тестовый персонаж",
  desc: "<p>Короткое описание персонажа.</p>",
  version: "1",
  menu_name: "Галерея персонажей",
  modules: [{ id: "7", name: "Озвучивание", components: [{ component_id: "voice", data: JSON.stringify(voice("Старая реплика.")) }] }]
};

const { context } = await launchExtension({
  name: "editor-voice-edit",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors: pageErrors } = await openEditor(context, entryId);
assert.equal((await readReward(page)).original, 0, "до изменений награда должна быть 0");

await setModuleData(page, "7", "voice", voice("Новая, переписанная реплика персонажа."));
const after = await readReward(page);
console.log("AFTER", JSON.stringify(after.rows));
assert.equal(after.original, 10, `переписанная реплика Voice-Over = 10: ${JSON.stringify(after.rows)}`);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor voice edit OK");
