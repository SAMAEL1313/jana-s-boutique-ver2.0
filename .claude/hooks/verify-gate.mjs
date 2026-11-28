// Stop hook: Claude can't finish a turn while uncommitted code fails typecheck, lint or tests.
// Blocks once per turn; if the checks still fail on the next stop, it lets Claude stop and warns you.
import { exec, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const CHECKS = ["typecheck", "lint", "test"];
const CODE_FILE = /\.(ts|tsx|mts|js|jsx|mjs|cjs|json)$/;
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const cacheFile = join(root, "node_modules", ".cache", "verify-gate.json");

const say = (obj) => (process.stdout.write(JSON.stringify(obj)), process.exit(0));
const tail = (text, n) => text.trim().split("\n").slice(-n).join("\n");

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {}

if (!existsSync(join(root, "node_modules"))) say({ systemMessage: "Verify gate skipped: run npm install first." });

// Uncommitted code files (tracked changes + untracked), NUL-separated so odd paths survive.
const entries = execFileSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], {
  cwd: root,
  encoding: "utf8",
}).split("\0");
const files = [];
for (let i = 0; i < entries.length; i++) {
  const entry = entries[i];
  if (!entry) continue;
  if (entry[0] === "R" || entry[0] === "C") i++; // next entry is the old path of a rename/copy
  const path = entry.slice(3);
  if (CODE_FILE.test(path)) files.push(path);
}
if (files.length === 0) process.exit(0);

// Skip re-running when nothing changed since the last run.
const hash = createHash("sha256");
for (const f of files.sort()) {
  const p = join(root, f);
  hash.update(f).update("\0").update(existsSync(p) ? readFileSync(p) : "<deleted>").update("\0");
}
const fingerprint = hash.digest("hex");
let cache = {};
try {
  cache = JSON.parse(readFileSync(cacheFile, "utf8"));
} catch {}

let failures;
if (cache.fingerprint === fingerprint) {
  failures = cache.failures;
} else {
  const run = promisify(exec);
  const env = { ...process.env, CI: "1", FORCE_COLOR: "0", NO_COLOR: "1" };
  failures = (
    await Promise.all(
      CHECKS.map((name) =>
        run(`npm run -s ${name}`, { cwd: root, env, maxBuffer: 64 * 1024 * 1024 }).then(
          () => null,
          (e) => `### npm run ${name} failed\n${tail(`${e.stdout ?? ""}\n${e.stderr ?? ""}`, 40)}`
        )
      )
    )
  ).filter(Boolean);
  mkdirSync(join(root, "node_modules", ".cache"), { recursive: true });
  writeFileSync(cacheFile, JSON.stringify({ fingerprint, failures }));
}

if (failures.length === 0) process.exit(0);

const report = failures.join("\n\n");
if (input.stop_hook_active) {
  say({ systemMessage: `Verify gate: checks still failing after a retry. Claude was allowed to stop.\n\n${report}` });
}
say({
  decision: "block",
  reason:
    "Verify gate: the uncommitted changes fail these checks. Fix them before finishing. " +
    "If a failure is outside what you were asked to do (for example the user's own work in progress), " +
    "don't fix it: say so in your reply instead.\n\n" +
    report,
});
