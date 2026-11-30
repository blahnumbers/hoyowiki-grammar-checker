import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.resolve(__dirname, "..", "extension", "background.js"), "utf8");
const start = source.indexOf("function splitChunks");
const end = source.indexOf("async function languageToolCheck");
assert.ok(start >= 0 && end > start, "splitChunks not found in background.js");
const splitChunks = new Function(`${source.slice(start, end)}; return splitChunks;`)();

const isWordChar = (char) => /[A-Za-zА-Яа-яЁё0-9]/.test(char || "");
const assertNoWordSplit = (text, limit) => {
  const chunks = splitChunks(text, limit);
  let offset = 0;
  for (const chunk of chunks) {
    offset += chunk.length;
    if (offset >= text.length) continue;
    assert.ok(
      !(isWordChar(text[offset - 1]) && isWordChar(text[offset])),
      `chunk boundary splits a word at ${offset}: …${text.slice(offset - 12, offset)}|${text.slice(offset, offset + 12)}…`
    );
  }
  assert.equal(chunks.join(""), text, "chunks must reconstruct the source text");
};

// A long word right at the limit must move to the next separator.
assertNoWordSplit("а".repeat(60) + " " + "б".repeat(60), 50);
assertNoWordSplit("Первое предложение. Второе предложение. " + "слово ".repeat(40), 40);
assertNoWordSplit("x".repeat(120) + " tail", 100);
assertNoWordSplit("короткий текст без длинных слов", 1000);

console.log("chunk boundaries OK");
