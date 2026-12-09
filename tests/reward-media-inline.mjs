import assert from "node:assert/strict";
import os from "node:os";
import { asAttributes, nodeRoutes, panelRows } from "./helpers/node-article.mjs";

const entryId = "900901";

const entry = (index, image) => `
<table><tbody><tr>
  <td>${image ? `<img src="https://example.com/${image}.png">` : ""}</td>
  <td>
    <h3>Announcement ${index}</h3>
    <p>4 августа 2022. Short description of the media entry number ${index}.</p>
    <a href="https://www.hoyolab.com/article/${index}">HoYoLab</a>
  </td>
</tr></tbody></table>`;

const propertiesContent = `
<h3>Media</h3>
${entry(1, "a")}
${entry(2, "b")}
<table><tbody><tr><td><h3>Link only</h3><p>hoyolab.com/article/3</p></td></tr></tbody></table>
`;

const pageHtml = `<!doctype html><html><head><title>Test - Genshin Impact - HoYoWiki</title></head>
<body>
<div class="breadcrumb">Home / Definitions / Test article</div>
<main>
  <div class="detail-header-common-describe">Short description of the article.</div>
  <div class="genshin-entry-child-page-module" id="72_properties">
    <div class="entry-common-module-title">Properties</div>
    <div class="et-custom-editor">${propertiesContent}</div>
  </div>
</main>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Test article",
  menu_name: "Definitions",
  desc: "<p>Short description of the article.</p>",
  version: "1",
  modules: [
    {
      id: "72",
      name: "Properties",
      components: [
        { component_id: "customize", data: JSON.stringify({ data: propertiesContent }) }
      ]
    }
  ]
};

const context = nodeRoutes();

await context.route(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}**`, (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: pageHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**/entry_page_v2**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { page: apiPage } })
  })
);
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

const read = await context.read(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}`);
const result = asAttributes(read);
console.log("RESULT", JSON.stringify(result));
const number = (value) => Number(value) || 0;

const properties = result.modules.find((module) => /Properties/i.test(module.title));
assert.ok(properties, "Properties module is missing");
const media = properties.rows.find((row) => /^Media$/i.test(row.name));
assert.ok(media, `Media row is missing: ${JSON.stringify(properties.rows)}`);
assert.equal(
  number(media.points),
  120,
  `2 image media entries (50) + 1 link-only (20) = 120: ${media.points}`
);
assert.equal(number(media.loc), 90, `localization 2×40 + 10 = 90: ${media.loc}`);

console.log("inline media OK");
