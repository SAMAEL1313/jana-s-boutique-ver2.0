---
name: db-migration
description: Make a database change for this Supabase project - a new migration file, the matching types/supabase.ts update, updated callers, and a rollback-wrapped check script the user runs. Use for any change to tables, columns, constraints, indexes, RLS, storage buckets, or the Postgres functions (place_order, set_cart, admin_stats, hit_rate_limit).
---

# Database migration

The Supabase project is shared by the whole group. You never run SQL against it: the user applies migrations in the SQL Editor.

## Steps

1. **Know the current schema.** Read `supabase/migrations/*.sql` in filename order. The current definition of a function is in the newest migration that touches it.
2. **New file:** `supabase/migrations/<YYYYMMDDHHMMSS>_<snake_case_change>.sql`, using a UTC timestamp later than every existing file. Never edit a migration that's on main (a hook blocks it). An uncommitted migration you created in this task may still be edited.
3. **Write it additive and re-runnable where you can:** `add column if not exists`, `create or replace function`, `drop ... if exists`. Prefer changes the current main still works with (add first, remove later), so applying the migration early doesn't break groupmates' running app.
   - Changing a function's arguments creates a second function in Postgres. Drop the old signature explicitly.
   - Keep the original function's `security definer`, `set search_path`, and `grant`/`revoke` lines.
4. **Update `types/supabase.ts`** by hand: table `Row`/`Insert`/`Update`, function `Args`/`Returns`. Then run `npm run typecheck`. Every error is a caller to update.
5. **Update callers:** `supabase.rpc(...)` calls, queries, and `scripts/seed.ts` if columns changed.
6. **Write a check script** at `supabase/checks/<same name as the migration>.sql`:

   ```sql
   -- Check for <migration file>. Run in the SQL Editor AFTER applying the migration.
   -- Everything runs in one transaction and is rolled back: no data changes.
   begin;
   do $$
   declare
     -- variables
   begin
     -- arrange: insert the rows the test needs
     -- act: call the function / run the statement
     -- assert:
     if <wrong condition> then raise exception 'FAIL: <what was expected>'; end if;
     raise notice 'PASS: <what was checked>';
   end $$;
   rollback;
   ```

   Cover the happy path and the edge the change is about. For example, for stock: an exact decrement, and a clear error on insufficient stock.
7. **Hand off in your report:**

   ```
   You apply (after a groupmate approves the PR, since the DB is shared):
   1. SQL Editor → paste supabase/migrations/<file>.sql → Run
   2. SQL Editor → paste supabase/checks/<file>.sql → Run → expect only PASS notices
   Tell your groupmates the schema changed so they pull before running the app.
   ```

Until the user confirms it's applied, report anything that depends on the new schema as **not verified against the database**.
