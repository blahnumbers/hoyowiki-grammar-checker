// Character Archive recommendations in the editor: only recommendations
// added since the baseline are paid, at the sheet rates (the same code as the
// article view and the audit).
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";

const entry = (name) => `<custom-entry name="${name}" epid="" amount="0"></custom-entry>`;
const head = (...names) => `<tr><td>${names.map(entry).join("")} ${names.join(" + ")}</td></tr>`;
const note = (text, ...names) => `<tr><td>${text} ${names.map(entry).join("")}</td></tr>`;

// Like the real module (11163, Russian), the content starts with "Обзор
// талантов": a known section title that, taken as the module title, makes
// the module look like a Talent Overview module.
const recommendations = `
  <h1>Обзор талантов</h1>
  <table><tbody><tr><td>Talent priority: burst, skill, normal attack.</td></tr></tbody></table>
  <h1>Рекомендации по оружию</h1>
  <h3>Поддержка</h3>
  <table><tbody>${head("Sword A")}${note("Notes: good.")}${head("Sword B")}</tbody></table>
  <h3>Основной урон</h3>
  <table><tbody>${head("Sword A")}${note("Notes: also good.")}</tbody></table>
  <h1>Рекомендации по артефактам</h1>
  <h3>Полные комплекты</h3>
  <table><tbody>${head("Set A")}${note("Set Bonus: 2-Piece...", "Set A")}</tbody></table>
  <h3>Комбинация 2/2</h3>
  <table><tbody>${head("Set A", "Set B")}${note("Set Bonus:", "Set A", "Set B")}</tbody></table>
  <table><tbody>${head("Set A", "Set C")}</tbody></table>`;

const editorHtml = `<!doctype html><html lang="ru"><body>
  <div class="et-menu-type-value">Character Archive / Test Character</div>
  <div class="genshin-editor-child-page"><div class="genshin-editor-child-page-content">
    <div class="ed-module" id="34_customize">
      <div class="ed-module-wrapper">
        <div class="ed-module-top">
          <div class="ed-module-title">Рекомендации по оружию, артефактам и отрядам</div>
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
      name: "Рекомендации по оружию, артефактам и отрядам",
      components: [{ component_id: "customize", data: JSON.stringify({ data: recommendations }) }]
    }
  ]
});

const { context } = await launchExtension({
  name: "editor-recommendations",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await context.route("https://wiki.hoyolab.com/pc/genshin/editor/**", (route) =>
  route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: editorHtml })
);
await context.route("https://sg-act-public-api.hoyolab.com/**", (route) => {
  const url = new URL(route.request().url());
  let data = {};
  if (url.pathname.endsWith("/entry_page_v2")) {
    const page = apiPage(url.searchParams.get("entry_page_id") || "900950");
    // As on 11163, the English page has another module under id 34.
    if (url.searchParams.get("lang") === "en-us") page.modules[0].name = "Media";
    data = { page };
  }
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
    const body = document.querySelectorAll("#recommendations table tbody")[1]; // Support weapons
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
  // Only the base edit reward (named after the module), no recommendation.
  assert.ok(
    result.rows.length === 1 && result.rows[0].points === 10,
    `no recommendation row for a note edit: ${JSON.stringify(result)}`
  );
}

// Reopening a confirmed module (the writer's flow on 11163).  While the module
// is open the editor renders entries as .custom-entry-wrapper (name in
// .common-game-icon-bottom, no name attribute) and the title bar can be
// empty.  The panel must keep paying what was added, not a row per heading.
{
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("https://wiki.hoyolab.com/pc/genshin/editor/900953", {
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
  const read = () =>
    page.evaluate(() => {
      const root = document.querySelector("#hwgc-root").shadowRoot;
      return {
        original: Number(root.querySelector(".hwgc-rw-total:not(.loc)")?.getAttribute("data-rw-min")) || 0,
        modules: [...root.querySelectorAll(".hwgc-rw-mod")].map((card) => ({
          title: card.querySelector(".hwgc-rw-mod-title")?.innerText || "",
          rows: [...card.querySelectorAll(".hwgc-rw-rule")].map(
            (row) => `${row.querySelector(".hwgc-rw-rule-name")?.innerText} x${row.getAttribute("data-rw-qty")}`
          )
        }))
      };
    });
  // Published-style entry -> editor node view.
  const toEditMode = () =>
    page.evaluate(() => {
      const module = document.querySelector("[id='34_customize']");
      // The real editor (11163) turns the title into a textarea.
      const title = module.querySelector(".ed-module-title");
      if (!title.querySelector("textarea")) {
        title.className = "ed-title-input-wrapper ed-module-title";
        title.innerHTML =
          '<textarea placeholder="Введите содержание" class="ed-title-input"></textarea> <textarea class="ed-title-input hidden"></textarea>';
        title.querySelector("textarea").value = window.__titleValue ?? "Рекомендации по оружию, артефактам и отрядам";
      }
      const content = module.querySelector("#recommendations");
      content.setAttribute("contenteditable", "true");
      for (const node of [...content.querySelectorAll("custom-entry")]) {
        const wrapper = document.createElement("div");
        wrapper.className = "custom-entry-wrapper";
        wrapper.setAttribute("contenteditable", "false");
        wrapper.innerHTML =
          '<div class="et-mce" editing="true"><article class="common-game-icon"><div class="common-game-icon-top"><img src="x.png"></div>' +
          `<div class="common-game-icon-bottom">  ${node.getAttribute("name")}  </div></article>` +
          '<div class="ed-number-input"><input value="0"></div></div>';
        node.replaceWith(wrapper);
      }
    });
  const pencil = () => page.evaluate(() => document.querySelector("[id='34_customize'] .ed-module-btn-edit")?.click());
  const confirm = () =>
    page.evaluate(() => {
      const module = document.querySelector("[id='34_customize']");
      const title = module.querySelector(".ed-module-title");
      title.className = "ed-module-title";
      title.textContent = "Рекомендации по оружию, артефактам и отрядам";
      module.querySelector("#recommendations").removeAttribute("contenteditable");
      for (const wrapper of [...module.querySelectorAll(".custom-entry-wrapper")]) {
        const node = document.createElement("custom-entry");
        node.setAttribute("name", wrapper.querySelector(".common-game-icon-bottom").textContent.trim());
        wrapper.replaceWith(node);
      }
      module.querySelector(".et-button[level='1']")?.click();
    });
  const addWeapon = (name) =>
    page.evaluate((weapon) => {
      document
        .querySelectorAll("#recommendations table tbody")[1]
        .insertAdjacentHTML("beforeend", `<tr><td><custom-entry name="${weapon}"></custom-entry> ${weapon}</td></tr>`);
    }, name);

  await pencil();
  await page.waitForTimeout(400);
  await toEditMode();
  await addWeapon("Sword C");
  await toEditMode();
  await page.waitForTimeout(2400);
  const firstOpen = await read();
  console.log("FIRST OPEN", JSON.stringify(firstOpen));
  assert.equal(firstOpen.original, 0, `nothing is paid before the first confirmation: ${JSON.stringify(firstOpen)}`);
  await confirm();
  await page.waitForTimeout(2400);
  const first = await read();
  console.log("CONFIRMED", JSON.stringify(first));
  assert.equal(first.original, 50, `one new weapon: ${JSON.stringify(first)}`);

  await pencil();
  await page.waitForTimeout(400);
  await toEditMode();
  await page.waitForTimeout(2400);
  const reopened = await read();
  console.log("REOPENED", JSON.stringify(reopened));
  assert.equal(reopened.original, 50, `reopening must not add rows: ${JSON.stringify(reopened)}`);
  assert.deepEqual(
    reopened.modules.map((module) => module.title),
    ["Рекомендации по оружию, артефактам и отрядам"],
    `module keeps its title while open: ${JSON.stringify(reopened)}`
  );

  // A title box that is still empty falls back to the published module name.
  await page.evaluate(() => {
    document.querySelector("[id='34_customize'] .ed-module-title textarea").value = "";
  });
  await addWeapon("Sword D");
  await toEditMode();
  await page.waitForTimeout(2400);
  const editing = await read();
  console.log("EDITING", JSON.stringify(editing));
  // While the module is open its score stays at the last confirmation
  // (owner: writers paste and edit in place; a live score misleads).
  assert.equal(editing.original, 50, `score is frozen while the module is open: ${JSON.stringify(editing)}`);

  await confirm();
  await page.waitForTimeout(2400);
  const second = await read();
  console.log("CONFIRMED AGAIN", JSON.stringify(second));
  assert.equal(second.original, 100, `two new weapons: ${JSON.stringify(second)}`);
  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  await page.close();
}

await context.close();
console.log("editor recommendations OK");
