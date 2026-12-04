// Firearm rules: pure-function tests, no browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const firearm = require("../../extension/content/scoring/firearm.js");
const amounts = (result) => result && [result.quantity, result.reward.min, result.localization.min];

test("sections are found by template module id, whatever the title", () => {
  assert.equal(firearm.sectionForModule("10164", "").id, "firearm-customization");
  assert.equal(firearm.sectionForModule("10164", "Personalizzazione").id, "firearm-customization");
  assert.equal(firearm.sectionForModule("10163").id, "gallery");
  assert.equal(firearm.sectionForModule("10162").id, "attributes");
  assert.equal(firearm.sectionForModule("", "Сборка оружия").id, "firearm-customization");
  assert.equal(firearm.sectionForModule("10165", "Дополнительно"), null);
});

test("rates", () => {
  assert.deepEqual(amounts(firearm.score(firearm.sectionFor("Firearm Customization"), "", { present: true })), [1, 50, 40]);
  assert.deepEqual(amounts(firearm.score(firearm.sectionFor("Gallery"), "", { images: 3 })), [3, 30, 30]);
  assert.deepEqual(amounts(firearm.score(firearm.sectionFor("Attributes"), "", { present: true })), [1, 10, 10]);
  assert.equal(firearm.ruleFor(firearm.sectionFor("Gallery"), "").id, "firearm/gallery");
});
