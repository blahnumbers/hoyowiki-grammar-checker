import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../extension/content/i18n.js", import.meta.url), "utf8");
const instrumented = source.replace(
  "  const SUPPORTED = Object.keys(DICTS);",
  `  globalThis.__I18N_SETS = [
    ["reward", REWARD_KEYS, REWARD_EXTRA],
    ["warn", WARN_KEYS, WARN_EXTRA],
    ["audit", AUDIT_KEYS, AUDIT_EXTRA],
    ["editor", EDITOR_KEYS, EDITOR_EXTRA]
  ];
  globalThis.__I18N_DICTS = DICTS;
  const SUPPORTED = Object.keys(DICTS);`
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

const english = load("en-us");
const englishKeys = Object.keys(english.dicts["en-us"]).filter(
  (key) => typeof english.dicts["en-us"][key] === "string"
);
for (const lang of LANGS) {
  const loaded = load(lang);
  const dictionary = loaded.dicts[lang];
  assert.ok(dictionary, `нет словаря для ${lang}`);
  const missing = englishKeys.filter(
    (key) => typeof dictionary[key] !== "string" || !dictionary[key].trim()
  );
  assert.deepEqual(
    missing,
    [],
    `не переведено на ${lang}: ${missing.join(", ")}`
  );
}
for (const lang of LANGS) {
  const { api, sets } = load(lang);
  assert.equal(api.lang, lang, `язык определён неверно: ${lang} → ${api.lang}`);
  assert.equal(
    api.grammar,
    lang === "ru-ru" || lang === "en-us",
    `грамматика должна быть ${lang === "ru-ru" || lang === "en-us" ? "включена" : "отключена"}: ${lang}`
  );
  for (const [name, keys, extra] of sets) {
    const values = extra[lang];
    assert.ok(Array.isArray(values), `нет набора ${name} для ${lang}`);
    assert.equal(values.length, keys.length, `не совпадает число ключей ${name} для ${lang}`);
    for (const key of keys) {
      const value = api.t(key);
      assert.ok(value, `пустой перевод ${key} для ${lang}`);
    }
  }
  if (lang !== "en-us") {
    const translated = new Set();
    for (const [, keys] of sets) {
      for (const key of keys) {
        if (api.t(key) !== english.api.t(key)) translated.add(key);
      }
    }
    assert.ok(
      translated.size >= 20,
      `слишком много английских фолбэков для ${lang}: переведено ${translated.size}`
    );
  }
  for (const [key, value] of Object.entries({
    "counts.sections": null,
    "unit.relationship": null,
    "audit.compare": null,
    "checklist.dialogue": null,
    "audit.hideUnchanged": null
  })) {
    assert.ok(api.t(key), `нет ${key} для ${lang}`);
  }
}

assert.equal(load("es-es").api.t("counts.sections"), "secciones");
assert.equal(load("ja-jp").api.t("audit.status.added"), "追加");
assert.equal(load("ko-kr").api.t("warn.notArticle").includes("HoYoWiki"), true);
console.log("i18n OK: 15 languages");
