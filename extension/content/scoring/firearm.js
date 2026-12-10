(function (root) {
  "use strict";

  const core =
    root.HWGC_SECTIONS ||
    (typeof require === "function" ? require("./sections.js") : null);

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
      moduleIds: ["10162"],
      match: /^(attributes|характеристики)$/i
    },
    {
      id: "gallery",
      label: "Gallery",
      unit: "image",
      reward: 10,
      localization: 10,
      moduleIds: ["10163"],
      match: /^(gallery|галерея)$/i
    },
    {
      id: "firearm-customization",
      label: "Firearm Customization",
      unit: "flat",
      reward: 50,
      localization: 40,
      moduleIds: ["10164"],
      match: /^(firearm customization|firearm attachments?|сборка оружия)$/i
    }
  ];

  const api = Object.freeze(core.create({ name: "firearm", sections: SECTIONS }));
  root.HWGC_FIREARM = api;
  if (typeof module === "object" && module && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
