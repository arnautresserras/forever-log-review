---
id: T03
title: Boss time in the metrics, history schema 5
status: done
size: M
depends_on: [T02]
---

# T03 — Boss time in the metrics, history schema 5

## Outcome

Time spent on an encounter's listed adds is left out of uptimes, Deadly stacks, Death Mark waits,
possible casts and energy capping, and every pull stores that time. Old stored nights still load, with
unchanged numbers.

## Context files

- `oracle/reference_metrics.py`: `overlap`, `capped`, `dm_waits`, the report dict.
- `src/core/pull.ts` (`Segment`, `overlap`), `src/specs/deep-sub/report.ts`, `auras.ts`, `casts.ts`,
  `cp.ts`, `resources.ts`.
- `src/specs/deep-sub/timeline.ts` (`Timeline`, `buildTimelines`, `readyWindows`), `src/timeline.ts`
  (`capped`), `scripts/timeline-check.ts`.
- `src/specs/deep-sub/rules.ts`, `rules.json` (`deadly`), `rules/encounters/barrow-deeps.json`.
- `src/history.ts`, `scripts/history.test.ts`: the schema, `migrate`, `isTimeline` and the key pins.
- `scripts/make-test-logs.ts`, `CLAUDE.md`.

## Changes

Definitions, in the oracle first (D3, D4, D12):

- `EncounterRules` gains optional `adds: string[]`. An add window opens at the player's `SWING_DAMAGE`,
  `SWING_MISSED` or `SPELL_CAST_SUCCESS` on a unit with a listed name, and closes at the next one on a
  boss unit, or at the pull's end. Hits on other units neither open nor close it.
- Boss segments = alive segments minus add windows. With no window, use the alive values themselves, so
  floats stay identical.
- Uptimes, `deadly.avg_stacks` and `deadly.pct_at_5`: clipped to boss segments, divided by boss time.
- `possible`: from boss time. New `casts_on_boss`: casts per `cooldowns_s` spell made on boss time.
- Death Mark waits: `wait_s` and `ready_4cp_s` count only boss time; the `death_mark_wait_min_s` test
  uses the new `wait_s`; `casts_while_ready` and `rupture_while_ready` use only casts on boss time.
  `cp_when_ready` does not change.
- `energy_capped_s`: subtract the part of each capped interval inside an add window.
- New `Pull` keys: `boss_s` (0.1 s), `add_segments` (like `alive_segments`), `add_units` (names in
  first-hit order), `casts_on_boss`, `crippling_only` (boolean). The last is true when the player's
  `SPELL_AURA_APPLIED` of `deadly.crippling_aura` hits a boss unit and none of `deadly.aura` does (D6).
  `rules.json` `deadly` gains `"crippling_aura": "Crippling Poison"`.
- `Timeline` gains `adds: [number, number][]`, rounded like the rest. `readyWindows` clips `held` and
  filters `between` by it. `src/timeline.ts` clips `capped`. `timeline-check.ts` compares on boss time.
- `HISTORY_SCHEMA = 5`. `migrate` sets, below 5: `boss_s` = `alive_s`, `add_segments` and `add_units`
  empty, `casts_on_boss` from `casts` for the spells in `possible`, `crippling_only` false, and
  `timeline.adds` empty when a timeline exists. The schema-2 step still applies.
- `barrow-deeps.json` 3486: `adds` = Fire Totem, Wind Totem, Earth Totem, Water Totem, Crushing Waters
  (the bubble that traps a player).
- `make-test-logs.ts`: scenario `add-swap`, encounter 3486: a bleed on the boss, a totem window during a
  Death Mark wait, Crippling only.
- Tests: migration from 4 (numbers unchanged), a v4 file importing, and the new `Pull` key pins.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. `npm run test-logs`, then `npm run oracle -- --strict` with `FIXTURE=$F14` and with `FIXTURE=$F17`:
   both exit 0, with 0 timeline failures.
3. `python -I oracle/diff_oracle.py` on `$F14` before and after: 0 changed; only the five new keys are
   added.
4. `$F17` pull 3 (the Tangleclaw kill): `boss_s` 176.0; `uptime_pct` Garrote 80.8, Rupture 58.2,
   Hemorrhage 90.1; `possible` Death Mark 18; `casts_on_boss` Death Mark 12, Shank 15;
   `energy_capped_s` 2.3; two waits with `ready_4cp_s` of 3 or more.
5. `$F17`: `crippling_only` is true on pulls 4–7 and false on every other pull.
6. `grep -n "HISTORY_SCHEMA = 5" src/history.ts`: one hit.
7. `npx vitest run --root . scripts/history.test.ts --reporter=verbose`: lists the migration-from-4 and
   v4-import cases as passed.
8. `npm run bench`: exits 0.

## Verify (human)

None.

## As built

- `ReadyWindow` gains `wait`, the wait on boss time. The timeline's wait label and tooltip show it.
- A pull with no boss time at all reports 0% uptimes and 0 Deadly stacks.
- `scripts/boss-time.test.ts` tests the `add-swap` numbers.

## Verification log

- 2026-12-22 task-verifier: PASS against 4027605, all 8 agent criteria. It noted that the score, findings
  and card still compare all casts, or alive time, with boss-time values until T04.
