/*
 * Domain reward rules: the single source for the article view, the writer
 * editor and the moderator audit.
 *
 * Data on top of the shared section-table core (sections.js), plus the
 * domain type.  Loaded as a classic content script after sections.js
 * (globalThis.HWGC_DOMAIN) and as a CommonJS module by the unit tests.
 *
 * Rates confirmed by the project owner on 2026-12-04; see docs/scoring-notes.md.
 */
(function (root) {
  "use strict";

  const core =
    root.HWGC_SECTIONS ||
    (typeof require === "function" ? require("./sections.js") : null);

  // HoYoWiki "Type" filter (filter_values.filter_key_67) of the Domain menu.
  // Ids are the same in every wiki language.
  const TYPE_BY_FILTER_ID = Object.freeze({
    4389: "mastery",
    4390: "blessing",
    4391: "forgery",
    4392: "trounce",
    4393: "quest",
    4394: "special"
  });

  const TYPE_LABELS = Object.freeze({
    forgery: "Domain of Forgery",
    mastery: "Domain of Mastery",
    blessing: "Domain of Blessing",
    trounce: "Trounce Domain",
    quest: "Quest Domain",
    special: "Special Domain"
  });

  // Trials are paid by domain type.  Quest and Special domains have no Trials.
  const TRIALS = Object.freeze({
    forgery: { reward: 150, localization: 80 },
    mastery: { reward: 150, localization: 80 },
    blessing: { reward: 80, localization: 40 },
    trounce: { reward: 80, localization: 40 }
  });

  // unit: "flat"   - one payment when the section has content
  //       "row"    - per data row of the section's tables (header rows excluded)
  //       "image"  - per image
  //       "record" - per Additional Information record
  // Titles are matched against the canonical English name and the Russian one;
  // other languages reach here through the English reference page.
  const SECTIONS = [
    {
      id: "icons-description",
      label: "Icons & Description",
      unit: "flat",
      reward: 10,
      localization: 10,
      match: /^(icons?\s*(&|and)\s*description|abstract|аннотация)$/i
    },
    {
      id: "attributes",
      label: "Attributes",
      unit: "flat",
      reward: 10,
      localization: 10,
      match: /^(attributes|характеристики)$/i
    },
    {
      id: "gallery",
      label: "Gallery",
      unit: "image",
      reward: 10,
      localization: 10,
      match: /^(gallery|галерея)$/i
    },
    {
      id: "additional-information",
      label: "Additional Information",
      unit: "record",
      reward: 10,
      localization: 10,
      match: /^(additional information|дополнительно|дополнительная информация)$/i
    },
    {
      id: "loot",
      label: "Loot",
      unit: "flat",
      reward: 20,
      localization: 20,
      match: /^(loot|trophies|трофеи|добыча)$/i
    },
    {
      id: "trials",
      label: "Trials",
      unit: "flat",
      byType: TRIALS,
      match: /^(trials?|challenges?|испытани[ея])$/i
    },
    {
      id: "recommended-elements",
      label: "Recommended Elements",
      unit: "row",
      reward: 20,
      localization: 10,
      match: /^(recommended elements?|рекомендуем(ые|ый) элемент(ы)?|рекомендованн(ые|ый) элемент(ы)?)$/i
    },
    {
      id: "monster-list",
      label: "Monster List",
      unit: "row",
      reward: 20,
      localization: 10,
      match: /^(monster list|monsters|список монстров)$/i
    },
    {
      id: "location",
      label: "Location",
      unit: "flat",
      reward: 20,
      localization: 10,
      match: /^(locations?|местоположение|расположение)$/i
    },
    {
      id: "trial-characters",
      label: "Trial Characters",
      unit: "row",
      reward: 20,
      localization: 10,
      match: /^(trial characters?|пробные персонажи)$/i
    },
    {
      id: "trial-features",
      label: "Trial Features",
      unit: "flat",
      reward: 10,
      localization: 10,
      match: /^(trial features|challenge features|особенности испытани[йя])$/i
    },
    {
      id: "ley-line-disorder",
      label: "Ley Line Disorder",
      unit: "flat",
      reward: 10,
      localization: 10,
      match: /^(ley line (disorder|anomaly)|аномалия лей-линий|нарушение лей-линий)$/i
    },
    {
      id: "trial-description",
      label: "Trial Description",
      unit: "flat",
      reward: 10,
      localization: 10,
      match: /^(trial description|challenge description|описание испытани[йя]|подробности испытани[йя])$/i
    },
    {
      id: "rewards",
      label: "Rewards",
      unit: "row",
      reward: 20,
      localization: 10,
      match: /^(rewards?|награды?)$/i
    }
  ];

  // Modules that only hold other sections.  They are never paid themselves;
  // a bare table directly inside them is the domain's rewards table.
  const CONTAINER = /^(properties|details|подробности|свойства)$/i;

  /** Domain type from page JSON (entry_page_v2 / audit page), or "". */
  function typeFromPage(page) {
    const filters = (page && page.filter_values) || {};
    const preferred = filters.filter_key_67 ? [filters.filter_key_67] : [];
    for (const group of [...preferred, ...Object.values(filters)]) {
      for (const value of (group && group.value_types) || []) {
        const type = value && TYPE_BY_FILTER_ID[String(value.id)];
        if (type) return type;
      }
    }
    return "";
  }

  /**
   * Fallback for pages without JSON (a brand-new article in the editor):
   * read the Type field text.  English and Russian names only.
   */
  function typeFromText(value) {
    const text = String(value || "").toLowerCase();
    if (/domain of mastery|подземель[а-яё]*\s+мастерства/.test(text)) return "mastery";
    if (/domain of blessing|подземель[а-яё]*\s+благословения/.test(text)) return "blessing";
    if (/trounce domain|подземель[а-яё]*\s+наказания/.test(text)) return "trounce";
    if (/domain of forgery|подземель[а-яё]*\s+воли/.test(text)) return "forgery";
    if (/special domain|особое подземелье/.test(text)) return "special";
    if (/quest domain|сюжетное подземелье/.test(text)) return "quest";
    return "";
  }

  const table = core.create({ name: "domain", sections: SECTIONS, container: CONTAINER });

  const api = Object.freeze({
    ...table,
    TYPE_BY_FILTER_ID,
    TYPE_LABELS,
    TRIALS,
    typeFromPage,
    typeFromText
  });

  root.HWGC_DOMAIN = api;
  if (typeof module === "object" && module && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
