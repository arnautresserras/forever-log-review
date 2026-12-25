---
id: T06
title: Own item level
status: done
size: M
depends_on: [T05]
verifier: opus
---

# T06 — Own item level

## Outcome

Every reviewed pull stores the item level the player wore, read from the log.

## Context files

- `oracle/shared.py`: `talents_of`, `pull_build`; `oracle/reference_metrics.py`: where the shared keys are joined
- `src/core/parse.ts`: `Ev`, `talentsOf`, `toEvent`; `src/core/shared.ts`: `buildShared`
- `src/wcl/compare.ts`: `itemLevel`, `compare`; `src/wcl/facts.ts`: the `combatantinfo` branch
- `src/history.ts`: `HISTORY_SCHEMA`, `migrate`
- `scripts/testlog.ts`: `combatant`; `scripts/make-test-logs.ts`: the `basic` log; `scripts/history.test.ts`

## Changes

- `COMBATANT_INFO` after the talents: `(0,0,0,0),[(itemID,itemLevel,(…),(…),(…)),…],[auras],…`. The gear group has 19 entries, `(0,0,…)` for
  an empty slot. An entry's inner groups can hold numbers, such as `(803,1643,0)`.
- New shared pull key `item_level`: the mean over worn slots, without position 3 (shirt), position 18 (tabard) and empty slots, rounded to 0.1.
  Null when the log has no gear. Python first (roadmap D3), then TS. It is the same rule as `compare.ts`'s `itemLevel`.
- `toFacts` puts the kill's `gear` on its `COMBATANT_INFO`, so both sides use the one core function; `itemLevel` in `compare.ts` goes.
- `compare`'s `item_level` row takes the pull's own value.
- Bump `HISTORY_SCHEMA` by one. The migration sets null on every older pull, in any build.
- `combatant` in `testlog.ts` can write gear, and one test log uses it. Regenerate the logs, oracle files and golden records.
- The value shows only in the comparison card, not here.

## Verify (agent)

1. Both cores agree: `npm run oracle -- --strict` (needs `fixtures/`) — no difference, and the output has `item_level`.
2. The rule holds: `npx vitest run --root . src/core --reporter=verbose` — passes, with cases for: shirt, tabard and empty slots left out; an
   enchanted item; no gear group giving null.
3. Old pulls load: `npx vitest run --root . scripts/history.test.ts --reporter=verbose` — passes, with a case where a pull of the previous
   schema gets null, for each spec.
4. The real log gives the known value: the pulls of `fixtures/merged-raid.txt` read 59.5 for the Deep Sub player, whose name is in the file
   names under `fixtures/`.
5. Pages do not change: `git diff --stat test-logs/golden` against the base — only `.records.json` files, and no `.html` except that of the log that
   gained gear, if its bytes changed.
6. `npm run typecheck`, `npm run lint` and `npm test` — all pass.
7. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (human)

none

## As built

- The shared rule is `itemLevel` in the new `src/core/gear.ts`. Kill levels are now rounded to 0.1 before the median, as the pull's own is.

## Verification log

2026-12-25 PASS (opus), 1 gap fixed
