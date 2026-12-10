(function (root) {
  "use strict";

  function clean(title) {
    return String(title == null ? "" : title)
      .replace(/[ \s]+/g, " ")
      .replace(/[:：]\s*$/, "")
      .trim();
  }

  const PANEL_UNIT = { flat: "flat", row: "row", image: "image", record: "module" };

  function create({ name, sections, container = null }) {
    const SECTIONS = Object.freeze(sections.map((section) => Object.freeze({ ...section })));

    function sectionFor(...titles) {
      for (const title of titles) {
        const text = clean(title);
        if (!text) continue;
        const section = SECTIONS.find((candidate) => candidate.match && candidate.match.test(text));
        if (section) return section;
      }
      return null;
    }

    function sectionForModule(moduleId, ...titles) {
      const id = moduleId == null ? "" : String(moduleId);
      if (id) {
        const byId = SECTIONS.find((section) => (section.moduleIds || []).includes(id));
        if (byId) return byId;
      }
      return sectionFor(...titles);
    }

    function isContainer(...titles) {
      return Boolean(container) && titles.some((title) => container.test(clean(title)));
    }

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

    function amounts(section, type, quantity) {
      const rate = rateFor(section, type);
      const count = Number(quantity) || 0;
      if (!rate || count <= 0) return null;
      const times = (value) => ({ min: value.min * count, max: value.max * count });
      return { quantity: count, reward: times(rate.reward), localization: times(rate.localization) };
    }

    function score(section, type, units) {
      if (!section) return null;
      const counts = units || {};
      const quantity = { row: counts.rows, image: counts.images, record: counts.records }[section.unit];
      return amounts(section, type, section.unit === "flat" ? (counts.present ? 1 : 0) : quantity);
    }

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
