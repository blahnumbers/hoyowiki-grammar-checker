// Test runner: runs every test file in its own Node process, several at a
// time, and reports all failures at the end (a chain of `node a && node b`
// stops at the first failure and hides the rest).
//
//   node tests/run.mjs                 all tests
//   node tests/run.mjs domain audit-   only files whose name contains a pattern
//   node tests/run.mjs --jobs 2        limit parallel browsers (default: cores - 2, at most 8)
//   node tests/run.mjs unit            only the fast unit tests (tests/unit)
//   node tests/run.mjs --list          print the selected files and exit
//
// Files starting with "_" never run here (local scratch).  Manual tools
// (store screenshots, package checks, fetching names) live in tools/.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const jobsIndex = args.indexOf("--jobs");
// Most of a test's time is waiting for the page, not CPU: run several.
const jobs = Math.max(
  1,
  Number(jobsIndex >= 0 ? args[jobsIndex + 1] : 0) ||
    Math.min(8, Math.max(2, (os.availableParallelism?.() || 4) - 2))
);
const listOnly = args.includes("--list");
const patterns = args.filter(
  (arg, index) => !arg.startsWith("--") && !(jobsIndex >= 0 && index === jobsIndex + 1)
);

const files = fs
  .readdirSync(testsDir)
  .filter((name) => name.endsWith(".mjs") && name !== "run.mjs" && !name.startsWith("_"))
  .filter((name) => !patterns.length || patterns.some((pattern) => name.includes(pattern)))
  .sort();

// Pure unit tests (no browser) run as one `node --test` job.
const unitDir = path.join(testsDir, "unit");
if (
  fs.existsSync(unitDir) &&
  (!patterns.length || patterns.includes("unit"))
) {
  files.unshift("unit/");
}

if (!files.length) {
  console.error(`No test files match: ${patterns.join(", ")}`);
  process.exit(1);
}
// Longest tests first (times from the previous run), so the run does not
// end with one long file running alone.  Unknown files count as long.
const timesFile = path.join(path.dirname(testsDir), ".tmp", "test-times.json");
let previousTimes = {};
try {
  previousTimes = JSON.parse(fs.readFileSync(timesFile, "utf8"));
} catch {}
files.sort((a, b) => (previousTimes[b] ?? 1e9) - (previousTimes[a] ?? 1e9));

if (listOnly) {
  console.log(files.join("\n"));
  process.exit(0);
}

function runFile(name) {
  return new Promise((resolve) => {
    const started = Date.now();
    const command = name === "unit/" ? ["--test", path.join(testsDir, "unit")] : [path.join(testsDir, name)];
    const child = spawn(process.execPath, command, {
      cwd: path.dirname(testsDir),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    const timer = setTimeout(() => {
      output += "\n[run.mjs] timed out after 300 s";
      child.kill("SIGKILL");
    }, 300000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ name, code, seconds: (Date.now() - started) / 1000, output });
    });
  });
}

const queue = [...files];
const results = [];
const started = Date.now();
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async () => {
    while (queue.length) {
      const name = queue.shift();
      const result = await runFile(name);
      results.push(result);
      const mark = result.code === 0 ? "ok  " : "FAIL";
      console.log(`${mark} ${name} (${result.seconds.toFixed(1)} s)`);
    }
  })
);

try {
  const times = { ...previousTimes };
  for (const result of results) times[result.name] = result.seconds;
  fs.mkdirSync(path.dirname(timesFile), { recursive: true });
  fs.writeFileSync(timesFile, JSON.stringify(times, null, 1));
} catch {}

const failed = results.filter((result) => result.code !== 0);
for (const result of failed) {
  const tail = result.output.trim().split("\n").slice(-40).join("\n");
  console.log(`\n──── ${result.name} (exit ${result.code}) ────\n${tail}`);
}
const seconds = ((Date.now() - started) / 1000).toFixed(0);
console.log(
  `\n${results.length - failed.length}/${results.length} passed in ${seconds} s` +
    (failed.length ? `; failed: ${failed.map((result) => result.name).join(", ")}` : "")
);
process.exitCode = failed.length ? 1 : 0;
