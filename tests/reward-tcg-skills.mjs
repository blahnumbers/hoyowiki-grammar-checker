import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "901101";

const skills = Array.from({ length: 7 }, (_, index) => ({
  key: `skill-${index + 1}`,
  title: `Skill ${index + 1}`,
  points: [],
  desc: `Skill description ${index + 1}.`
}));

const pageHtml = `<!doctype html><html lang="en"><head><title>TCG skills</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Character Cards / Varka</div>
  <div class="genshin-entry-child-page-module" id="48_talent">
    <div class="entry-common-module-title">Skills</div>
    <div class="et-custom-editor"><table><tbody><tr><td>Skills</td></tr></tbody></table></div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Varka",
  menu_name: "Character Cards",
  desc: "",
  version: "1",
  filter_values: {},
  modules: [
    {
      id: "48",
      name: "Skills",
      components: [
        {
          component_id: "talent",
          data: JSON.stringify({ list: skills })
        }
      ]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "tcg-skills",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }
]);
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(payload)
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
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=en-us`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(2500);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  const number = (value) => Number(value) || 0;
  const card = [...(root ? root.querySelectorAll(".hwgc-rw-mod") : [])].find(
    (module) => (module.querySelector(".hwgc-rw-mod-title")?.innerText || "").trim() === "Skills"
  );
  const row = card?.querySelector(".hwgc-rw-rule");
  return {
    points: number(card?.querySelector(".hwgc-rw-rule")?.getAttribute("data-rw-min")),
    loc: number(card?.querySelector(".hwgc-rw-rule")?.getAttribute("data-rw-loc-min")),
    qty: row?.getAttribute("data-rw-qty")
  };
});

console.log("TCG SKILLS", JSON.stringify(result));
assert.equal(result.qty, "7", `7 skills expected, got ${result.qty}`);
assert.equal(result.points, 110, `7 × 15 must round up to 110: ${result.points}`);
assert.equal(result.loc, 110, `localization must mirror rounded 110: ${result.loc}`);
assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);

await context.close();
console.log("tcg skills rounding OK");
