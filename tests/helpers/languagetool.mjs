// A stand-in for the LanguageTool server.  The background worker posts each
// chunk of text to options.ltServer; context.route answers it here, so the
// grammar tests run offline and always get the same matches.
//
// Matches are found by pattern in the posted text and shaped like
// LanguageTool's (offset, length, message, shortMessage, replacements, rule).
// Besides real grammar errors the stub returns the style matches the
// extension must drop (dash and ellipsis rules), so the filters stay tested.

const RULES = [
  {
    pattern: /в течении/g,
    rule: { id: "V_TECHENIE", description: "в течение / в течении", issueType: "grammar" },
    message: "Возможно, имелось в виду «в течение» (предлог времени).",
    shortMessage: "в течение",
    replacements: ["в течение"]
  },
  {
    pattern: /\bThis are\b/g,
    rule: { id: "THIS_NNS", description: "this + plural", issueType: "grammar" },
    message: "The determiner ‘This’ does not agree with the verb ‘are’. Did you mean ‘These’?",
    shortMessage: "Grammatical problem",
    replacements: ["These are"]
  },
  // A sentence start with no space before it.  LanguageTool also reports
  // one after a line break (a quotation on its own line); the extension
  // drops those.
  {
    pattern: /(?<=[.!?…])[А-ЯЁA-Z][а-яёa-z]+/g,
    rule: { id: "SENTENCE_WHITESPACE", description: "Missing space between sentences", issueType: "whitespace" },
    message: "Добавьте пробел между предложениями.",
    shortMessage: "Пробел",
    replacements: []
  },
  // Russian: a spaced hyphen where a dash belongs.
  {
    pattern: / - /g,
    rule: { id: "DASH_RULE", description: "Дефис вместо тире", issueType: "typographical" },
    message: "Используйте тире вместо дефиса.",
    shortMessage: "Тире",
    replacements: [" — "]
  },
  // Russian: a dash without spaces; caught by the message, not the rule id.
  {
    pattern: /[а-яё]—[а-яё]/gi,
    offset: 1,
    length: 1,
    rule: { id: "RU_PUNCT_SPACES", description: "Пробелы вокруг знака", issueType: "typographical" },
    message: "Тире выделяется пробелами с обеих сторон.",
    shortMessage: "Пробелы",
    replacements: [" — "]
  },
  // Three dots: caught by the "..." -> "…" suggestion alone.
  {
    pattern: /\.\.\./g,
    rule: { id: "PUNCTUATION_DOTS", description: "Три точки", issueType: "typographical" },
    message: "Замените три точки одним знаком.",
    shortMessage: "",
    replacements: ["…"]
  }
];

function matchesIn(text) {
  const matches = [];
  for (const item of RULES) {
    for (const found of text.matchAll(item.pattern)) {
      const offset = found.index + (item.offset || 0);
      const length = item.length || found[0].length;
      matches.push({
        message: item.message,
        shortMessage: item.shortMessage,
        offset,
        length,
        replacements: item.replacements.map((value) => ({ value })),
        context: { text, offset, length },
        sentence: text,
        rule: { ...item.rule, category: { id: item.rule.issueType.toUpperCase(), name: item.rule.issueType } }
      });
    }
  }
  return matches.sort((a, b) => a.offset - b.offset);
}

/**
 * Answer LanguageTool requests from the extension's worker.  Returns the
 * posted texts, so a test can check the grammar check really ran.
 */
export async function routeLanguageTool(context) {
  const texts = [];
  await context.route("https://api.languagetool.org/**", (route) => {
    const form = new URLSearchParams(route.request().postData() || "");
    const text = form.get("text") || "";
    texts.push(text);
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        software: { name: "LanguageTool (test stand-in)" },
        language: { code: form.get("language") || "auto" },
        matches: matchesIn(text)
      })
    });
  });
  return texts;
}
