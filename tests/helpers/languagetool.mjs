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
  {
    pattern: /(?<=[.!?…])[А-ЯЁA-Z][а-яёa-z]+/g,
    rule: { id: "SENTENCE_WHITESPACE", description: "Missing space between sentences", issueType: "whitespace" },
    message: "Добавьте пробел между предложениями.",
    shortMessage: "Пробел",
    replacements: []
  },
  {
    pattern: / - /g,
    rule: { id: "DASH_RULE", description: "Дефис вместо тире", issueType: "typographical" },
    message: "Используйте тире вместо дефиса.",
    shortMessage: "Тире",
    replacements: [" — "]
  },
  {
    pattern: /[а-яё]—[а-яё]/gi,
    offset: 1,
    length: 1,
    rule: { id: "RU_PUNCT_SPACES", description: "Пробелы вокруг знака", issueType: "typographical" },
    message: "Тире выделяется пробелами с обеих сторон.",
    shortMessage: "Пробелы",
    replacements: [" — "]
  },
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
