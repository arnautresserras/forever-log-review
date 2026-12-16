---
id: T07
title: Live-site close-out
status: done
size: S
depends_on: [T06]
---

# T07 — Live-site close-out

## Outcome

M4 works on the deployed Pages site. CLAUDE.md carries the schema rule, the roadmap marks M4
done, and this plan moves to `implemented/`.

## Context files

- `docs/plans/006-m4-history/plan.md`: goal, done means, D3 and Found while working.
- `docs/plans/ROADMAP.md`: the M4 row and Changes.
- `CLAUDE.md`: Layout and Rules.
- `.github/workflows/`: the deploy jobs.

## Changes

- Push to `main`, then confirm the CI `check`, `build` and `deploy` jobs are green
  (`GH_HOST=github.com gh run list --limit 3`).
- `CLAUDE.md`:
  - Layout: one line on `src/history.ts` (pure records, nights, comparison and export) and
    `src/db.ts` (the IndexedDB wrapper).
  - Rules: "A change to the top-level keys of `Pull` bumps `HISTORY_SCHEMA` in `src/history.ts`
    and adds a migration (plan 006 D3)."
- `ROADMAP.md`: set M4 to `done`, with the plan link moved to `implemented/006-m4-history/`, and
  add a Changes line.
- Move `docs/plans/006-m4-history/` to `docs/plans/implemented/`. Every task must be `done` or
  `dropped`.

## Verify (agent)

1. `GH_HOST=github.com gh run list --branch main --limit 1 --json conclusion -q '.[0].conclusion'`
   prints `success`.
2. `grep -n "HISTORY_SCHEMA" CLAUDE.md` prints one hit.
3. `grep -n "| M4 " docs/plans/ROADMAP.md` shows status `done` and a link to
   `implemented/006-m4-history/`. `test -d docs/plans/implemented/006-m4-history` succeeds.
4. `git ls-files fixtures` prints nothing.

## Verify (human)

- On the live Pages URL, in a fresh browser profile, drop the fixture and pick Karg, then reload.
  Pass: the night is listed and reopens without the log.
- Export, clear site data, reload and import. Pass: the night is back.
- With DevTools' Network tab open during save, export and import, check that no request carries
  log or history data (roadmap D12).

## As built

## Verification log

- 2026-12-16, task-verifier, base 7629b13: PASS on agent criteria 1-4 (main CI run for 85b8563:
  check, build, deploy green). Human checks pending.
- 2026-12-16, Arnau: the three human checks pass on the live site.
