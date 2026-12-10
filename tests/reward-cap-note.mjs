import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launchExtension, openRewardPanel, repoRoot } from "./helpers/extension.mjs";

const fixture = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "tests", "golden", "fixtures", "9355-ru-ru.json"), "utf8")
);

const { context } = await launchExtension({
  name: "reward-cap-note",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/9355**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="ru"><head><title>${fixture.title}</title></head><body>${fixture.html}</body></html>`
  })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2") ? fixture.apis[url.searchParams.get("lang")] : null;
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload || { retcode: -1, message: "no fixture", data: null })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto("https://wiki.hoyolab.com/pc/genshin/entry/9355", { waitUntil: "domcontentloaded" });
await openRewardPanel(page);
await page.waitForFunction(
  () => (document.querySelector("#hwgc-root")?.shadowRoot?.querySelectorAll(".hwgc-rw-mod").length || 0) > 3,
  null,
  { timeout: 20000 }
);
const cards = await page.evaluate(() =>
  [...document.querySelector("#hwgc-root").shadowRoot.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
    title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
    cap: card.querySelector(".hwgc-rw-cap")?.innerText || ""
  }))
);
console.log("CARDS", JSON.stringify(cards));
for (const title of ["Подробности", "Лор"]) {
  const card = cards.find((item) => item.title === title);
  assert.ok(card, `нет карточки «${title}»`);
  assert.equal(card.cap, "", `у свободного раздела «${title}» предупреждение о лимите: ${card.cap}`);
}
assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
await context.close();
console.log("reward cap note OK");
