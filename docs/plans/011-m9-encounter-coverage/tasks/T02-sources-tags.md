---
id: T02
title: Hits without a source, and tags for three bosses
status: done
size: S
depends_on: [T01]
---

# T02 — Hits without a source, and tags for three bosses

## Outcome

Ground effects with no source unit count as avoidable hits and appear in death recaps, and Amethrax,
Elder Tangleclaw and Khalith have their abilities tagged from the 17 December log.

## Context files

- `oracle/reference_metrics.py`: `tank_hits`, `taken` and `avoid`, which test `startswith('Creature')`.
- `src/specs/deep-sub/damage.ts` (`isCreatureSpellHit`), `src/specs/deep-sub/lives.ts`.
- `src/core/unclassified.ts`, `scripts/unclassified.test.ts`.
- `rules/encounters/barrow-deeps.json`, `docs/research/encounter-survey.md` (the spell IDs).
- `scripts/testlog.ts` (`NOBODY`), `scripts/make-test-logs.ts`.

## Changes

- One predicate per language, `hostile`: the source GUID starts with `Creature-` or `Vehicle-`, or is
  `0000000000000000` (D9). Put the TS one in `src/core/pull.ts` and use it in `damage.ts`, `lives.ts`
  and `unclassified.ts`. Melee in the recap uses it too.
- `barrow-deeps.json`, all from the survey (D11 for Crystal Breaker):
  - 3484 Amethrax: 1306262 Unstable Amethyst `avoidable`; 1322304 Crystal Breaker `tank`; 1305867 Geode
    Pulse `unavoidable`.
  - 3486 Elder Tangleclaw: 1302131 Chain Lightning, 1298920 Flame Nova and 1301177 Crushing Waters, all
    `unavoidable`.
  - 3489 Khalith: 1292327 Dreadful Pierce `tank`; 1292328 Ruinous Blight `unavoidable`.
- `make-test-logs.ts`: scenario `ground-effect`, encounter 3484. Unstable Amethyst from `NOBODY` hits the
  rogue three times and the mage once, and the rogue dies within 6 s of the last hit.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. `npm run test-logs`, then `npm run oracle -- --strict` with `FIXTURE=$F14` and with `FIXTURE=$F17`:
   both exit 0.
3. `test-logs/ground-effect.oracle.json`: `avoidable_hits` has Unstable Amethyst with `me` 3, and the
   death's recap lists it.
4. `python -I oracle/diff_oracle.py` on `$F14` before and after: 0 changed.
5. `$F17`'s oracle output, `avoidable_hits["Unstable Amethyst"]` as me / median / max: pull 8 is
   5 / 4.0 / 9, pull 9 is 12 / 2.0 / 12, pull 10 is 13 / 1.0 / 13. Pull 8 has one Crystal Breaker
   `tank_hits` entry at 101.6 s with `tank_alive` true.
6. A unit test asserts that `unclassifiedAbilities` lists an untagged spell from `NOBODY` that hits a
   raid member.
7. `grep -rn "startsWith('Creature" src`: hits only inside `src/core/pull.ts`.

## Verify (human)

None.

## As built

## Verification log

- 2026-12-22 task-verifier: PASS against e969619, all 7 agent criteria. After it, a swing from a
  `Vehicle-` unit was added to `ground-effect`, because the verifier found that source untested.
  Criterion 1 and the oracle on the synthetic logs were then re-run by the implementer and pass.
