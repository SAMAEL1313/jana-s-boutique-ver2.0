// PreToolUse hook (Edit|Write): blocks changes to a migration that is already on a main branch,
// because it has (probably) been run on the shared database. Schema changes go in a new migration.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8"));
const file = input.tool_input?.file_path;
if (!file) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const rel = relative(root, resolve(root, file)).split("\\").join("/");
if (!/^supabase\/migrations\/[^/]+\.sql$/.test(rel)) process.exit(0);

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
// Every local/remote "main" (works whatever each groupmate named their remotes).
const mains = git("for-each-ref", "--format=%(refname)", "refs/heads/main", "refs/remotes/*/main")
  .split("\n")
  .filter(Boolean);
const onMain = mains.find((ref) => {
  try {
    git("cat-file", "-e", `${ref}:${rel}`);
    return true;
  } catch {
    return false;
  }
});
if (!onMain) process.exit(0);

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason:
        `${rel} is already on ${onMain.replace(/^refs\/(heads|remotes)\//, "")}, so it has probably been run on the shared database. ` +
        "Never edit an applied migration: add a new supabase/migrations/<YYYYMMDDHHMMSS>_<change>.sql instead (see the db-migration skill).",
    },
  })
);
