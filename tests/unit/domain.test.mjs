// Domain rules: pure-function tests, no browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const domain = require("../../extension/content/scoring/domain.js");

const page = (id) => ({
  filter_values: { filter_key_67: { value_types: [{ id: String(id), value: "any language" }] } }
});
const amounts = (result) =>
  result && [result.quantity, result.reward.min, result.localization.min];

test("domain type comes from the language-independent filter id", () => {
  assert.equal(domain.typeFromPage(page(4389)), "mastery");
  assert.equal(domain.typeFromPage(page(4390)), "blessing");
  assert.equal(domain.typeFromPage(page(4391)), "forgery");
  assert.equal(domain.typeFromPage(page(4392)), "trounce");
  assert.equal(domain.typeFromPage(page(4393)), "quest");
  assert.equal(domain.typeFromPage(page(4394)), "special");
  assert.equal(domain.typeFromPage({}), "");
  assert.equal(domain.typeFromPage(page(9999)), "");
});

test("type text fallback (editor without page JSON)", () => {
  assert.equal(domain.typeFromText("Подземелье воли"), "forgery");
  assert.equal(domain.typeFromText("Domain of Forgery"), "forgery");
  assert.equal(domain.typeFromText("Trounce Domain"), "trounce");
  assert.equal(domain.typeFromText("Сюжетное подземелье"), "quest");
  assert.equal(domain.typeFromText("something else"), "");
});

test("Trials are paid by domain type; Quest and Special have none", () => {
  const trials = domain.sectionFor("Испытания");
  assert.deepEqual(amounts(domain.score(trials, "forgery", { present: true })), [1, 150, 80]);
  assert.deepEqual(amounts(domain.score(trials, "mastery", { present: true })), [1, 150, 80]);
  assert.deepEqual(amounts(domain.score(trials, "blessing", { present: true })), [1, 80, 40]);
  assert.deepEqual(amounts(domain.score(trials, "trounce", { present: true })), [1, 80, 40]);
  assert.equal(domain.score(trials, "quest", { present: true }), null);
  assert.equal(domain.score(trials, "special", { present: true }), null);
  assert.equal(domain.score(trials, "forgery", { present: false }), null);
});

test("per-row sections pay 20/10 per row in every domain type", () => {
  for (const title of ["Recommended Elements", "Рекомендуемые элементы", "Trial Characters", "Пробные персонажи", "Monster List", "Список монстров", "Rewards", "Награды"]) {
    const section = domain.sectionFor(title);
    assert.ok(section, title);
    for (const type of ["forgery", "mastery", "blessing", "trounce", "quest", "special"]) {
      assert.deepEqual(amounts(domain.score(section, type, { rows: 3 })), [3, 60, 30], `${title} ${type}`);
    }
    assert.equal(domain.score(section, "forgery", { rows: 0 }), null);
  }
});

test("flat and counted sections", () => {
  const cases = [
    ["Attributes", { present: true }, [1, 10, 10]],
    ["Характеристики", { present: true }, [1, 10, 10]],
    ["Icons & Description", { present: true }, [1, 10, 10]],
    ["Loot", { present: true }, [1, 20, 20]],
    ["Трофеи", { present: true }, [1, 20, 20]],
    ["Location", { present: true }, [1, 20, 10]],
    ["Местоположение", { present: true }, [1, 20, 10]],
    ["Trial Features", { present: true }, [1, 10, 10]],
    ["Ley Line Disorder", { present: true }, [1, 10, 10]],
    ["Trial Description", { present: true }, [1, 10, 10]],
    ["Gallery", { images: 4 }, [4, 40, 40]],
    ["Additional Information", { records: 3 }, [3, 30, 30]],
    ["Дополнительно", { records: 2 }, [2, 20, 20]]
  ];
  for (const [title, units, expected] of cases) {
    assert.deepEqual(amounts(domain.score(domain.sectionFor(title), "quest", units)), expected, title);
  }
});

test("Location and Monster List are paid in Quest domains too", () => {
  assert.ok(domain.score(domain.sectionFor("Location"), "quest", { present: true }));
  assert.ok(domain.score(domain.sectionFor("Monster List"), "quest", { rows: 1 }));
});

test("containers and unknown sections", () => {
  assert.ok(domain.isContainer("Подробности"));
  assert.ok(domain.isContainer("Properties"));
  assert.ok(domain.isContainer("Details"));
  assert.equal(domain.sectionFor("Связанные подземелья"), null);
  assert.equal(domain.sectionFor(""), null);
  assert.equal(domain.sectionFor(null, "Trials"), domain.sectionFor("Trials"));
});

test("rule objects carry a stable id and the configured rates", () => {
  const rule = domain.ruleFor(domain.sectionFor("Trials"), "blessing");
  assert.equal(rule.id, "domain/trials");
  assert.equal(rule.reward.variants[0].min, 80);
  assert.equal(rule.localization.variants[0].min, 40);
});

test("unknown domain type shows the Trials range instead of guessing", () => {
  const trials = domain.sectionFor("Trials");
  const result = domain.score(trials, "", { present: true });
  assert.deepEqual(result.reward, { min: 80, max: 150 });
  assert.deepEqual(result.localization, { min: 40, max: 80 });
  // Other sections do not depend on the type.
  assert.deepEqual(domain.score(domain.sectionFor("Loot"), "", { present: true }).reward, { min: 20, max: 20 });
});

test("no rule for a section that is not paid in the type", () => {
  assert.equal(domain.ruleFor(domain.sectionFor("Trials"), "quest"), null);
  assert.equal(domain.ruleFor(domain.sectionFor("Trials"), "special"), null);
  assert.equal(domain.ruleFor(domain.sectionFor("Gallery"), "quest").reward.variants[0].unit, "image");
  assert.equal(
    domain.ruleFor(domain.sectionFor("Additional Information"), "forgery").reward.variants[0].unit,
    "module"
  );
});
