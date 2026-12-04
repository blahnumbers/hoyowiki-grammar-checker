/*
 * Section tables: the shared core of the per-category rule modules
 * (domain.js, firearm.js…).
 *
 * A category is a list of sections, each with a unit and a rate:
 *   { id, label, unit, reward, localization, match, moduleIds?, byType? }
 *   unit: "flat"   - one payment when the section has content
 *         "row"    - per data row of the section's tables (header rows excluded)
 *         "image"  - per image
 *         "record" - per Additional Information record
 *   match:     title regex (canonical English and Russian names)
 *   moduleIds: HoYoWiki template module ids, the same in every language
 *   byType:    { type: { reward, localization } } when the rate depends on a
 *              subtype (Domain Trials)
 *
 * Plain data plus pure functions: no DOM, no extension state.  Loaded as a
 * classic content script (globalThis.HWGC_SECTIONS) and as a CommonJS module
 * by the Node unit tests.  reward.js counts units in each mode (article view,
 * editor, moderator audit) and takes every rate from here.
 */
(function (root) {
  "use strict";

  function clean(title) {
    return String(title == null ? "" : title)
      .replace(/[ \s]+/g, " ")
      .replace(/[:：]\s*$/, "")
      .trim();
  }

  // Unit names used by the reward panel (Additional Information records are
  // counted by its "module" unit).
  const PANEL_UNIT = { flat: "flat", row: "row", image: "image", record: "module" };

  function create({ name, sections, container = null }) {
    const SECTIONS = Object.freeze(sections.map((section) => Object.freeze({ ...section })));

    /** Section for a title (English or Russian), or null. */
    function sectionFor(...titles) {
      for (const title of titles) {
        const text = clean(title);
        if (!text) continue;
        const section = SECTIONS.find((candidate) => candidate.match && candidate.match.test(text));
        if (section) return section;
      }
      return null;
    }

    /** Section for a module: its template id first, then its titles. */
    function sectionForModule(moduleId, ...titles) {
      const id = moduleId == null ? "" : String(moduleId);
      if (id) {
        const byId = SECTIONS.find((section) => (section.moduleIds || []).includes(id));
        if (byId) return byId;
      }
      return sectionFor(...titles);
    }

    /** Modules that only hold other sections (never paid themselves). */
    function isContainer(...titles) {
      return Boolean(container) && titles.some((title) => container.test(clean(title)));
    }

    /**
     * Rate per unit: { reward: {min, max}, localization: {min, max} }, or null
     * when the section is not paid in this type.  For a typed section an
     * unknown type ("") gives the range of all types.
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

    /** Amounts from unit counts { rows, images, records, present }. */
    function score(section, type, units) {
      if (!section) return null;
      const counts = units || {};
      const quantity = { row: counts.rows, image: counts.images, record: counts.records }[section.unit];
      return amounts(section, type, section.unit === "flat" ? (counts.present ? 1 : 0) : quantity);
    }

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
        id: `${name}/${section.id}`,
        sections: [section.label],
        heading: name,
        source: name,
        reward: payload(rate.reward),
        localization: payload(rate.localization)
      };
    }

    return {
      name,
      SECTIONS,
      sectionFor,
      sectionForModule,
      isContainer,
      rateFor,
      amounts,
      score,
      ruleFor
    };
  }

  const api = Object.freeze({ create, clean });
  root.HWGC_SECTIONS = api;
  if (typeof module === "object" && module && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
