---
name: lessons
description: Propose, apply, reject and prune lessons in lessons.md, the personal gitignored lesson inbox at the repo root. Use when the user corrects you or rejects an approach, when the gate or reviewer catches a mistake that could recur, when a subagent deviates from the plan, or when the user says "apply L<n>", "reject L<n>", "lessons" or "prune lessons".
---

# Lessons inbox

The agent proposes, the user decides. **Pending lessons are not rules:** never follow one until it has been applied.

## When to propose

- The user corrects you, rejects your approach, or says "don't do X" / "I prefer Y".
- The gate, the reviewer or your own verification catches a mistake that could happen again (not a one-off typo).
- A subagent misread the spec or deviated from the plan. The lesson is usually about the spec template or the agent file.
- The user approves a non-obvious choice you wouldn't otherwise repeat.

Don't propose facts about the current task only, things CLAUDE.md, a skill or a hook already covers (check first), or vague advice like "be careful".

## Propose

1. If `lessons.md` is missing, create it from the template below.
2. Read it. If a pending lesson already covers this, add the new evidence to it. If it's under Rejected, don't propose it again unless there's new evidence, and say so.
3. Append under **Pending**, with the next number (highest L-number + 1):

```
### L<n> · <YYYY-MM-DD> · <the rule, one imperative line>
- Happened: <what went wrong, quoting the user's words if they said something>
- Why it matters: <the consequence>
- Proposed home: hook | test | CLAUDE.md | skill:<name> | agent:<name> | personal
```

Choose the home in this order:
- **hook** or **test** if a tool can detect the mistake. It can't be forgotten, so prefer it.
- **CLAUDE.md** for a convention everyone in the project should follow.
- **skill:** or **agent:** for a workflow or delegation detail.
- **personal** (`~/.claude/CLAUDE.md`) for the user's own taste.

4. Mention it in one line in your reply ("Proposed L4: ..."), then keep working.

## Apply ("apply L<n>")

1. Implement it in the proposed home, or the one the user names:
   - **hook:** write or extend a script in `.claude/hooks/`, register it in `.claude/settings.json`, and pipe-test it with sample input.
   - **test:** add a Vitest test.
   - **CLAUDE.md, skill, agent:** one concise line in the right section. Reword an overlapping line instead of appending a near-duplicate.
   - **personal:** add a line to `~/.claude/CLAUDE.md`.
2. Move the entry to **Applied** as one line: `- L<n> → <home>: <rule>`.
3. Committed homes (hook, test, CLAUDE.md, skill, agent) affect groupmates and ship in the next PR. Say so in the report.

## Reject ("reject L<n>")

Move the entry to **Rejected**: `- L<n>: <rule> — <the user's reason>`.

## Prune ("prune lessons", or suggest it when Pending has more than 10)

- List pending lessons that are stale or duplicates, for the user to reject.
- Check each Applied rule's home: if the rule no longer matches the code (a renamed file, a removed feature), propose removing or rewording it there.

## Template

```
# Lessons inbox

Proposed by the agent. Nothing here is active until you say "apply L<n>" (or "reject L<n>").

## Pending

## Applied

## Rejected
```
