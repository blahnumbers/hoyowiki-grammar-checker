import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { asAttributes, nodeRoutes, panelRows } from "./helpers/node-article.mjs";

const entryId = "11162";

const video = (id) => ({
  duration: 100,
  img: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
  title: `Video ${id}`,
  url: `https://www.youtube.com/watch?v=${id}`
});

const videoGroups = [
  { name: "Камео", videos: [video("c1"), video("c2")] },
  {
    name: "Анимации",
    videos: [video("a1"), video("a2"), video("a3"), video("a4"), video("a5"), video("a6")]
  }
];
const totalVideos = 8;

const pageHtml = `<!doctype html><html lang="ru"><head><title>Тест - HoYoWiki</title></head>
<body><main>
  <div class="genshin-entry-child-page-module" id="10055_video_collection">
    <div class="entry-common-module-title">Видео</div>
    <div class="entry-common-module genshin">
      <div class="d-video-list">
        <iframe src="https://www.youtube.com/embed/c1" title="Video c1"></iframe>
      </div>
    </div>
  </div>
</main></body></html>`;

const apiPage = {
  id: entryId,
  name: "Одетта",
  menu_name: "Character Archive",
  desc: "",
  version: "1",
  filter_values: {},
  modules: [
    {
      id: "10055",
      name: "Видео",
      components: [
        {
          component_id: "video_collection",
          data: JSON.stringify({ list: videoGroups })
        }
      ]
    }
  ]
};

const context = nodeRoutes();
await context.addCookies([
  { name: "mi18nLang", value: "ru-ru", domain: ".hoyolab.com", path: "/" }
]);
await context.route("https://wiki.hoyolab.com/pc/genshin/entry/11162**", (route) =>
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

const read = await context.read(`https://wiki.hoyolab.com/pc/genshin/entry/${entryId}?lang=ru-ru`);
const result = (() => {
  const card = read.modules.find((module) => module.title === "Видео");
  return {
    original: read.original,
    localization: read.localization,
    card: card
      ? {
          points: card.rows[0] ? card.rows[0].points : 0,
          loc: card.rows[0] ? card.rows[0].loc : 0,
          rows: card.rows.map((row) => ({ name: row.name, qty: String(row.qty), points: row.points }))
        }
      : null
  };
})();

console.log("REWARD VIDEO", JSON.stringify(result));
assert.ok(result?.card, "нет карточки Видео");
assert.equal(
  result.card.points,
  totalVideos * 10,
  `${totalVideos} видео должны стоить ${totalVideos * 10}: ${result.card.points}`
);
assert.equal(
  result.card.loc,
  totalVideos * 10,
  `локализация ${totalVideos} видео: ${result.card.loc}`
);
assert.ok(
  result.card.rows.some((row) => /Video/i.test(row.name) && row.qty === String(totalVideos)),
  `нет строки Video Collection с количеством ${totalVideos}: ${JSON.stringify(result.card.rows)}`
);

console.log("reward video OK");
