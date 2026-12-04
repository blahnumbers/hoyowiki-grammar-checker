/*
 * Domain reward rules: the single source for the article view, the writer
 * editor and the moderator audit.
 *
 * Plain data plus pure functions: no DOM, no extension state.  Loaded as a
 * classic content script (exposes globalThis.HWGC_DOMAIN) and as a CommonJS
 * module by the Node unit tests (tests/unit/domain.test.mjs).
 *
 * Rates confirmed by the project owner on 2026-12-04; see docs/scoring-notes.md.
 */
(function (root) {
  "use strict";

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
  const SECTIONS = Object.freeze([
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
  ]);

  // Modules that only hold other sections.  They are never paid themselves;
  // a bare table directly inside them is the domain's rewards table.
  const CONTAINER = /^(properties|details|подробности|свойства)$/i;

  function clean(title) {
    return String(title == null ? "" : title)
      .replace(/[ \s]+/g, " ")
      .replace(/[:：]\s*$/, "")
      .trim();
  }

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

  /** Section definition for a title (English or Russian), or null. */
  function sectionFor(...titles) {
    for (const title of titles) {
      const text = clean(title);
      if (!text) continue;
      const section = SECTIONS.find((candidate) => candidate.match.test(text));
      if (section) return section;
    }
    return null;
  }

  function isContainer(...titles) {
    return titles.some((title) => CONTAINER.test(clean(title)));
  }

  /**
   * Rate of one section for a domain type:
   *   { reward: {min, max}, localization: {min, max} } per unit, or null when
   *   the section is not paid in this type (Trials in Quest/Special domains).
   * An unknown type ("") gives the range of all types, so the panel shows
   * 80–150 instead of silently picking one rate.
   */
  function rateFor(section, type) {
    if (!section) return null;
    const range = (rates, key) => ({
      min: Math.min(...rates.map((rate) => rate[key])),
      max: Math.max(...rates.map((rate) => rate[key]))
    });
    let rates;
    if (!section.byType) rates = [section];
    else if (section.byType[type]) rates = [section.byType[type]];
    else if (!type) rates = Object.values(section.byType);
    else return null;
    return { reward: range(rates, "reward"), localization: range(rates, "localization") };
  }

  /** Amounts for `quantity` units, or null when nothing is paid. */
  function amounts(section, type, quantity) {
    const rate = rateFor(section, type);
    const count = Number(quantity) || 0;
    if (!rate || count <= 0) return null;
    const times = (value) => ({ min: value.min * count, max: value.max * count });
    return { quantity: count, reward: times(rate.reward), localization: times(rate.localization) };
  }

  /**
   * Amounts for one section from unit counts:
   *   units: { rows, images, records, present }.
   */
  function score(section, type, units) {
    if (!section) return null;
    const counts = units || {};
    const quantity = {
      row: counts.rows,
      image: counts.images,
      record: counts.records
    }[section.unit];
    return amounts(section, type, section.unit === "flat" ? (counts.present ? 1 : 0) : quantity);
  }

  // Unit names used by the reward panel (Additional Information records are
  // counted by its "module" unit).
  const PANEL_UNIT = { flat: "flat", row: "row", image: "image", record: "module" };

  /** Rule object in the shape the reward panel renders, or null if unpaid. */
  function ruleFor(section, type) {
    const rate = rateFor(section, type);
    if (!rate) return null;
    const unit = PANEL_UNIT[section.unit] || "flat";
    const suffix = section.unit === "flat" ? "" : `/${section.unit}`;
    const text = (value) => (value.min === value.max ? `${value.min}` : `${value.min}-${value.max}`) + suffix;
    const payload = (value) => ({
      raw: text(value),
      variants: [{ unit, min: value.min, max: value.max, note: "" }],
      tiers: [],
      thresholds: []
    });
    return {
      id: `domain/${section.id}`,
      sections: [section.label],
      heading: "Domain",
      source: "domain",
      reward: payload(rate.reward),
      localization: payload(rate.localization)
    };
  }

  const api = Object.freeze({
    TYPE_BY_FILTER_ID,
    TYPE_LABELS,
    TRIALS,
    SECTIONS,
    typeFromPage,
    typeFromText,
    sectionFor,
    isContainer,
    rateFor,
    amounts,
    score,
    ruleFor
  });

  root.HWGC_DOMAIN = api;
  if (typeof module === "object" && module && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
