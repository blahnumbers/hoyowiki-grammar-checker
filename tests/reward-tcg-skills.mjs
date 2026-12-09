import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { asAttributes, nodeRoutes, panelRows } from "./helpers/node-article.mjs";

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

const context = nodeRoutes();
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

const read = await context.read(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=en-us`);
const result = (() => {
  const row = (read.modules.find((module) => module.title === "Skills") || { rows: [] }).rows[0];
  return { points: row ? row.points : 0, loc: row ? row.loc : 0, qty: row ? String(row.qty) : undefined };
})();

console.log("TCG SKILLS", JSON.stringify(result));
assert.equal(result.qty, "7", `7 skills expected, got ${result.qty}`);
assert.equal(result.points, 110, `7 × 15 must round up to 110: ${result.points}`);
assert.equal(result.loc, 110, `localization must mirror rounded 110: ${result.loc}`);

console.log("tcg skills rounding OK");
