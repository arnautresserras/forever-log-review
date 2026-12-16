---
id: T07
title: Close out M5
status: done
size: S
depends_on: [T06]
---

# T07 — Close out M5

## Outcome

The roadmap shows M5 done with what was measured, CLAUDE.md lists `src/timeline.ts`, and the plan
folder sits in `docs/plans/implemented/`.

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: task statuses, Found while working, Changes.
- `docs/plans/ROADMAP.md`: M5 row and Changes.
- `CLAUDE.md`: Layout.

## Changes

- `docs/plans/ROADMAP.md`:
  - The M5 row is set to `done` and links `implemented/007-m5-cast-timeline/`.
  - A Changes line records the fixture's `timelines` KB per night from `npm run oracle`, the
    `npm run bench` median, and any lane or tier change made in T03.
- `CLAUDE.md` Layout: one clause for `timeline.ts`. It shapes the pull card's timeline from the
  spec's stored primitives.
- Move `docs/plans/007-m5-cast-timeline/` to `docs/plans/implemented/`, and fix relative links in
  the moved files and in ROADMAP.md.

## Verify (agent)

1. Every task in `docs/plans/implemented/007-m5-cast-timeline/plan.md` is `done` or `dropped`.
2. `grep -n "| M5 |" docs/plans/ROADMAP.md` shows `done` and `implemented/007-m5-cast-timeline/`.
3. `grep -n "timeline.ts" CLAUDE.md` prints a hit.
4. `test ! -e docs/plans/007-m5-cast-timeline` succeeds.
5. `python <grill-me skill dir>/scripts/check_plan.py docs/plans/ROADMAP.md` reports no errors.
6. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.

## Verify (human)

None.

## As built

## Verification log

- 2026-12-16 task-verifier: FAIL on criterion 1 only, which lists T07 itself as `in-progress`;
  criteria 2–6 PASS. T07 then set to `done`, and criterion 1 re-checked: every task row reads `done`.
