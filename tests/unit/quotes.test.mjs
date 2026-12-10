import assert from "node:assert/strict";
import test from "node:test";
import { coreWindow } from "../helpers/core-node.mjs";

const { core } = coreWindow("en-us");
const HINT = "Use straight quotes: ' and \".";

test("lists each typographic quote once, by section", () => {
  assert.equal(
    core.typographicQuoteWarning([
      { section: "Description", text: "Paimon’s “best” friend. Paimon’s again, ‘single’." },
      { section: "Story", text: "Plain 'straight' \"quotes\" only." },
      { section: "Lore", text: "Don’t stop." }
    ]),
    `Typographic quotes in English text: Paimon’s, “best”, ‘single’ (Description); Don’t (Lore). ${HINT}`
  );
});

test("shows five matches and counts the rest", () => {
  const text = ["a’1", "b’2", "c’3", "d’4", "e’5", "f’6", "g’7"].join(" ");
  assert.equal(
    core.typographicQuoteWarning([{ section: "", text }]),
    `Typographic quotes in English text: a’1, b’2, c’3, d’4, e’5 +2. ${HINT}`
  );
});

test("nothing to report", () => {
  assert.equal(core.typographicQuoteWarning([{ section: "Text", text: "It's \"fine\"." }]), "");
});
