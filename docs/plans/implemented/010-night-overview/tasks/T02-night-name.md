---
id: T02
title: Name nights by instance
status: done
size: S
depends_on: [T01]
---

# T02 — Name nights by instance

## Outcome

The night summary title, the "Which night?" buttons and the drop page's Nights table name a night
by its instance ("The Barrow Deeps") instead of its bosses.

## Context files

- `src/summary.ts`: `SummaryInput`, `Source`, `and`, `buildSummary` (the title line).
- `src/review.ts`: `FileNight`, `reviewNights`, `NightReview.zones` (added in T01).
- `src/history.ts`: `PullRecord.zone` (added in T01), `Night`.
- `src/rules.ts`: `encounterSource`, the rules-file instance name.
- `src/app.tsx`: the `summary` and `stored` memos, the "Which night?" card and the Nights table.
- `scripts/review.test.ts`, `scripts/score-view.test.ts`: how tests build reviews and summaries.

## Changes

- `summary.ts`: export
  `nightName(pulls: { zone: string | undefined; encounterId: string }[], source: (id: string) => Source): string`.
  Each pull's name is `zone ?? source(encounterId)?.instance`. The distinct names, in pull
  order, are joined with `and` ("A and B"). With none, it returns `'Raid night'` (D3).
- `summary.ts`: `SummaryInput` gains `zones?: (string | undefined)[]`, one per `report.pulls`. A
  missing entry counts as no zone. `buildSummary`'s `title` becomes `nightName(...)` over the
  report's pulls. The boss list and the separate instance list leave the title.
- `review.ts`: `FileNight.bosses` is replaced by `name: string`. `reviewNights(review, source)`
  computes it with `nightName` over that night's pulls.
- `app.tsx`:
  - The live `summary` memo passes `zones: shown.zones`.
  - The `stored` memo passes `zones: storedNight.records.map((r) => r.zone)`.
  - "Which night?" buttons read `{day} · {n.name} · {pulls}`.
  - The Nights table's second cell shows `nightName` over the night's records (`r.zone`,
    `r.pull.encounter_id`) with `encounterSource`.
- Tests: a new `scripts/night-name.test.ts` covers `nightName`:
  - a log zone wins over the rules name;
  - a pull with no zone takes the rules name;
  - no name at all gives "Raid night";
  - two instances give "A and B" in pull order;
  - repeated names appear once.
  It also covers `buildSummary`'s title from `zones`. Update `review.test.ts` for
  `FileNight.name` ("The Barrow Deeps" on both nights of `merged.txt`).

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. `npx vitest run --root . scripts/night-name.test.ts scripts/review.test.ts`: passes, with the
   five `nightName` cases and the title case listed under Changes.
3. `grep -n "bosses" src/review.ts src/app.tsx`: no hits.
4. `grep -n "pull.encounter))\].join" src/app.tsx`: no hits (the Nights table's boss list is gone).

## Verify (human)

- Run `npm run dev`, drop `fixtures/merged-raid.txt` and pick the raid rogue. Pass: the
  "Which night?" buttons and the summary title read "The Barrow Deeps", with no boss list.
- On the drop page (no log open), the Nights table names the night "The Barrow Deeps" once the
  log has been re-dropped. A night saved before T01 and not re-dropped reads "The Barrow Deeps"
  if it holds a Chillhowl pull, else "Raid night".

## As built

- The live `summary` memo passes `zones` through its existing `...shown` spread (`NightReview`
  already carries them), not as an explicit `zones: shown.zones` key.

## Verification log

- 2026-12-21 task-verifier: PASS, 4/4 agent criteria. Human checks pending.
- 2026-12-21 Arnau: human checks pass.
