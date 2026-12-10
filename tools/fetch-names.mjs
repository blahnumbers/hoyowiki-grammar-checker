// Manual tool (not run by run.mjs): fetch entry pages in every wiki language
// from inside a live wiki page, as the golden-corpus capture does, and save
// the API responses to a directory.
//   node tools/fetch-names.mjs <out-dir> <entry-id> [<entry-id> ...]
import fs from "node:fs";
import path from "node:path";
import { launchExtension } from "../tests/helpers/extension.mjs";

const [outDir, ...ids] = process.argv.slice(2);
if (!outDir || !ids.length) throw new Error("usage: _fetch-names.mjs <out-dir> <entry-id>...");
// LANGS="en-us" limits the languages.
const langs = (process.env.LANGS || "en-us ru-ru es-es de-de fr-fr it-it pt-pt tr-tr zh-cn zh-tw ja-jp ko-kr id-id th-th vi-vn").split(" ");

const { context } = await launchExtension({
  name: "fetch-names",
  settings: null,
  checklist: false,
  // Fetches the live wiki: the test browser's offline mode is off.
  offline: false
});
const page = await context.newPage();
await page.goto(`https://wiki.hoyolab.com/pc/genshin/entry/${ids[0]}`, { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForTimeout(3000);
for (const id of ids) {
  for (const lang of langs) {
    const payload = await page.evaluate(
      async ({ id, lang }) => {
        const response = await fetch(
          `https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/entry_page_v2?entry_page_id=${id}&lang=${lang}`,
          { credentials: "include", headers: { "x-rpc-language": lang, "x-rpc-wiki_app": "genshin" } }
        );
        return response.ok ? response.text() : `HTTP ${response.status}`;
      },
      { id, lang }
    );
    fs.writeFileSync(path.join(outDir, `${id}-${lang}.json`), payload);
    await page.waitForTimeout(150);
  }
}
await context.close();
