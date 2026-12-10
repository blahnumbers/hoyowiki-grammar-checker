import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

// "Ignored words" joined the personal dictionary: words saved there move into
// the dictionary once, without duplicates, and the retired settings are gone.

const { context, worker } = await launchExtension({ name: "settings-migration", checklist: false });
try {
  await worker.evaluate(async () => {
    await chrome.storage.local.set({
      userDictionary: [{ id: "ud_1", text: "Паймон", lang: "ru", addedAt: 1 }]
    });
    await chrome.storage.sync.set({
      ignoredWords: "паймон, Фонтейн;  Hydro  ",
      termEnglish: false,
      termCasing: true,
      termSlang: false
    });
  });
  await worker.evaluate(() => migrateRetiredSettings());
  const result = await worker.evaluate(async () => ({
    local: (await chrome.storage.local.get("userDictionary")).userDictionary,
    sync: await chrome.storage.sync.get(null)
  }));

  assert.deepEqual(
    result.local.map((entry) => [entry.text, entry.lang]),
    [
      ["Паймон", "ru"],
      ["Фонтейн", "any"],
      ["Hydro", "any"]
    ],
    "слова из исключений должны перейти в словарь без повторов"
  );
  assert.deepEqual(
    result.sync.userDictionary.map((entry) => entry.text),
    ["Паймон", "Фонтейн", "Hydro"],
    "синхронизированная копия словаря"
  );
  for (const key of ["ignoredWords", "termEnglish", "termCasing", "termSlang"]) {
    assert.ok(!(key in result.sync), `старая настройка ${key} не удалена`);
  }

  // A second run changes nothing.
  await worker.evaluate(() => migrateRetiredSettings());
  const again = await worker.evaluate(
    async () => (await chrome.storage.local.get("userDictionary")).userDictionary
  );
  assert.equal(again.length, 3, "повторный запуск не должен ничего добавлять");
  console.log("SETTINGS MIGRATION OK");
} finally {
  await context.close();
}
