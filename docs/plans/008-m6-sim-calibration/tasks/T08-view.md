---
id: T08
title: Score view shaping for card, summary and History
status: todo
size: M
depends_on: [T04, T06]
---

# T08 — Score view shaping for card, summary and History

## Outcome

The pure view builders carry everything T09 draws: the pull card's score, group bars and hover
items; the summary's score sparkline, night score and delta; and History's score row. All of it is
shaped as the approved mock shows and covered by unit tests.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D3, D9, Changes (the mock's answers).
- `docs/plans/008-m6-sim-calibration/reference/design-score.html`: the approved mock.
- `src/specs/deep-sub/score.ts`: `scorePull`.
- `src/card.ts`: `Card`, `buildCard`.
- `src/summary.ts`: `PullRow`, `BossSection`, `buildSummary`, the last-night handling.
- `src/history.ts`: `LastNight`, `lastNight`, `historyGrid`, `BossHistory`.
- `scripts/history.test.ts`, `scripts/nights.test.ts`, `scripts/compare.test.ts`: test style.

## Changes

- `card.ts`: `Card` gains `score: {value: string, groups: {label, points, of, items: {label, value,
  baseline, points, of}[]}[]} | {value: '—', note: 'too short to score'}`. Values are formatted as
  the mock shows, with rounding and units taken from it.
- `summary.ts`:
  - per boss section, a score sparkline over its pulls, with null pulls as gaps;
  - the night score: the alive-weighted mean of scored pulls (D9), or "—" if none;
  - a delta against `previous`.
- `history.ts`:
  - `LastNight` gains the night score;
  - `historyGrid` gains one score row per boss, computed from stored records with the current rules.
    Nothing new is stored.
- Apply the mock's answers recorded in plan.md Changes: score colour or bands, rounding, the
  schema-2 rank note, and the `low-rank` copy.
- Tests:
  - two scored pulls with alive 60 s and 180 s give the alive-weighted mean;
  - a null pull is left out of the mean and drawn as a gap;
  - the delta is signed;
  - a History row recomputes after a `rules.json` baseline change, with no record rewritten.

## Verify (agent)

1. `npx vitest run --root . --reporter=verbose` passes, listing the weighted-mean, null-gap, delta
   and recompute cases.
2. `grep -nwE "preact|document|window" src/card.ts src/summary.ts src/history.ts` prints nothing.
3. `grep -n "HISTORY_SCHEMA = 3" src/history.ts` still prints a hit: no schema change.
4. `npm run typecheck && npm run lint && npm test` exits 0.

## Verify (human)

None.

## As built

## Verification log
