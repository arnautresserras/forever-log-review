---
id: T01
title: Boss units: several, or none named like the encounter
status: done
size: M
depends_on: []
---

# T01 — Boss units: several, or none named like the encounter

## Outcome

Uptimes, boss damage and raid rank cover every boss unit of an encounter, and an encounter with no unit
of its name is measured on the creature the raid damaged most.

## Context files

- `oracle/reference_metrics.py`: `RULES`, `boss`, the aura, Deadly and raid-damage loops.
- `src/core/pull.ts` (`bossGuid`), `src/specs/deep-sub/report.ts` (`PullCtx.boss`).
- `src/specs/deep-sub/auras.ts`, `damage.ts`, `timeline.ts`: every use of `boss`.
- `src/specs/deep-sub/rules.ts` (`EncounterRules`), `src/rules.ts`, `scripts/rules.ts`: the loaders.
- `rules/encounters/barrow-deeps.json`.
- `scripts/testlog.ts`, `scripts/make-test-logs.ts`, `scripts/test-logs.test.ts`, `scripts/timeline-check.ts`.

## Changes

- `EncounterRules` gains optional `bosses: string[]`. Names default to `[encounter name]` (D1).
- Oracle first, then TS: boss units are the first GUID seen as a destination for each name. If none is
  found, the one `Creature-` or `Vehicle-` GUID with the most damage taken from raid-rank event kinds;
  the first seen wins a tie. If there is none either, the set is empty and nothing crashes.
- `core/pull.ts`: replace `bossGuid` with `bossGuids(events, enc, names): Set<string>`.
  `PullCtx.boss` becomes `bosses: Set<string>`. `src/core/` stays free of spec imports.
- Auras (D2): an aura is up from its first holder's APPLIED to its last holder's REMOVED. With a single
  boss unit, a repeated APPLIED restarts the interval as today. When one boss unit dies while another
  lives, its auras end at its `UNIT_DIED`.
- Deadly (D2): stacks are kept per boss unit, and the value at any time is the highest. A drop is
  removed and re-applied on the same unit, with its cause read from the swings on that unit.
- `buildTimelines` follows the same union for `auras` and the same maximum for `deadly`, so the
  invariants in `timeline-check.ts` hold.
- `barrow-deeps.json`: add encounter 3489, "Khalith the Dreadspinner", with `bosses` "Khalith the
  Dreadspinner" and "Broodweaver Arrax", and empty `abilities`.
- `make-test-logs.ts`: scenario `council`, encounter 9001 "Testcouncil" with units Testann and Testbob.
  It has no rules, so it exercises the fallback: Testbob takes the most damage and carries the bleeds.
  Scenario `two-bosses`, encounter 3489, with a bleed moving from Khalith to Arrax with an overlap.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. `npm run test-logs`, then `FIXTURE=$F14 npm run oracle -- --strict` and
   `FIXTURE=$F17 npm run oracle -- --strict`: both exit 0, with 0 mismatches and 0 timeline failures.
3. `test-logs/council.oracle.json` exists, its Garrote uptime is above 0 and its `boss_dps_alive` is
   above 0.
4. A unit test asserts that in `two-bosses` the bleed's uptime equals the union of both intervals, not
   their sum.
5. `python -I oracle/diff_oracle.py` on `$F14`'s oracle output before and after: 0 changed, 0 added.
6. The same diff on `$F17` changes only Khalith pulls 4–7. Pull 7 reads `uptime_pct.Hemorrhage` 98.8
   and `boss_dps_alive` 533.5; pull 6 reads `raid_rank.rank` 4.
7. `grep -rn "bossGuid\b" src`: no hits.

## Verify (human)

None.

## As built

- `bossGuids(events, names)` takes no `enc`: the names are all it needs.
- `src/specs/deep-sub/boss-auras.ts` holds the aura pairing and Deadly stacks that `auras.ts` and
  `timeline.ts` share.

## Verification log

- 2026-12-22 task-verifier: PASS against 59e90fc, all 7 agent criteria. After it, a Deadly drop with two
  bosses up was added to `two-bosses` and its test, because the verifier found it untested. Criteria 1
  and 2 were then re-run by the implementer and pass; 216 tests.
