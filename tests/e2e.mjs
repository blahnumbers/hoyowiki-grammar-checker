import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension } from "./helpers/extension.mjs";
import { routeLanguageTool } from "./helpers/languagetool.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const screenshotPath = path.resolve(__dirname, "e2e-panel.png");

// The grammar check end to end: extraction, LanguageTool and Hunspell
// cards, the dash and ellipsis filters, jumping to an issue, the personal
// dictionary.  Offline: the articles are fixtures below and LanguageTool is
// a stand-in (helpers/languagetool.mjs).

// Entry 7: an article shell; the RU and EN checks add their own text.
const shellPage = (lang, heading) => `<!doctype html><html lang="${lang}"><head><title>Entry 7</title></head>
<body>
  <main class="genshin-entry-page">
    <h1>${lang === "ru" ? "Тестовая статья" : "Test article"}</h1>
    <h2>${heading}</h2>
    <p>${lang === "ru" ? "Короткое описание без ошибок." : "A short description without errors."}</p>
  </main>
</body></html>`;

// Entry 9037 (Царь ибисов): the names from this article that Hunspell once
// took for typos, in sentences, plus one grammar error so the check has a
// card to show.
const ibisPage = `<!doctype html><html lang="ru"><head><title>Царь ибисов</title></head>
<body>
  <main class="genshin-entry-page">
    <h1>Царь ибисов</h1>
    <p>Тот, которого в пустыне звали аль-Ахмар, правил своим народом мудро.</p>
    <p>Его советником был Гударз, а Махайра хранила ворота храма.</p>
    <p>Учёный Зандик собирал записи о Тоту, которые сохранили для сумерцев древние жрецы.</p>
    <p>Говорят, что под песками в течении многих веков спала древняя драконица.</p>
  </main>
</body></html>`;

const pages = {
  "7:ru-ru": shellPage("ru", "Характеристики"),
  "7:en-us": shellPage("en", "Attributes"),
  "9037:ru-ru": ibisPage
};

function fail(message) {
  throw new Error(message);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

async function launch() {
  const { context, worker } = await launchExtension({
    name: "e2e",
    settings: {
      autoCheck: false,
      grammar: true,
      spelling: true,
      terms: true,
      onlyAuthorText: false,
      includeTables: true,
      language: "auto",
      termEnglish: true,
      termCasing: true,
      termSlang: true,
      ignoredWords: ""
    },
    args: ["--disable-features=Translate"]
  });
  return { context, worker };
}

async function runCheck(worker, page) {
  await page.bringToFront();
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) throw new Error("no active tab");
    await chrome.tabs.sendMessage(tab.id, { type: "RUN_CHECK", openPanel: true });
  });
  try {
    await page.waitForFunction(
      () => {
        const host = document.querySelector("#hwgc-root");
        const root = host && host.shadowRoot;
        return Boolean(root && root.querySelectorAll(".hwgc-issue").length);
      },
      { timeout: 45000 }
    );
  } catch (error) {
    const panel = await page.evaluate(() => {
      const root = document.querySelector("#hwgc-root")?.shadowRoot;
      return {
        status: root?.querySelector("[data-role='status']")?.textContent || "",
        banner: root?.querySelector("[data-role='banner']")?.textContent || "",
        issues: root?.querySelectorAll(".hwgc-issue").length || 0
      };
    });
    console.log("PANEL AFTER TIMEOUT", JSON.stringify(panel));
    throw error;
  }
  await page.waitForTimeout(500);
}

async function readCards(page) {
  return page.evaluate(() => {
    const host = document.querySelector("#hwgc-root");
    const root = host && host.shadowRoot;
    if (!root) return [];
    return [...root.querySelectorAll(".hwgc-issue")].map((card) => ({
      rule: card.querySelector(".hwgc-rule")?.textContent || "",
      message: card.querySelector(".hwgc-msg")?.textContent || "",
      context: card.querySelector(".hwgc-ctx")?.textContent || ""
    }));
  });
}

function findCard(cards, rule, text) {
  return cards.find(
    (card) =>
      card.rule === rule &&
      `${card.message} ${card.context}`.toLowerCase().includes(text.toLowerCase())
  );
}

async function loadArticle(page, url, waitText) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(
    (needle) => document.body.innerText.includes(needle),
    waitText,
    { timeout: 45000 }
  );
}

const { context, worker } = await launch();
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/**", (route) => {
  const url = new URL(route.request().url());
  const id = (url.pathname.match(/\/entry\/(\d+)/) || [])[1];
  const body = pages[`${id}:${url.searchParams.get("lang")}`];
  return body
    ? route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body })
    : route.fulfill({ status: 404, body: "" });
});
// The article API: nothing (the reward panel is not part of this test).
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: {} })
  })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);
const languageToolTexts = await routeLanguageTool(context);
const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGE ERROR", error.message));

try {
  // ---------------------------------------------------------------- RU
  await loadArticle(page, "https://wiki.hoyolab.com/pc/genshin/entry/7?lang=ru-ru", "Характеристики");
  await page.evaluate(() => {
    const root = document.querySelector(".genshin-entry-page");
    const block = document.createElement("div");
    block.className = "et-custom";
    block.innerHTML = `
      <div class="ProseMirror">
        <p>Это тестовая ашибка в течении дня.</p>
        <p>Primogem и примогемы, Ранг Приключений, Камни Истока.</p>
        <p>Elemental Burst и original resin.</p>
        <p>Это тест - с дефисом вместо тире.</p>
        <p>Это длинное тире—вот так.</p>
        <p>Это тест... продолжение.</p>
        <h1>Заголовок с ашибкой</h1>
        <p><a href="#">Ссылка с ашибкой</a></p>
        <p><sup>Надстрочный с ашибкой</sup></p>
        <p><ruby>Тот<rt>Аль-Ахмар с ашибкой</rt></ruby></p>
        <p><span class="et-mce"><span class="material-text-name">Академия Сумеру с ашибкой</span></span></p>
        <p>Обычный текст с ашибкой здесь.</p>
      </div>`;
    root.appendChild(block);
  });
  await runCheck(worker, page);
  const ruExtraction = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return chrome.tabs.sendMessage(tab.id, { type: "GET_EXTRACTION" });
  });
  for (const skipped of [
    "Заголовок с ашибкой",
    "Надстрочный с ашибкой"
  ]) {
    assert(!ruExtraction.text.includes(skipped), `Извлечение не пропустило: ${skipped}`);
  }
  assert(
    ruExtraction.text.includes("Тот Аль-Ахмар с ашибкой"),
    "Руби-конструкция должна читаться как «основа + пробел + чтение»"
  );
  for (const kept of [
    "Ссылка с ашибкой",
    "Академия Сумеру с ашибкой"
  ]) {
    assert(ruExtraction.text.includes(kept), `Извлечение потеряло текст ссылки: ${kept}`);
  }
  assert(
    ruExtraction.text.includes("Обычный текст с ашибкой здесь"),
    "Извлечение потеряло обычный текст"
  );
  const ruCards = await readCards(page);
  const typoCards = ruCards.filter(
    (card) => card.rule === "HUNSPELL" && card.message.includes("ашибкой")
  );
  assert(
    typoCards.length === 1,
    `Повторные «ашибкой» должны схлопываться в одну карточку: ${JSON.stringify(typoCards)}`
  );
  assert(
    /[×x]3/.test(typoCards[0].message),
    `Карточка должна показывать три вхождения (руби, et-mce и обычный текст): ${typoCards[0].message}`
  );
  assert(
    typoCards[0].context.includes("Аль-Ахмар"),
    `Проверка руби должна сохранить чтение: ${typoCards[0].context}`
  );
  fs.writeFileSync(
    path.resolve(__dirname, "e2e-ru.json"),
    JSON.stringify(ruCards, null, 2),
    "utf8"
  );

  assert(findCard(ruCards, "HUNSPELL", "ашибка"), "RU: не найдена опечатка «ашибка»");
  assert(
    ruCards.some((c) => c.message.includes("в течение") || c.context.includes("в течении")),
    "RU: не найдена ошибка «в течении»"
  );
  assert(
    findCard(ruCards, "TERM_UNTRANSLATED", "Elemental Burst"),
    "RU: не найден непереведённый термин Elemental Burst"
  );
  assert(
    findCard(ruCards, "TERM_UNTRANSLATED", "original resin"),
    "RU: не найден непереведённый термин original resin"
  );
  assert(
    findCard(ruCards, "TERM_CASING", "Ранг Приключений"),
    "RU: не найдено оформление «Ранг Приключений»"
  );
  assert(
    findCard(ruCards, "TERM_SLANG", "примогемы"),
    "RU: не найдено разговорное «примогемы»"
  );
  assert(
    !ruCards.some(
      (c) =>
        ["TERM_CASING", "TERM_UNTRANSLATED", "HUNSPELL"].includes(c.rule) &&
        c.message.includes("Камни Истока")
    ),
    "RU: корректный термин «Камни Истока» ошибочно помечен"
  );
  assert(
    !ruCards.some((c) =>
      /(tire|dash|hyphen|тире|дефис)/i.test(`${c.rule} ${c.message}`)
    ),
    "RU: ошибка, связанная с тире/дефисом, не отфильтрована"
  );
  assert(
    !ruCards.some((c) =>
      /(ellipsis|многоточ|троеточи)/i.test(`${c.rule} ${c.message}`)
    ),
    "RU: ошибка «... вместо …» не отфильтрована"
  );
  console.log("RU checks passed:", ruCards.length, "issues");
  await page.screenshot({ path: screenshotPath });

  await page.locator("#hwgc-root .hwgc-issue").first().click();
  await page.waitForTimeout(900);
  const activeHighlight = await page.evaluate(
    () => "highlights" in CSS && CSS.highlights.has("hwgc-active")
  );
  assert(activeHighlight, "RU: переход к фрагменту не создал активную подсветку");
  const activeRect = await page.evaluate(() => {
    if (!("highlights" in CSS)) return null;
    const highlight = CSS.highlights.get("hwgc-active");
    if (!highlight) return null;
    const range = highlight.values().next().value;
    if (!range) return null;
    const rect = range.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, height: rect.height, viewport: window.innerHeight };
  });
  assert(activeRect && activeRect.height > 0, "RU: диапазон ошибки имеет нулевой размер");
  assert(
    activeRect.top >= -5 && activeRect.bottom <= activeRect.viewport + 5,
    `RU: ошибка не попала в видимую область (${activeRect.top}..${activeRect.bottom})`
  );
  const activeCard = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return Boolean(root && root.querySelector(".hwgc-issue.active"));
  });
  assert(activeCard, "RU: карточка ошибки не отмечена как активная");
  const selectionText = await page.evaluate(() => window.getSelection().toString());
  console.log("RU focus/highlight passed:", selectionText.trim().slice(0, 80) || "CSS highlight");
  await page.screenshot({ path: path.resolve(__dirname, "e2e-focus.png") });

  const spellingCard = page
    .locator("#hwgc-root .hwgc-issue")
    .filter({ hasText: "Возможно, опечатка: «ашибка»" })
    .first();
  await spellingCard.locator(".hwgc-add[data-action='add-word']").click();
  await page.waitForFunction(
    () => {
      const root = document.querySelector("#hwgc-root")?.shadowRoot;
      if (!root) return false;
      return ![...root.querySelectorAll(".hwgc-issue")].some((card) => {
        const rule = card.querySelector(".hwgc-rule")?.textContent || "";
        const message = card.querySelector(".hwgc-msg")?.textContent || "";
        return rule === "HUNSPELL" && message.includes("ашибка");
      });
    },
    { timeout: 45000 }
  );
  const dictionary = await worker.evaluate(() =>
    chrome.storage.local.get({ userDictionary: [] })
  );
  assert(
    dictionary.userDictionary.some((entry) => entry.text === "ашибка"),
    "Личный словарь: слово «ашибка» не сохранилось"
  );
  console.log("Personal dictionary passed");

  // ---------------------------------------------------------------- EN
  const page2 = await context.newPage();
  await loadArticle(page2, "https://wiki.hoyolab.com/pc/genshin/entry/7?lang=en-us", "Attributes");
  await page2.evaluate(() => {
    const root = document.querySelector(".genshin-entry-page");
    const block = document.createElement("div");
    block.className = "et-custom";
    block.innerHTML = `
      <div class="ProseMirror">
        <p>This are a error in the sentence.</p>
        <p>Use primogem and elemental burst, then spend Original Resin.</p>
        <p>This is... a test sentence.</p>
      </div>`;
    root.appendChild(block);
  });
  await runCheck(worker, page2);
  const enCards = await readCards(page2);
  fs.writeFileSync(
    path.resolve(__dirname, "e2e-en.json"),
    JSON.stringify(enCards, null, 2),
    "utf8"
  );
  assert(
    enCards.some(
      (c) =>
        c.rule === "THIS_NNS" ||
        c.message.toLowerCase().includes("these") ||
        c.message.toLowerCase().includes("plural")
    ),
    "EN: не найдена грамматическая ошибка «This are»"
  );
  assert(
    findCard(enCards, "TERM_CASING_EN", "primogem"),
    "EN: не найдено написание «primogem»"
  );
  assert(
    findCard(enCards, "TERM_CASING_EN", "elemental burst"),
    "EN: не найдено написание «elemental burst»"
  );
  assert(
    !enCards.some((c) =>
      /(ellipsis|многоточ|троеточи)/i.test(`${c.rule} ${c.message}`)
    ),
    "EN: ошибка «... вместо …» не отфильтрована"
  );
  assert(
    !enCards.some((c) => c.message.includes("Original Resin")),
    "EN: корректный термин Original Resin ошибочно помечен"
  );
  console.log("EN checks passed:", enCards.length, "issues");

  // ---------------------------------------------------------------- 9037
  const page3 = await context.newPage();
  await loadArticle(
    page3,
    "https://wiki.hoyolab.com/pc/genshin/entry/9037?lang=ru-ru",
    "Царь ибисов"
  );
  await runCheck(worker, page3);
  const cards9037 = await readCards(page3);
  const falseNames = ["аль-Ахмар", "Гударз", "Махайра", "Зандик", "Тоту", "сумерцев", "драконица"];
  for (const name of falseNames) {
    assert(
      !cards9037.some(
        (card) => card.rule === "HUNSPELL" && card.message.toLowerCase().includes(name.toLowerCase())
      ),
      `9037: имя «${name}» ошибочно считается опечаткой`
    );
  }
  console.log("Article 9037 checks passed:", cards9037.length, "issues");

  assert(languageToolTexts.length > 0, "LanguageTool не вызывался");
  console.log("E2E OK");
} finally {
  await context.close();
}
