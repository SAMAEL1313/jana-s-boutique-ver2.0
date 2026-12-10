# Jana's Boutique — agent guide

Graded group DB final project, not a live store: prefer correct and simple over hardened.
Next.js 15 (Pages Router) · TypeScript · Tailwind v4 · Supabase (Postgres + Storage). Setup is in README.md.

## Commands

`npm run dev` · `npm run typecheck` · `npm run lint` · `npm test` (Vitest) · `npm run db:seed`

## Architecture (what file names don't tell you)

- All database access is server-side through `lib/supabase.ts`. Its secret key bypasses Row Level Security, so never import it from `components/`, `context/` or other browser code.
- API routes export `apiHandler({ GET, POST, ... })` from `lib/api.ts`: unknown methods get a 405 and thrown errors become a JSON 500. Wrap queries in `unwrap()`. Responses look like `{ success, message?, ... }`.
- Rules that must be atomic live in Postgres functions and triggers in `supabase/migrations/`: `place_order` (stock check, prices, order insert, sale log), `set_cart_line` (one bag line), `admin_stats`, `hit_rate_limit`, the admin wrappers (`admin_set_order_status`, `admin_cancel_order`, `admin_set_payment_status`, `admin_restock`), `admin_low_stock`, `cleanup_expired`, the `orders` triggers (status and payment rules, stock back on cancel) and the `audit_log` triggers on products and orders. Products are hidden (`is_active`), never deleted. Change them with a new migration, not in TypeScript. Functions raise `JB400`/`JB404`/`JB409`; `sendDbRuleError` in `lib/api.ts` turns those into 400/404/409.
- Auth is signed cookie sessions (`lib/auth.ts`); bumping `users.session_version` revokes sessions. Protect routes with `requireUser` / `requireAdmin`. The single admin account comes from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`.
- Validators (`lib/productInput.ts`, `lib/shippingAddress.ts`) return the parsed value or an error-message string.
- `types/supabase.ts` is maintained by hand to match the migrations.
- CI (`.github/workflows/ci.yml`) runs typecheck, lint, tests, and every migration + check + two concurrency tests on an empty Postgres (`supabase/ci/run.sh`).

## Rules

- **Database:** never edit a migration that is on main (a hook blocks it). Schema or SQL-function changes go through the `db-migration` skill. Never run SQL against the shared Supabase project yourself: the user applies it.
- **Done means verified:** `typecheck`, `lint` and `test` pass (a Stop hook enforces this for uncommitted changes). Changed pure logic gets a Vitest test in `*.test.ts` next to the file, and so does a new input shape a caller starts sending to a validator (an object instead of a JSON string, an empty value meaning "none"). Visible UI changes get the `ui-verify` skill. Say plainly what you did not verify.
- **Simplicity:** the smallest change that fully solves the task. No new dependency or abstraction without a reason stated in the plan. Use the ponytail skill if you have it.
- **Git:** one branch per task off main (`feat/…`, `fix/…`, `chore/…`). Commit, push and open PRs only when the user says so; PRs target the group repo's main. Never push to main, force-push or merge. Never commit `.env` or secrets.

## How the agent works here

- **The main session is the lead.** For anything beyond a small, clear change (more than ~2 files, unclear scope, schema work, or work worth delegating), load the `lead` skill: plan, wait for the user's approval, delegate or do, verify, report with evidence.
- **Subagents:** built-in Explore (haiku) for wide read-only searches, `implementer` (sonnet) for scoped pieces, `reviewer` (opus) for checking changes against the plan.
- **Lessons:** when the user corrects you or verification catches a mistake that could recur, propose a lesson in `lessons.md` with the `lessons` skill. That file is personal and gitignored, and pending lessons are **not** rules: follow one only after the user applies it.
