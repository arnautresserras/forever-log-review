---
id: T01
title: Convert the Enhancement sim log
status: done
size: M
depends_on: []
verifier: default
---

# T01 — Convert the Enhancement sim log

## Outcome

`npm run test-logs` turns `test-logs/sim/enhancement-baseline.csv` into the combat log
`test-logs/enhancement/sim-enhancement.txt`, and Deep Sub's logs stay byte-identical.

## Context files

- `scripts/convert-sim.ts`: whole file
- `scripts/testlog.ts`: `Power`, `adv`, `energize`, `aura`
- `scripts/make-test-logs.ts`: the WoWSims block at the end
- `scripts/convert-sim.test.ts`
- `test-logs/sim/enhancement-baseline.csv`: grep for a line shape; never read it whole (525 KB)

## Changes

- `convertSim` takes a profile per sim file: its spell and item tables, player name, power type, and the self auras to
  write. Deep Sub's profile keeps today's behaviour. Enhancement's player is `Testshaman-Realm-EU`.
- Output for the Enhancement file goes to `test-logs/enhancement/` (D4).
- Spells, named as the raid logs name the same ID. Casts: 17364 Stormstrike, 15208 Lightning Bolt, 10414 Earth Shock,
  10448 Flame Shock, 408345 Fire Nova, 425336 Rage of the Farseer, 20572 Blood Fury, 10587 Magma Totem, 10614 Windfury
  Totem, 10497 Mana Spring Totem. Procs: 439440 Windfury Weapon, 10610 Windfury Totem, 20007 Holy Strength.
- No raid log names 10442 (a totem cast before the pull), 350025 (a proc) or items 9449 and 12662. Look their names up on
  Wowhead by ID, and mark them in the table as not confirmed by a log. Item 13965 keeps Deep Sub's mapping.
- The same ID can be both a cast and its effect. A `Casting` line with `Tag: 1` (10587, 408345) is a totem pulse or an
  effect, not a cast. 10414 at 0 cost is a cast.
- Totem casts also write `SPELL_SUMMON` with the caster as source and the totem as target. Add `summon` to `testlog.ts`.
- Mana is power type 0. `Power` gains a maximum, because mana's is 5020, not 100. Write current mana before the cost on
  casts, and current mana on swings. Regen lines (`OtherID: 2`) and health lines change state or are skipped; they write
  nothing.
- Self auras written as `SPELL_AURA_APPLIED`, `_APPLIED_DOSE`, `_REMOVED_DOSE` and `_REMOVED` on the player: 408505
  Maelstrom Weapon, 408501 Maelstrom Ready!, 16257 Flurry, 1238931 Improved Stormstrike. Other self auras stay skipped.
- An unknown ID or line shape still throws with its line number.

## Verify (agent)

1. The logs regenerate: `npm run test-logs` — exits 0 and `test-logs/enhancement/sim-enhancement.txt` exists.
2. Deep Sub's logs did not move: `git status --short test-logs` — nothing listed outside `test-logs/enhancement/`.
3. The converted log holds what the sim did: `npx vitest run --root . scripts/convert-sim.test.ts` — passes, with cases on
   `sim-enhancement.txt` asserting 19 Stormstrike, 14 Lightning Bolt, 11 Earth Shock, 7 Flame Shock, 8 Fire Nova and 3
   Magma Totem casts, 14 applications of Maelstrom Ready!, a Windfury Totem summon before `ENCOUNTER_START`, and the
   first Stormstrike's cost of 122 mana with a maximum of 5020.
4. Bad input fails loudly: the same file has a case where the Enhancement profile meets an unknown spell ID and throws
   with the line number.
5. Nothing else broke: `npm test`, `npm run typecheck` and `npm run lint` — all exit 0.

## Verify (human)

- None.

## As built

- Started from `35bd719`; before the change `npm run test-logs` failed on the Enhancement file, as plan.md says.
- Item 12662 is confirmed: the raid logs name its spell, 16666 Demonic Rune. Not confirmed: 10442, 350025 (Frostbolt) and
  item 9449 (13494 Haste).
- The Demonic Rune's hit on the player is skipped with the health lines, though the game logs it.
- Mana and its costs are rounded: the game logs whole numbers. Totem casts have no target, as in the raid logs.
- A sim file with no profile in `make-test-logs.ts` throws.

## Verification log

- 2026-12-23 PASS (session model), 0 gaps fixed
