import { launchExtension } from "./helpers/extension.mjs";
import { routeLanguageTool } from "./helpers/languagetool.mjs";

const { context, worker } = await launchExtension({
  name: "ui",
  settings: null,
  viewport: { width: 1200, height: 900 }
});
// LanguageTool: the offline stand-in (the options page's connection test).
await routeLanguageTool(context);
const extensionId = new URL(worker.url()).host;
console.log("extension id:", extensionId);

const errors = [];
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

await page.goto(`chrome-extension://${extensionId}/options/options.html`, {
  waitUntil: "domcontentloaded"
});
await page.waitForTimeout(1200);
const options = await page.evaluate(() => ({
  title: document.title,
  h1: document.querySelector("h1")?.textContent,
  save: document.getElementById("saveBtn")?.textContent
}));
console.log("options:", options);
if (!options.h1?.includes("HoYoWiki")) throw new Error("options header missing");

await page.fill("#dictInput", "ТестТермин");
await page.click("#dictAddBtn");
await page.waitForTimeout(500);
const dictState = await page.evaluate(() => ({
  count: document.getElementById("dictCount")?.textContent,
  entries: [...document.querySelectorAll(".dict-entry .dict-text")].map((el) => el.textContent)
}));
console.log("dictionary:", dictState);
if (!dictState.entries.includes("ТестТермин")) {
  throw new Error("options: слово не добавилось в личный словарь");
}

page.on("dialog", (dialog) => dialog.accept());
await page.click("#dictClear");
await page.waitForTimeout(300);

await page.click("#testBtn");
await page.waitForFunction(
  () => {
    const text = document.getElementById("testResult")?.textContent || "";
    return text && !text.includes("Проверяю");
  },
  { timeout: 45000 }
);
const testResult = await page.evaluate(() => document.getElementById("testResult")?.textContent || "");
console.log("LT test:", testResult);
if (!testResult.includes("Соединение работает")) {
  throw new Error(`LanguageTool test failed: ${testResult}`);
}

const popup = await context.newPage();
popup.on("pageerror", (error) => errors.push(error.message));
await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`, {
  waitUntil: "domcontentloaded"
});
await popup.waitForTimeout(800);
const popupInfo = await popup.evaluate(() => ({
  title: document.title,
  heading: document.querySelector("h1")?.textContent,
  status: document.getElementById("statusTitle")?.textContent,
  button: document.getElementById("checkBtn")?.textContent
}));
console.log("popup:", popupInfo);
if (!popupInfo.heading?.includes("HoYoWiki")) throw new Error("popup header missing");

if (errors.length) {
  console.log("UI errors:", errors);
  throw new Error(`UI errors: ${errors.join(" | ")}`);
}
await context.close();

// In a browser that is not Russian, the popup and the settings are English.
const english = await launchExtension({ name: "ui-en", settings: null, locale: "en-US" });
const englishId = new URL(english.worker.url()).host;
for (const path of ["popup/popup.html", "options/options.html"]) {
  const view = await english.context.newPage();
  await view.goto(`chrome-extension://${englishId}/${path}`, { waitUntil: "domcontentloaded" });
  await view.waitForTimeout(600);
  const text = await view.evaluate(() => {
    const parts = [document.body.innerText];
    for (const element of document.querySelectorAll("[title], [placeholder]")) {
      parts.push(element.title || "", element.placeholder || "");
    }
    return parts.join(" ");
  });
  // The term examples show Russian text on purpose.
  const cyrillic = text.replace(/«[^»]*»/g, "").match(/[А-Яа-яЁё]+/g) || [];
  if (cyrillic.length) throw new Error(`${path} is not English: ${[...new Set(cyrillic)].join(", ")}`);
}
await english.context.close();
console.log("UI OK");
