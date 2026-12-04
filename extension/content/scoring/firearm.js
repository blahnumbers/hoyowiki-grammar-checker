/*
 * Firearm reward rules (menu "Firearm" / «Огнестрельное оружие», menu_id 48):
 * the single source for the article view, the writer editor and the
 * moderator audit.  Firearm Customization is the Equipment / Firearm row of
 * Rewards 2.2; Icons & Description, Attributes and Gallery use the common
 * Equipment rates.  Additional Information has no Firearm rate in the sheet.
 *
 * Module ids are the Firearm template ids (the same in every language), so
 * an untitled or translated module is still recognised.
 */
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
