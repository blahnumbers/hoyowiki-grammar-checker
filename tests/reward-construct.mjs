import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { nodeRoutes, panelRows } from "./helpers/node-article.mjs";

const entryId = "902901";

const detailsHtml = `
  <table><tbody>
    <tr><td>Level</td><td>Reward</td></tr>
    <tr><td>5</td><td>50 Primogems and the appearance</td></tr>
  </tbody></table>
  <table><tbody>
    <tr><td>Level</td><td>Reward</td></tr>
    <tr><td>6</td><td>Decoration</td></tr>
  </tbody></table>`;

const pageHtml = `<!doctype html><html lang="en"><head><title>Construct Appearance: The Tides</title></head>
<body><main class="genshin-entry-page">
  <div class="breadcrumb">Home / Prime Ice Construct Appearance / Construct Appearance: The Tides</div>
  <div class="detail-header-common-describe">A construct appearance.</div>
  <div class="genshin-entry-child-page-module" id="10166_baseInfo">
    <div class="entry-common-module-title">Attributes</div>
    <div class="et-custom-editor">Appearance.</div>
  </div>
  <div class="genshin-entry-child-page-module" id="10167_gallery_character">
    <div class="entry-common-module-title">Gallery</div>
    <div class="et-custom-editor"><img src="https://example.com/construct.png"></div>
  </div>
  <div class="genshin-entry-child-page-module" id="10168_customize">
    <div class="entry-common-module-title">Details</div>
    <div class="et-custom-editor">${detailsHtml}</div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Construct Appearance: The Tides",
  menu_name: "Prime Ice Construct Appearance",
  desc: "<p>A construct appearance.</p>",
  version: "1",
  modules: [
    {
      id: "10166",
      name: "Attributes",
      components: [{ component_id: "baseInfo", data: JSON.stringify({ list: [] }) }]
    },
    {
      id: "10167",
      name: "Gallery",
      components: [
        {
          component_id: "gallery_character",
          data: JSON.stringify({
            list: [{ key: "A", img: "https://example.com/construct.png", imgDesc: "" }]
          })
        }
      ]
    },
    {
      id: "10168",
      name: "Details",
      components: [{ component_id: "customize", data: JSON.stringify({ data: detailsHtml }) }]
    }
  ]
};

const context = nodeRoutes();
await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);
await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const payload = url.pathname.endsWith("/entry_page_v2")
    ? { retcode: 0, message: "OK", data: { page: apiPage } }
    : { retcode: 0, message: "OK", data: {} };
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const result = panelRows(await context.read(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=en-us`));

console.log("CONSTRUCT", JSON.stringify(result));
const shop = result.rows.find((row) => row.name === "Shop");
assert.ok(shop, `Shop row is missing: ${JSON.stringify(result.rows)}`);
assert.equal(shop.qty, "1", `Details is one block, not per table: ${JSON.stringify(shop)}`);
assert.equal(shop.points, 20, `Details costs 20: ${JSON.stringify(shop)}`);
assert.equal(shop.loc, 10, `Details localization is 10: ${JSON.stringify(shop)}`);

console.log("construct appearance rewards OK");
