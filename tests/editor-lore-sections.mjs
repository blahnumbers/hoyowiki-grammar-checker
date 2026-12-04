import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { launchExtension } from "./helpers/extension.mjs";

const entryId = "9096"; // Moon-Prayer Night, lore reward 2100.

const editorHtml = `<!doctype html><html lang="en"><body>
  <div class="et-menu-type-value">Definitions / Moon-Prayer Night</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="95_events">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Events</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn">
            <div level="1" class="et-button">Confirm</div>
          </div>
        </div>
        <div class="ed-module-content">
          <div class="ProseMirror" id="events-text">Old event description.</div>
        </div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = {
  id: entryId,
  name: "Moon-Prayer Night",
  desc: "",
  version: "1",
  menu_name: "Definitions",
  modules: [
    {
      id: "95",
      name: "Events",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Old event description.</p>" })
        }
      ]
    }
  ]
};

const { context, worker } = await launchExtension({
  name: "editor-lore",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([
  { name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }
]);

await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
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

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForFunction(() => Boolean(document.querySelector(".ed-module")), { timeout: 30000 });
await page.waitForTimeout(2600);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='open-floating']")?.click();
});
await page.waitForTimeout(250);
await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root")?.shadowRoot;
  root?.querySelector("[data-action='view-reward']")?.click();
});
await page.waitForTimeout(1400);

await page.evaluate(() => {
  document.querySelector(".ed-module-btn-edit")?.click();
  document.querySelector("#events-text").textContent =
    "New event description with more lore text for the night of the praying moon.";
  document.querySelector(".ed-module-btn .et-button[level='1']")?.click();
});

await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    const total = root?.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min");
    return Number(total) > 0;
  },
  { timeout: 8000 }
);

const result = await page.evaluate(() => {
  const root = document.querySelector("#hwgc-root").shadowRoot;
  return {
    total: root.querySelector(".hwgc-rw-total")?.getAttribute("data-rw-min"),
    rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
      name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
      points: row.getAttribute("data-rw-min")
    }))
  };
});
console.log("RESULT", JSON.stringify(result));
const number = (value) => Number(value) || 0;

assert.equal(number(result.total), 2100, `Events lore reward must be 2100: ${result.total}`);
assert.ok(
  result.rows.some((row) => /Lore \(check list\)/i.test(row.name) && number(row.points) === 2100),
  `no lore check-list row: ${JSON.stringify(result.rows)}`
);

assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
await context.close();
console.log("editor lore sections OK");
