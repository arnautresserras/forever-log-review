---
id: T03
title: Shared metrics into the core
status: done
size: M
depends_on: [T01]
verifier: default
---

# T03 — Shared metrics into the core

## Outcome

`src/core/` computes every shared pull key, and the Deep Sub report only adds its own.

## Context files

- `src/specs/deep-sub/`: `report.ts`, `lives.ts`, `damage.ts`, `casts.ts`, `auras.ts`, `boss-auras.ts`, `num.ts`,
  `cp.ts`, `resources.ts`, and `rules.ts` (`SpecRules`, `EncounterRules`, `tagOf`)
- `src/core/pull.ts`

## Changes

- Move to `src/core/`: `num.ts` with its test, `lives.ts`, `damage.ts` (with `tankMetrics`), the generic part of
  `casts.ts`, the `BossAuras` class, and `EncounterRules`, `encounterRules`, `tagOf`, `abilityLookup`.
- `src/core/` gains a `SharedRules` type with only what shared metrics read (`pulls`, `cooldowns_s`, `uptime_auras`,
  `death_recap_s`); `SpecRules` extends it.
- `src/core/` gains a function that builds the shared context and the `SharedPull` keys of one encounter:
  `pull`, `encounter`, `encounter_id`, `kill`, `duration_s`, `alive_s`, `alive_segments`, `boss_s`, `add_segments`,
  `add_units`, `died_at_s`, `deaths`, `tank_hits`, `boss_dps_alive`, `damage_share`, `uptime_pct`, `casts`,
  `casts_on_boss`, `cast_ids`, `possible`, `lateness_s`, `avoidable_hits`, `raid_rank`.
- Deep Sub keeps `cpSpent`, `finisher_cp`, `first_death_mark_s`, `death_mark_bleed_ctx`, `deadly`, `crippling_only`, the CP
  walk and the resources. Its `Pull` is `SharedPull` plus those keys, still one flat object (D2).
- `auraMetrics` splits: `uptime_pct` is shared; Deadly stacks and the bleed context are Deep Sub's.
- `detectRogues` in `src/core/parse.ts` becomes `detectPlayers`; behaviour unchanged.
- Existing tests change only their import paths and that name.

## Verify (agent)

1. Pages, records and tests are unchanged: `npm test` — exits 0.
2. No golden file was edited: `git status --short test-logs` — prints nothing.
3. The oracle agrees on the fixture and all test logs: `npm run oracle -- --strict` — exits 0, every line `mismatches 0`.
4. The core imports nothing from specs or the UI: `grep -rnE "from '[.][.]/" src/core` — no hits.
5. The core knows no Deep Sub spell: `grep -rnE "Death Mark|Rupture|Garrote|Deadly|Crippling" src/core --include=*.ts --exclude=*.test.ts`
   — no hits.
6. Types and lint hold: `npm run typecheck && npm run lint` — exits 0.
7. The time budget holds: `npm run bench` — exits 0.

## Verify (human)

none

## As built

- `buildShared` in `src/core/shared.ts` returns the context and the `SharedPull` keys; a cast carries its log event
  (`ev`), from which Deep Sub reads `cpSpent`. `DeadlyStacks` now lives in Deep Sub's `auras.ts`.
- Key order inside a pull changed: shared keys come first. The goldens sort keys and the oracle compares by key.

## Verification log

- 2026-12-23 PASS (session model), 0 gaps fixed
