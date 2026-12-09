// Shared helpers for browser tests that load the unpacked extension.
//
// Every test used to copy the same launch code and its own text-to-number
// parser.  The panel shows locale-formatted text ("1 050", "3,5", "100–200"),
// so reading numbers from text is wrong; read the data-rw-* attributes instead.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, "..", "..");
export const extensionPath = path.join(repoRoot, "extension");

// The UI language of some surfaces (Google Docs, popup) follows the browser
// locale.  Pin it so results do not depend on the machine running the tests.
export const TEST_LOCALE = "ru-RU";

export const QUIET_SETTINGS = {
  autoCheck: false,
  grammar: false,
  spelling: false,
  terms: false
};

// Browser profiles live under the repo (.tmp/profiles, git-ignored), not in
// the system temp folder: one test run creates ~100 profiles of ~8 MB each.
// HWGC_TMP overrides the location.  Each profile is removed when its browser
// closes, and any left behind (a crashed test) when the process exits.
export const tmpRoot = process.env.HWGC_TMP || path.join(repoRoot, ".tmp", "profiles");
const createdDirs = new Set();
const removeDir = (dir) => {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {}
  createdDirs.delete(dir);
};
process.on("exit", () => [...createdDirs].forEach(removeDir));

/** A fresh directory under tmpRoot, removed at process exit. */
export function tempDir(prefix) {
  fs.mkdirSync(tmpRoot, { recursive: true });
  const dir = fs.mkdtempSync(path.join(tmpRoot, `${prefix}-`));
  createdDirs.add(dir);
  return dir;
}

// The check list the tests use: a copy of the live sheet (Google Sheets) in
// the golden fixtures.  The extension itself has no bundled copy.
export const checklistFixture = path.join(repoRoot, "tests", "golden", "fixtures", "checklist.json");

/**
 * Launch Chromium with the extension loaded.
 * Returns { context, worker, userDataDir }.
 */
export async function launchExtension({
  name = "test",
  settings = QUIET_SETTINGS,
  locale = TEST_LOCALE,
  viewport = { width: 1440, height: 1000 },
  args = [],
  checklist = true,
  // false only to capture fixtures from the live wiki.
  offline = true
} = {}) {
  const userDataDir = tempDir(`hwgc-${name}`);
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    locale,
    viewport,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      `--lang=${locale}`,
      "--no-first-run",
      "--no-default-browser-check",
      // Tests never reach the network: no host resolves.  Pages and API
      // answers a test serves itself (context.route) are not affected.  The
      // live check list never downloads either way: its amounts change with
      // the sheet.
      offline
        ? "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"
        : "--host-resolver-rules=MAP docs.google.com ~NOTFOUND, MAP *.googleusercontent.com ~NOTFOUND",
      ...args
    ]
  });
  const close = context.close.bind(context);
  context.close = async (...closeArgs) => {
    try {
      return await close(...closeArgs);
    } finally {
      removeDir(userDataDir);
    }
  };
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
  if (settings) {
    await worker.evaluate((values) => chrome.storage.sync.set(values), settings);
  }
  if (checklist) {
    const data = JSON.parse(fs.readFileSync(checklistFixture, "utf8"));
    // Stored as freshly downloaded, so the extension does not try to refresh it.
    data.translationChecklistMeta = { ...data.translationChecklistMeta, generated_at: new Date().toISOString(), error: "" };
    await worker.evaluate((values) => chrome.storage.local.set(values), data);
  }
  return { context, worker, userDataDir };
}

/** Number from a data-rw-* attribute value; missing or invalid -> 0. */
export function attrNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

/**
 * Parse panel text as a fallback when no data attribute exists.
 * Handles "1 050" (any space), "3,5" (decimal comma) and "100–200" ranges.
 * Returns { min, max }.
 */
export function parseRangeText(text) {
  const parts = String(text == null ? "" : text)
    .replace(/[\s  ]/g, "")
    .split(/[–—]|(?<=\d)-(?=\d)/)
    .map((part) => Number(part.replace(/[^\d,.]/g, "").replace(",", ".")))
    .filter((value) => Number.isFinite(value));
  if (!parts.length) return { min: 0, max: 0 };
  return { min: parts[0], max: parts.length > 1 ? parts[1] : parts[0] };
}

/**
 * Read the article/editor reward panel as plain data.
 * Rows carry the module title, rule label/id and numeric values.
 */
export async function readRewardPanel(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    if (!root) return { rows: [], totals: {} };
    const number = (value) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const rows = [...root.querySelectorAll(".hwgc-rw-rule")].map((row) => {
      const card = row.closest(".hwgc-rw-mod");
      return {
        module: card?.querySelector(".hwgc-rw-mod-title")?.innerText.trim() || "",
        included: card ? !card.classList.contains("off") : true,
        name: row.querySelector(".hwgc-rw-rule-name")?.innerText.trim() || "",
        ruleId: row.getAttribute("data-rw-rule-id") || "",
        qty: number(row.getAttribute("data-rw-qty")),
        min: number(row.getAttribute("data-rw-min")),
        max: number(row.getAttribute("data-rw-max")),
        locMin: number(row.getAttribute("data-rw-loc-min")),
        locMax: number(row.getAttribute("data-rw-loc-max"))
      };
    });
    const totals = {};
    for (const total of root.querySelectorAll(".hwgc-rw-total[data-rw-min]")) {
      const kind = ["sum", "orig", "loc"].find((name) => total.classList.contains(name)) || "total";
      totals[kind] = {
        min: number(total.getAttribute("data-rw-min")),
        max: number(total.getAttribute("data-rw-max"))
      };
    }
    // Headings the extension did not recognise (the banner's picker).
    const unrecognized = [...root.querySelectorAll("[data-rw-section-choice]")].map(
      (select) => select.closest("label")?.querySelector("span")?.innerText.trim() || ""
    );
    return { rows, totals, ...(unrecognized.length ? { unrecognized } : {}) };
  });
}

/**
 * Wait until the reward panel stops changing (same rows and values on
 * several consecutive polls).  Replaces fixed multi-second sleeps.
 */
export async function waitForStablePanel(page, { interval = 250, stableFor = 4, timeout = 30000 } = {}) {
  const deadline = Date.now() + timeout;
  let last = "";
  let stable = 0;
  while (Date.now() < deadline) {
    const snapshot = await readRewardPanel(page).catch(() => ({ rows: [] }));
    const signature = JSON.stringify(snapshot);
    if (snapshot.rows.length && signature === last) {
      stable += 1;
      if (stable >= stableFor) return snapshot;
    } else {
      stable = 0;
      last = signature;
    }
    await page.waitForTimeout(interval);
  }
  throw new Error("reward panel did not settle");
}

/**
 * Open the floating panel on its reward view, then wait until the reward
 * panel has a total and stops changing.  Use this instead of fixed sleeps:
 * it returns as soon as the panel is ready (and waits longer when the
 * machine is busy).
 */
export async function openRewardPanel(page, { timeout = 30000 } = {}) {
  const inRoot = (selector) =>
    page.waitForFunction(
      (value) => document.querySelector("#hwgc-root")?.shadowRoot?.querySelector(value),
      selector,
      { timeout }
    );
  await inRoot("[data-action='open-floating'], [data-action='open']");
  await clickPanelAction(page, "open-floating", "open");
  await inRoot("[data-action='view-reward']");
  await clickPanelAction(page, "view-reward");
  return waitForPanelIdle(page, { timeout });
}

/**
 * Wait until the reward panel shows a total and its summary and module list
 * have not changed for `stableFor` checks in a row.
 */
export async function waitForPanelIdle(page, { interval = 200, stableFor = 3, timeout = 30000 } = {}) {
  const deadline = Date.now() + timeout;
  let last = "";
  let stable = 0;
  while (Date.now() < deadline) {
    const signature = await page
      .evaluate(() => {
        const root = document.querySelector("#hwgc-root")?.shadowRoot;
        const summary = root?.querySelector("[data-rw='summary']");
        if (!summary || !summary.querySelector(".hwgc-rw-total")) return "";
        return summary.innerHTML + (root.querySelector("[data-rw='list']")?.innerHTML || "");
      })
      .catch(() => "");
    if (signature && signature === last) {
      stable += 1;
      if (stable >= stableFor) return;
    } else {
      stable = 0;
      last = signature;
    }
    await page.waitForTimeout(interval);
  }
  throw new Error("reward panel did not settle");
}

/** Click a toolbar action inside the extension's shadow root. */
export async function clickPanelAction(page, ...actions) {
  await page.evaluate((names) => {
    const root = document.querySelector("#hwgc-root")?.shadowRoot;
    for (const name of names) {
      const button = root?.querySelector(`[data-action='${name}']`);
      if (button) {
        button.click();
        return;
      }
    }
  }, actions);
}
