import assert from "node:assert/strict";
import os from "node:os";
import { launchExtension } from "./helpers/extension.mjs";

const englishHtml = `<!doctype html><html lang="en"><head><title>Quotes</title></head>
<body><main class="genshin-entry-page">
  <h1>Quote test</h1>
  <p>It’s a “quoted” sentence with a recieve typo in the middle.</p>
  <p>Another sentence is written correctly and makes the article long enough for language detection.</p>
  <div class="genshin-entry-child-page-module" id="67_customize">
    <div class="entry-common-module-title">Media</div>
    <div class="et-custom-editor"><p>It’s a “quoted” media description.</p></div>
  </div>
</main></body></html>`;

const russianHtml = `<!doctype html><html lang="ru"><head><title>Кавычки</title></head>
<body><main class="genshin-entry-page">
  <h1>Проверка кавычек</h1>
  <p>Это текст с «кавычками», апострофом ’ и ашибкой в середине.</p>
  <p>Ещё одно предложение написано правильно и делает статью достаточно длинной для определения языка.</p>
</main></body></html>`;

const { context, worker } = await launchExtension({
  name: "quotes",
  settings: {
    autoCheck: false,
    grammar: false,
    spelling: true,
    terms: false,
    language: "auto"
  }
});

await context.route("https://wiki.hoyolab.com/pc/genshin/entry/9042**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: englishHtml })
);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/9043**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: russianHtml })
);
// The reward panel reads the article from the API, as published.
const apiPages = {
  9042: {
    id: "9042",
    name: "Quote test",
    menu_name: "Books",
    version: "1",
    desc: "<p>It’s a “quoted” sentence with a recieve typo in the middle.</p>",
    modules: [
      {
        id: "67",
        name: "Media",
        components: [{ component_id: "customize", data: JSON.stringify({ data: "<p>It’s a “quoted” media description.</p>" }) }]
      }
    ]
  },
  9043: {
    id: "9043",
    name: "Проверка кавычек",
    menu_name: "Книги",
    version: "1",
    desc: "<p>Это текст с «кавычками», апострофом ’ и ашибкой в середине.</p>",
    modules: []
  }
};
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const page = url.pathname.endsWith("/entry_page_v2") ? apiPages[url.searchParams.get("entry_page_id")] : null;
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: page ? { page } : {} })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

async function runCheck(url) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='open-floating']")?.click();
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='check']")?.click();
  });
  await page.waitForFunction(
    () =>
      (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-issue").length ||
        0) > 0,
    { timeout: 30000 }
  );
  const result = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const warning = root?.querySelector("[data-role='quote-warning']");
    return {
      hidden: warning ? warning.hidden : true,
      text: warning ? warning.textContent : "",
      background: warning ? getComputedStyle(warning).backgroundColor : ""
    };
  });
  await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    root?.querySelector("[data-action='view-reward']")?.click();
  });
  await page.waitForTimeout(1200);
  const rewardWarnings = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return [...(root ? root.querySelectorAll(".hwgc-rw-warning-danger") : [])].map((node) =>
      node.textContent.trim()
    );
  });
  await page.close();
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  return { ...result, rewardWarnings };
}

const english = await runCheck("https://wiki.hoyolab.com/pc/genshin/entry/9042?lang=en-us");
console.log("EN", JSON.stringify(english));
assert.equal(english.hidden, false, "для английской статьи нет предупреждения о кавычках");
assert.match(english.text, /Typographic quotes|типографск/i, `текст предупреждения: ${english.text}`);
assert.match(english.background, /232,\s*72,\s*72|0\.28/, `фон не красный: ${english.background}`);
assert.ok(
  english.rewardWarnings.some((text) => /Typographic quotes|типографск/i.test(text)),
  `в панели награды нет красного предупреждения: ${JSON.stringify(english.rewardWarnings)}`
);

const russian = await runCheck("https://wiki.hoyolab.com/pc/genshin/entry/9043?lang=ru-ru");
console.log("RU", JSON.stringify(russian));
assert.equal(russian.hidden, true, `русскую статью нельзя предупреждать о кавычках: ${russian.text}`);

await context.close();
console.log("quotes warning OK");
