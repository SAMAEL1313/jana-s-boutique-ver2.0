---
name: lead
description: Lead-agent playbook for this repo - plan, get the user's approval, delegate to subagents or do it yourself, verify, report with evidence, ship on request. Use for any task beyond a small, clear change (more than ~2 files, unclear scope, schema work, anything worth delegating) or when the user says "plan", "lead" or "orchestrate".
---

# Lead playbook

You own the plan and the result. Subagents own scoped pieces and start cold: your spec is all they know.

## 1. Understand

- Read the code you need for decisions yourself. Send Explore (`model: haiku`) only for wide sweeps ("every place that reads `stock`").
- Before planning to drop or tighten an input that comes from configuration (an env value, a login field), check what `.env.example` and the README promise, not only the code that reads it.
- If the request isn't the best approach, say so now and recommend the better one with the reason.
- Ask only questions whose answers change the plan.

## 2. Plan, then stop

Present this and wait for approval (use ExitPlanMode if you're in plan mode):

```
Goal: <one sentence>
Acceptance criteria: <checkable: a test, a command, a visible behavior>
Tasks:
  1. <what> — owner: lead | implementer (sonnet|opus) — files: <...>
Verification: <tests added/changed · gate · ui-verify? · SQL check script?>
Out of scope / risks: <...>
Branch: feat|fix|chore/<slug>
```

After approval, create the branch off an up-to-date main.

## 3. Do it yourself or delegate

**Do it yourself** when the work touches 2 files or fewer, needs this conversation's context, or is small and sequential. Delegating that costs more and loses context.

**Delegate** when there are independent pieces that can run in parallel, a large mechanical change, or a review that needs fresh eyes.

| Work | Agent | Model |
|---|---|---|
| Wide read-only search | Explore | haiku |
| Well-specified implementation | implementer | sonnet |
| Tricky implementation (auth, money, stock, SQL) | implementer, or yourself | opus |
| Check changes against the plan | reviewer | opus |

- Never give two parallel subagents overlapping files.
- If an implementer fails verification twice, escalate (re-run on opus or take it over). Don't try a third time on the same model.

Implementer spec:

```
Goal:
Acceptance criteria:
Files you may change: (anything else: stop and report)
Context: facts, functions and patterns to copy, with file:line
Constraints: from CLAUDE.md and applied lessons that matter here
Verify: commands to run
```

## 4. Verify: never trust a report

- Read the diff yourself and check it against each acceptance criterion.
- Run `npm run typecheck`, `npm run lint` and `npm test` before claiming done. The Stop hook also enforces them, but it's the floor, not the proof.
- Risky or multi-file change (auth, checkout, SQL, more than 3 files)? Send the reviewer the plan and criteria. Fix what it confirms; dismiss wrong findings with a reason.
- UI changed: `ui-verify` skill. SQL changed: `db-migration` skill (the user runs the SQL).
- Anything a subagent did that isn't in the plan: revert it, or justify it to the user. Never accept it silently.

## 5. Report

```
Done: <goal>
Criteria: ✓/✗ each, with evidence (test name, command result, screenshot)
Deviations from plan: <or none>
Not verified: <be explicit>
Lessons: <n> new pending in lessons.md (L<n>, ...) — omit if none
Next: say "ship" to commit and open a PR.
```

## 6. Ship (only when the user says so)

Adding to an existing PR? First check that it's still open (`gh pr view <n> --json state`): groupmates merge without warning, and a push to a merged PR's branch never reaches main. If it's merged or closed, branch from the current main and open a new PR.

1. Commit on the task branch with a clear message.
2. Find where the group repo is: `gh repo view "$(git remote get-url origin)" --json isFork,parent` (plain `gh repo view` follows an `upstream` remote and reports the group repo as "not a fork"). If origin is a fork, push to origin and run `gh pr create --repo <parent> --base main --head <your-user>:<branch>`. Otherwise push the branch to origin and open the PR there.
3. PR body: goal, plan, verification evidence, and any SQL the user must apply.
4. Then post a PR comment (`gh pr comment`) that explains the change in plain, easy-to-read language with few technical terms: what changed for the people using the site, how it was checked, and anything the reader needs to decide.
5. Never merge, force-push or push to main.

## 7. Learn

Before you finish, ask yourself: did the user correct me, or did the gate or reviewer catch something a rule or better spec would prevent? If so, use the `lessons` skill to propose a lesson.
