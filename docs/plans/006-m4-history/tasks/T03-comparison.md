---
id: T03
title: Comparison grid and last-night cell
status: done
size: M
depends_on: [T02]
---

# T03 — Comparison grid and last-night cell

## Outcome

Pure functions give the History page's per-boss grid and the previous night's ratios, and
`buildSummary` fills a "last night" value on each finding row when it is given the previous
night. Tested on the two synthetic nights.

## Context files

- `docs/plans/006-m4-history/plan.md`: D5 and the incidental list.
- `src/history.ts`: from T02 (`PullRecord`, `nightsOf`, `nightReport`).
- `src/summary.ts`: `SummaryInput`, `FindingRow`, `BossSection`, `TIERS`, `row`, `section`.
- `src/specs/deep-sub/findings.ts`: `buildFindings`, `FindingKind`.
- `src/specs/deep-sub/rules.ts`: `Rules`, `Tier`.
- `scripts/history.test.ts`: from T02, to extend.

## Changes

- `src/history.ts`:
  - `historyGrid(records, guid, rules, max = 8)` returns one `BossHistory` per `encounter_id`:
    `{ encounterId, encounter, nights: string[], rows: { kind, tier, label, cells: { fired: number; pulls: number }[] }[] }`.
    - `nights` holds the last `max` nights that include that boss, oldest first.
    - `rows` holds the FIX kinds, then the WATCH kinds, in `rules.spec.findings` order. INFO is
      left out (D5).
    - A cell is the number of that boss's pulls that night where the kind fired, over that
      boss's pulls that night. Findings come from `buildFindings(nightReport(night), rules)`.
    - Bosses are ordered by their latest pull, newest first.
  - `lastNight(records, guid, before, rules)` returns
    `Map<encounterId, { night: string; pulls: number; fired: Partial<Record<FindingKind, number>> }>`
    from, per boss, the newest night earlier than `before` that includes it.
- `src/summary.ts`:
  - `SummaryInput.previous?` takes `lastNight`'s map.
  - `FindingRow.last: string | undefined` is `${fired}/${pulls}`, with 0 when the kind did not
    fire that night, and `undefined` when the boss has no previous night.
  - `BossSection.lastNight: string | undefined` is the previous night's date in the summary's
    date style (`en-GB`, day and short month, UTC).
  - Without `previous`, every existing field comes out exactly as before.
- `scripts/history.test.ts`, new cases:
  - `historyGrid` over both nights' records: one boss, nights `['2026-12-07', '2026-12-14']`, and
    the `dm-wait` row's cells are `3/3` then `1/3`. No row has tier INFO.
  - Night A's records copied 10 times with `start` shifted by whole weeks give 8 columns, the
    newest last.
  - `lastNight(records, guid, '2026-12-14', rules)` gives night `2026-12-07` with 3 pulls and
    `dm-wait` 3. With `'2026-12-07'` the map is empty.
  - `buildSummary` of night B with `previous` gives `last === '3/3'` on the `dm-wait` row and a
    set `lastNight`. Without `previous`, every row's `last` is `undefined` and the output
    otherwise deep-equals a summary built before this change. Compare against `buildSummary`
    with `previous` omitted and the `last` and `lastNight` fields removed.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0.
2. `grep -n "previous" src/summary.ts` shows `SummaryInput.previous` and its use in `row` or
   `section`.
3. `grep -nE "indexedDB|document|window|preact" src/history.ts src/summary.ts` prints nothing.
4. `git diff --stat <base> -- src/core src/specs oracle rules` prints nothing.

## Verify (human)

None.

## As built

## Verification log
- 2026-12-16 task-verifier vs 3aa688a (uncommitted tree): PASS, criteria 1–4.
