---
id: T08
title: Score view shaping for card, summary and History
status: done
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
- `src/specs/deep-sub/findings.ts`, `src/specs/deep-sub/rules.ts`, `scripts/findings.test.ts`: the
  `ghostly-strike-late` entries only.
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
- Apply the mock's answers (plan.md Changes, 2026-12-17):
  - **Bands.** `rules.json` `score` gains `bands` with the cut-offs 50 and 80 (roadmap D5). Each shaped
    score carries its band (FIX below 50, WATCH 50–79, OK 80+): the pull score, the night score, the
    last-night score and each History score cell by their own value, and each group bar by
    `points / of × 100`.
  - **Rounding.** Group and item points are formatted to one decimal; the score stays a whole number.
  - **Hover.** The group's items feed a drawn panel (item, your value, the sim's value, points), not a
    native `title`; T08 shapes the rows, T09 draws them.
  - **Schema-2 nights.** Nothing new on the card or summary: the card already leaves the rank check
    out and the summary row keeps "spell IDs not stored". `bossNights` (`src/history.ts`) must not count
    `low-rank` for a pull with `cast_ids` null, so History's cell and the summary's last-night value for
    such a night read "—", not 0.
- **Remove the `ghostly-strike-late` finding** (Arnau's T07 ruling: the sim casts Ghostly Strike only
  just before a Garrote refresh, so lateness carries no signal). Delete its entry from `rules.json`
  `findings`, the `FindingRules` type in `rules.ts`, the check in `findings.ts`, the entries in
  `card.ts` and `summary.ts`, and its cases in `scripts/findings.test.ts`. Findings are recomputed,
  not stored, so no schema change follows.
- Tests:
  - two scored pulls with alive 60 s and 180 s give the alive-weighted mean;
  - a null pull is left out of the mean and drawn as a gap;
  - the delta is signed;
  - a History row recomputes after a `rules.json` baseline change, with no record rewritten;
  - a night whose pulls have `cast_ids` null shows "—" for `low-rank` in the History grid and the
    last-night value, not 0.

## Verify (agent)

1. `npx vitest run --root . --reporter=verbose` passes, listing the weighted-mean, null-gap, delta
   and recompute cases.
2. `grep -nwE "preact|document|window" src/card.ts src/summary.ts src/history.ts` prints nothing.
3. `grep -n "HISTORY_SCHEMA = 3" src/history.ts` still prints a hit: no schema change.
4. `npm run typecheck && npm run lint && npm test` exits 0.
5. `grep -rn "ghostly-strike-late" src scripts` prints nothing.

## Verify (human)

None.

## As built

- `CardScore` also carries `band` and each group's `pct` (the bar fill). The short variant is
  `{value: '—', note: 'Too short to score', alive, needs}`, for the mock's "Alive 22.4 s; a score needs 60 s alive".
- Each hover row carries its own band (points ÷ of). The mock highlights short "You" values but does not say at which
  cut-off; T09 picks. Per-minute rates show two decimals, so a 0 baseline reads "0.00", not the mock's "0".
- `ScoreRow.evidence` leaves out the mock's "night 42;" prefix; T09 composes it from `night` so it can be coloured.
- `bandOf` and `meanScore` live in `score.ts`; `ScoreValue`/`scoreValue` in `history.ts`. `history-view.tsx` renders a
  `null` cell as "—" (one line), since the new `fired: number | null` type would otherwise draw "/3".
- The `rules.json` `sim_rulings` note naming the removed kind now reads "Late Ghostly Strike", for criterion 5's grep.

## Verification log

- 2026-12-17 task-verifier: PASS (criteria 1–5). Afterwards a missing space after `chart:` in `summary.ts`, flagged
  by the verifier, was restored; whitespace only.
