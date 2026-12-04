// Character Archive recommendations in the editor: only recommendations
// added since the baseline are paid, at the sheet rates (the same code as the
// article view and the audit).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const entry = (name) => `<custom-entry name="${name}" epid="" amount="0"></custom-entry>`;
const head = (...names) => `<tr><td>${names.map(entry).join("")} ${names.join(" + ")}</td></tr>`;
const note = (text, ...names) => `<tr><td>${text} ${names.map(entry).join("")}</td></tr>`;

const recommendations = `
  <h1>Weapon Recommendations</h1>
  <h3>Support</h3>
  <table><tbody>${head("Sword A")}${note("Notes: good.")}${head("Sword B")}</tbody></table>
  <h3>Main DPS</h3>
  <table><tbody>${head("Sword A")}${note("Notes: also good.")}</tbody></table>
  <h1>Artifact Recommendations</h1>
  <h3>4-Piece Set(s)</h3>
  <table><tbody>${head("Set A")}${note("Set Bonus: 2-Piece...", "Set A")}</tbody></table>
  <h3>2-Piece / 2-Piece Set(s)</h3>
  <table><tbody>${head("Set A", "Set B")}${note("Set Bonus:", "Set A", "Set B")}</tbody></table>
  <table><tbody>${head("Set A", "Set C")}</tbody></table>`;

const editorHtml = `<!doctype html><html lang="en"><body>
  <div class="et-menu-type-value">Character Archive / Test Character</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="34_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Weapon and Artifact Recommendations</div>
          <div class="ed-module-btn-edit">✎</div>
          <div class="ed-module-btn"><div level="1" class="et-button">Confirm</div></div>
        </div>
        <div class="ed-module-content"><div class="ProseMirror" id="recommendations">${recommendations}</div></div>
      </div>
    </div>
  </div></div>
</body></html>`;

const apiPage = (entryId) => ({
  id: entryId,
  name: "Test Character",
  desc: "",
  version: "1",
  menu_name: "Character Archive",
  modules: [
    {
      id: "34",
      name: "Weapon and Artifact Recommendations",
      components: [{ component_id: "customize", data: JSON.stringify({ data: recommendations }) }]
    }
  ]
});

const { context } = await launchExtension({
  name: "editor-recommendations",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "en-us", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  const data = url.pathname.endsWith("/entry_page_v2")
    ? { page: apiPage(url.searchParams.get("entry_page_id") || "900950") }
    : {};
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data })
  });
});
await context.route("https://bbs-api-os.hoyolab.com/**", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ retcode: 0, message: "OK", data: { user_info: { uid: "" } } })
  })
);

async function edit(entryId, change) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });
  await page.waitForTimeout(2600);
  for (const action of ["open-floating", "view-reward"]) {
    await page.evaluate((name) => {
      document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(`[data-action='${name}']`)?.click();
    }, action);
    await page.waitForTimeout(action === "open-floating" ? 400 : 1800);
  }
  await page.evaluate(() => document.querySelector("[id='34_customize'] .ed-module-btn-edit")?.click());
  await page.waitForTimeout(400);
  await page.evaluate(change);
  await page.evaluate(() => document.querySelector("[id='34_customize'] .et-button[level='1']")?.click());
  await page.waitForTimeout(2400);
  const result = await page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const number = (value) => Number(value) || 0;
    const total = (selector) => number(root.querySelector(selector)?.getAttribute("data-rw-min"));
    return {
      original: total(".hwgc-rw-total:not(.loc)"),
      localization: total(".hwgc-rw-total.loc"),
      rows: [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => ({
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText || "",
        qty: row.getAttribute("data-rw-qty"),
        points: number(row.getAttribute("data-rw-min")),
        loc: number(row.getAttribute("data-rw-loc-min"))
      }))
    };
  });
  await page.close();
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  return result;
}

// A new weapon in the Support list: 50 / 40.  "Sword A" again in another
// list would not be new (weapons are paid once).
{
  const result = await edit("900950", () => {
    const body = document.querySelector("#recommendations table tbody");
    body.insertAdjacentHTML(
      "beforeend",
      '<tr><td><custom-entry name="Sword C" epid="" amount="0"></custom-entry> Sword C</td></tr>' +
        '<tr><td><custom-entry name="Sword B" epid="" amount="0"></custom-entry> Sword B</td></tr>'
    );
  });
  console.log("NEW WEAPON", JSON.stringify(result));
  assert.equal(result.original, 50, `one new weapon: ${JSON.stringify(result)}`);
  assert.equal(result.localization, 40, `one new weapon localization: ${JSON.stringify(result)}`);
}

// A third 2+2 suggestion: the tier goes from 1-2 (50 / 30) to 3-4 (100 / 70),
// so the edit pays the step, 50 / 40.
{
  const result = await edit("900951", () => {
    const tables = document.querySelectorAll("#recommendations table");
    tables[tables.length - 1].insertAdjacentHTML(
      "afterend",
      '<table><tbody><tr><td><custom-entry name="Set B" epid="" amount="0"></custom-entry>' +
        '<custom-entry name="Set C" epid="" amount="0"></custom-entry> Set B + Set C</td></tr></tbody></table>'
    );
  });
  console.log("NEW 2+2", JSON.stringify(result));
  assert.equal(result.original, 50, `third 2+2 suggestion: ${JSON.stringify(result)}`);
  assert.equal(result.localization, 40, `third 2+2 suggestion localization: ${JSON.stringify(result)}`);
}

// Only a note changes: a content edit (10), no recommendation is paid.
{
  const result = await edit("900952", () => {
    const cell = [...document.querySelectorAll("#recommendations td")].find((td) =>
      td.textContent.includes("Notes: good.")
    );
    cell.textContent = "Notes: good, especially at refinement 5 with a longer explanation.";
  });
  console.log("NOTE EDIT", JSON.stringify(result));
  assert.equal(result.original, 10, `note edit: ${JSON.stringify(result)}`);
  assert.ok(
    !result.rows.some((row) => /Recommendations|2\+2/.test(row.name) && row.points > 0),
    `no recommendation row for a note edit: ${JSON.stringify(result)}`
  );
}

await context.close();
console.log("editor recommendations OK");
