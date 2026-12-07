// Several media added in one confirmed edit: three gallery pictures pay
// 3 × 10, three videos 3 × 10 more.
import assert from "node:assert/strict";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, readReward, routeEditor, setModuleData } from "./helpers/editor-page.mjs";

const entryId = "900950";
const apiPage = {
  name: "Тестовая статья",
  menu_name: "NPC Archive",
  desc: "",
  version: "1",
  modules: [
    { id: "23", name: "Галерея", components: [{ component_id: "gallery_character", data: JSON.stringify({ list: [] }) }] },
    { id: "10080", name: "Видео", components: [{ component_id: "video_collection", data: JSON.stringify({ list: [] }) }] }
  ]
};

const { context } = await launchExtension({
  name: "editor-multi-media",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});
await context.addCookies([{ name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }]);
await routeEditor(context, { draft: () => apiPage, published: () => apiPage });
const { page, errors } = await openEditor(context, entryId);
assert.equal((await readReward(page)).original, 0, "до правки награда должна быть 0");

// Three gallery pictures.
await setModuleData(page, "23", "gallery_character", {
  list: [1, 2, 3].map((index) => ({ key: `Кадр ${index}`, img: `https://example.com/${index}.png`, imgDesc: "" }))
});
const gallery = await readReward(page);
console.log("GALLERY", JSON.stringify(gallery.rows));
assert.equal(gallery.original, 30, `три картинки должны дать 30: ${gallery.original}`);
assert.equal(gallery.localization, 30, `локализация трёх картинок: ${gallery.localization}`);
assert.ok(
  gallery.rows.some((row) => /Gallery/i.test(row.name) && row.points === 30),
  `нет строки Gallery за 3 картинки: ${JSON.stringify(gallery.rows)}`
);

// Three videos.
await setModuleData(page, "10080", "video_collection", {
  list: [
    {
      name: "Видео",
      videos: [1, 2, 3].map((index) => ({
        img: `https://example.com/v${index}.jpg`,
        title: `Видео ${index}`,
        url: `https://www.youtube.com/watch?v=video${index}`,
        duration: 60
      }))
    }
  ]
});
const videos = await readReward(page);
console.log("VIDEOS", JSON.stringify(videos.rows));
assert.equal(videos.original, 60, `три видео должны добавить 30 (итого 60): ${videos.original}`);
assert.ok(
  videos.rows.some((row) => /Video/i.test(row.name) && row.points === 30),
  `нет строки Video Collection за 3 видео: ${JSON.stringify(videos.rows)}`
);

assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
await context.close();
console.log("editor multi media OK");
