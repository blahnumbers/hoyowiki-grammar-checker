import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../extension/content/i18n.js", import.meta.url), "utf8");
const instrumented = source.replace(
  "  // The wiki's languages:",
  `  globalThis.__I18N_SETS = [
    ["reward", REWARD_KEYS, REWARD_EXTRA],
    ["warn", WARN_KEYS, WARN_EXTRA],
    ["audit", AUDIT_KEYS, AUDIT_EXTRA],
    ["editor", EDITOR_KEYS, EDITOR_EXTRA]
  ];
  globalThis.__I18N_DICTS = DICTS;
  // The wiki's languages:`
);

const LANGS = [
  "en-us", "ru-ru", "zh-cn", "zh-tw", "de-de", "es-es", "fr-fr", "id-id",
  "ja-jp", "ko-kr", "pt-pt", "th-th", "vi-vn", "tr-tr", "it-it"
];

function load(lang) {
  const sandbox = {
    console,
    window: {},
    navigator: { language: "en-US" },
    location: { search: `?lang=${lang}`, pathname: "/" },
    document: { documentElement: { lang: "" } },
    URLSearchParams
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(instrumented, sandbox);
  return {
    api: sandbox.window.__HWGC_I18N__,
    sets: sandbox.__I18N_SETS,
    dicts: sandbox.__I18N_DICTS
  };
}

// The interface is English or Russian; the wiki has 15 languages, and the
// article language is still detected among all of them.
const english = load("en-us");
const UI = ["en-us", "ru-ru"];
assert.deepEqual(Object.keys(english.dicts), UI, "interface languages: English and Russian only");

const englishKeys = Object.keys(english.dicts["en-us"]).filter(
  (key) => typeof english.dicts["en-us"][key] === "string"
);
const russian = load("ru-ru");
const missing = englishKeys.filter(
  (key) => typeof russian.dicts["ru-ru"][key] !== "string" || !russian.dicts["ru-ru"][key].trim()
);
assert.deepEqual(missing, [], `не переведено на русский: ${missing.join(", ")}`);
for (const [name, keys, extra] of russian.sets) {
  assert.deepEqual(Object.keys(extra), UI, `набор ${name}: только en-us и ru-ru`);
  for (const lang of UI) {
    assert.equal(extra[lang].length, keys.length, `не совпадает число ключей ${name} для ${lang}`);
  }
}

for (const lang of LANGS) {
  const { api } = load(lang);
  assert.equal(api.lang, lang, `язык определён неверно: ${lang} → ${api.lang}`);
  const ui = lang === "ru-ru" ? russian.api : english.api;
  for (const key of englishKeys) {
    assert.equal(api.t(key), ui.t(key), `${lang}: ${key} должен быть ${lang === "ru-ru" ? "русским" : "английским"}`);
  }
  assert.equal(
    api.grammar,
    lang === "ru-ru" || lang === "en-us",
    `грамматика должна быть ${lang === "ru-ru" || lang === "en-us" ? "включена" : "отключена"}: ${lang}`
  );
}

assert.equal(load("es-es").api.t("counts.sections"), "sections");
assert.equal(load("ru-ru").api.t("counts.sections"), "секций");
console.log("i18n OK: English and Russian interface, 15 wiki languages detected");
