import assert from "node:assert/strict";
import { launchExtension, parseRangeText, openRewardPanel } from "./helpers/extension.mjs";
import { routeEditor } from "./helpers/editor-page.mjs";

const entryId = "900705";


const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  desc: "<p>Короткое описание статьи.</p>",
  version: "1",
  menu_name: "Книги",
  modules: [
    {
      id: "18",
      name: "Текст",
      components: [
        {
          component_id: "customize",
          data: JSON.stringify({ data: "<p>Небольшой текст статьи для проверки.</p>" })
        }
      ]
    }
  ]
};

// The site's self-assessment dialog is created only after "Подать на проверку".
const dialogHtml = (total) => `
  <div class="self-assessment-dialog" id="self-dialog">
    <h3>Самооценка редактора</h3>
    <div>Мой результат</div>
    <div><span>Итоговый результат</span><span id="self-total">${total}</span></div>
  </div>`;

const { context, worker } = await launchExtension({
  name: "over-warning",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`https://wiki.hoyolab.com/pc/genshin/editor/${entryId}`, {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await openRewardPanel(page);

const bannerState = () =>
  page.evaluate(() => {
    const root = document.querySelector("#hwgc-root").shadowRoot;
    const node = root.querySelector("[data-rw='banner']");
    return { hidden: node?.hidden, text: node?.innerText || "" };
  });

const initial = await bannerState();
console.log("NO DIALOG", JSON.stringify(initial));
assert.ok(
  !/выше ожидаемой/i.test(initial.text),
  `предупреждение не должно появляться без диалога: ${initial.text}`
);

// Open the dialog with an inflated reward: the warning must appear by itself.
await page.evaluate((html) => {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  document.body.appendChild(holder.firstElementChild);
}, dialogHtml(999999));
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return /выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);
const over = await bannerState();
console.log("OVER", JSON.stringify(over));
assert.equal(over.hidden, false, "предупреждение о завышенной награде не показано");
assert.equal(
  parseRangeText(over.text.match(/\d[\d\s\u00a0\u202f]*\d|\d/)?.[0]).min,
  999999,
  `в предупреждении нет выбранной суммы: ${over.text}`
);

// Moving the slider to zero (nothing expected) must remove it immediately.
await page.evaluate(() => {
  document.querySelector("#self-total").textContent = "0";
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return !/выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);

// Raising it again brings the warning back.
await page.evaluate(() => {
  document.querySelector("#self-total").textContent = "500";
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return /выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);
const again = await bannerState();
console.log("AGAIN", JSON.stringify(again));
assert.match(again.text, /500/, `нет суммы 500 в предупреждении: ${again.text}`);

// Closing the dialog removes the warning as well.
await page.evaluate(() => {
  document.querySelector("#self-dialog")?.remove();
});
await page.waitForFunction(
  () => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    return !/выше ожидаемой/i.test(root?.querySelector("[data-rw='banner']")?.innerText || "");
  },
  { timeout: 8000 }
);

assert.deepEqual(pageErrors, [], `ошибки страницы: ${pageErrors.join("; ")}`);
await context.close();
console.log("over-score warning OK");
