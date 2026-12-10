import assert from "node:assert/strict";
import { nodeContext, openEditor, panelRead, routeEditor, setModuleHtml } from "./helpers/node-editor.mjs";

const entryId = "900905";

const achievementRow = (n) =>
  `<tr><td>Достижение ${n}</td><td>Описание ${n}</td></tr>`;
const rows = (from, to) => {
  const parts = [];
  for (let i = from; i <= to; i += 1) parts.push(achievementRow(i));
  return parts.join("");
};

const section = (from, to) =>
  `<h3>Достижения</h3><table><tbody><tr><th>Достижение</th><th>Описание</th></tr>${rows(from, to)}</tbody></table>`;
const apiPage = {
  id: entryId,
  name: "Тестовая статья",
  menu_name: "Books",
  desc: "",
  version: "1",
  modules: [
    {
      id: "10180",
      name: "Blank",
      components: [{ component_id: "customize", data: JSON.stringify({ data: section(1, 1) }) }]
    }
  ]
};

const context = nodeContext();
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);

await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors } = await openEditor(context, entryId);

const read = () =>
  panelRead(page);
const number = (value) => Number(value) || 0;

const initial = await read();
assert.equal(number(initial.total), 0, `до правки награда 0: ${initial.total}`);

const setRows = (to) => setModuleHtml(page, "10180", section(1, to));

await setRows(6);
const afterOne = await read();
console.log("AFTER ONE", JSON.stringify(afterOne));
assert.equal(
  number(afterOne.total),
  10,
  `изменение не должно превышать первое заполнение секции (10): ${afterOne.total}`
);

await setRows(6);
const afterReconfirm = await read();
console.log("AFTER RE-CONFIRM", JSON.stringify(afterReconfirm));
assert.equal(
  number(afterReconfirm.total),
  10,
  `повторное подтверждение сбросило награду: ${afterReconfirm.total}`
);

await setRows(8);
const afterThree = await read();
console.log("AFTER MORE", JSON.stringify(afterThree));
assert.equal(
  number(afterThree.total),
  10,
  `награда не должна превышать первое заполнение: ${afterThree.total}`
);
assert.ok(
  afterThree.rows.some((row) => number(row.points) === 10),
  `нет строки правки за 10: ${JSON.stringify(afterThree.rows)}`
);

assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
await context.close();
console.log("existing achievements OK");
