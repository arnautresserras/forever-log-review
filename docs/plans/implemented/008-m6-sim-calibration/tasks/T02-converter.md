---
id: T02
title: WoWSims converter and the sample sim log
status: done
size: M
depends_on: [T01]
---

# T02 — WoWSims converter and the sample sim log

## Outcome

`npm run test-logs` converts `test-logs/sim/deep-sub-baseline.csv` (the Downloads sample for now)
into `test-logs/sim-deep-sub.txt`. The oracle and the TS core read it unchanged, and CI compares the
two like any other synthetic log.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D5, Current state (the sim's line shapes), Risks.
- `C:\Users\Arnau\Downloads\wowsims-log.csv`: the sample to copy in.
- `scripts/testlog.ts`: the line builders to reuse (`header`, `encounterStart`, power blocks, units).
- `scripts/make-test-logs.ts`: where the conversion is called from.
- `scripts/test-logs.test.ts`: the CI comparison (player `Testrogue-Realm-EU`).
- `src/core/parse.ts`: which fields and events the parser requires.
- `oracle/reference_metrics.py`: how the boss, raid members (`COMBATANT_INFO`), finishers (power
  types `3|4`) and CP energizes are read.

## Changes

- Copy the sample to `test-logs/sim/deep-sub-baseline.csv`. It has no player names.
- New `scripts/convert-sim.ts`, exporting `convertSim(csv: string): string`:
  - A table maps each sim spell ID to `{name, kind: 'cast' | 'proc'}`. Names are the fixture's for the
    same ID; 1325758 is "Death Mark". The sample's `cast` IDs are 11275, 11290, 1325758, 1329549,
    14183, 14185, 14278, 16511, 1857 and 20572. Its `proc` IDs include 10610, 11337, 11354 and 13897.
    Classify the rest from their lines.
  - Lines become events as follows:
    - `Casting` of a `cast` → `SPELL_CAST_SUCCESS`. Its power block carries the energy before the
      cost and the cost, and for a finisher, types `3|4` with the CP spent from the `Spent N combo
      points` line.
    - `Gained N combo points` → `SPELL_ENERGIZE` with power type 4, the overflow coming from `5 --> 5`.
    - `Gained N energy from {SpellID}` → `SPELL_ENERGIZE` with power type 3.
    - `Gained … from {OtherID: 5}` (regen) → no line; it updates the running energy only.
    - Target aura gained, faded and refreshed → `SPELL_AURA_APPLIED`, `REMOVED` and `REFRESH`;
      `stacks: a --> b` → `APPLIED_DOSE` or `REMOVED_DOSE`.
    - Hit, crit and tick lines → `SPELL_DAMAGE` or `SPELL_PERIODIC_DAMAGE`; `OtherID: 3` →
      `SWING_DAMAGE`.
    - Miss, dodge and glance lines → the matching `_MISSED` or `_DAMAGE` events.
  - Known noise is skipped: `[DEBUG]`, `Dynamic stat change`, `Pausing rotation`, `No available
    actions`, `Queueing up`, and the player's own aura lines. Any other line shape, or a spell ID
    missing from the table, throws an error naming the line number.
  - Times: `MM:SS:mmm` (negative before the pull) becomes seconds from `ENCOUNTER_START` at 0.
    `COMBATANT_INFO` and the header come before the first line, and `ENCOUNTER_END` (success) comes
    at the last line. The encounter ID (for example 90001, "Sim target") is absent from
    `rules/encounters/`.
- `scripts/make-test-logs.ts` converts every `test-logs/sim/*.csv` to `test-logs/sim-<name>.txt`
  (`sim-deep-sub.txt` for this one).
- New `scripts/convert-sim.test.ts`: an unknown spell ID and an unknown line shape both throw with the
  line number; a three-line csv converts to the expected event kinds.
- Run `npm run test-logs`, then `npm run oracle`, and commit `test-logs/sim-deep-sub.txt` and its
  `.oracle.json`.

## Verify (agent)

1. `npm run test-logs && git status --porcelain test-logs` shows no change after the commit: the
   conversion is deterministic.
2. `npm run oracle -- --strict` exits 0.
3. `node -e "const p=require('./test-logs/sim-deep-sub.oracle.json').pulls[0];console.log(p.casts['Death Mark'],p.casts.Rupture,p.casts.Garrote,p.casts.Shank,p.first_death_mark_s,JSON.stringify(p.cp_check.matched===p.cp_check.total),p.raid_rank.of)"`
   prints `16 8 7 17 2 true 1`.
4. `node -e "const p=require('./test-logs/sim-deep-sub.oracle.json').pulls[0];console.log(Object.values(p.uptime_pct).every(u=>u>0))"`
   prints `true`.
5. `npx vitest run --root . scripts/convert-sim.test.ts scripts/test-logs.test.ts` passes, and the
   verbose list includes `sim-deep-sub.txt`.
6. `grep -oE "[A-Z][a-z]+-[A-Za-z]+-EU" test-logs/sim-deep-sub.txt | sort -u` prints only
   `Testrogue-Realm-EU`.
7. `npm run typecheck && npm run lint && npm test` exits 0.

## Verify (human)

None.

## As built

- `COMBATANT_INFO` follows `ENCOUNTER_START` at 0, not the header: the oracle and the core read raid members inside the pull.
- Also skipped: `Dynamic dep`, `Major cooldown used`, swing `delayed by`, the empty last line, and `Tag: -1` auras (raid
  debuffs with no caster, such as Faerie Fire 9907). Energy refunds (`OtherID: 8`) update the running energy only, like regen.
- The sim's item uses become `cast`s of the spell the fixture logs: ItemID 7676 → 9512 "Restore Energy", 13965 →
  1318944 "Blackhand's Breadth". 13976 and 14156 take the names of the fixture's other ranks (Initiative, Ruthlessness).
- `testlog.ts` gained an encounter argument, `spellMissed`, a miss type, an energize power block and the refresh and
  removed-dose aura kinds. Damage amounts are rounded to integers, as the game logs them.

## Verification log

- 2026-12-17 task-verifier vs 35b57a4: BLOCKED on criterion 6 only. Its regex needs three hyphenated parts before `-EU`,
  so it can never print `Testrogue-Realm-EU`; `[A-Z][a-z]+-[A-Za-z]+-EU` prints only that name. Criteria 1–5 and 7 PASS.
  Arnau had the regex corrected and the task marked done.
