---
id: T01
title: Convert the hunter's sim log
status: done
size: M
depends_on: []
verifier: default
---

# T01 — Convert the hunter's sim log

## Outcome

`npm run test-logs` turns `test-logs/sim/bm-baseline.csv` into the combat log
`test-logs/beast-mastery/sim-beast-mastery.txt`, pet and hawks included, and the other logs stay byte-identical.

## Context files

- `scripts/convert-sim.ts`: whole file
- `scripts/testlog.ts`: `Power`, `adv`, `cast`, `damage`, `swing`, `summon`
- `scripts/make-test-logs.ts`: the WoWSims block at the end
- `scripts/convert-sim.test.ts`
- `test-logs/sim/bm-baseline.csv`: grep for a line shape; never read it whole (717 KB)

## Changes

- New profile, player `Testhunter-Realm-EU`, mana, made-up talents with most points in nodes 104960–104976.
- Units: `Player (#1) - Cat` is a `Pet-` GUID; `Hawk 1` and `Hawk 2` are `Creature-` units named `Hawk`. Their swings and
  casts carry the player as owner in the advanced block, as in the raid logs. Each Summon Hawk cast also gets a
  `SPELL_SUMMON`, when the hawk arrives (the sim's `Pet summoned`, 1 s after the cast, as in the raid logs): 1293248 for
  the first hawk, 1312637 for the second.
- Spells, named as the raid logs name them. Player: 75 Auto Shot (the sim's `OtherID: 4`), 20904 and 19434 Aimed Shot,
  13555 and 13551 Serpent Sting, 1293527 Summon Hawk, 14287 Arcane Shot, 14325 Hunter's Mark, 19574 Bestial Wrath, 3045
  Rapid Fire, 20572 Blood Fury, 14322 Aspect of the Hawk, 19879 Track Dragonkin. Pet: 3009 Claw, 17261 Bite, 23110 Dash.
- No raid log has 19434 or 13551; their names come from the other rank. Items 13444 (mana potion) and 20520 (rune) cast
  17531 Restore Mana and 27869 Dark Rune, on Wowhead and in the raid logs. Item 13965 keeps Deep Sub's mapping.
- Auto Shot hits are `RANGE_DAMAGE`; Aimed Shot, Arcane Shot and Summon Hawk hits are `SPELL_DAMAGE`.
- A cast with a cast time writes `SPELL_CAST_SUCCESS` when it ends (`Casting` time plus `Cast Time`, when that is
  above 0; `Effective Time` is at least the GCD), not when it starts. One that would end after the run is not written: the last
  Auto Shot and the last 20904.
- Self auras written: 6150 Quick Shots, 3045, 20572, 14322. 19574 is written on the pet, with the player as source.
- Skipped: the pet's focus and stat lines, the Cat's `Pet summoned`, 19615 and 23110 auras, `OtherID: 20`, 460230, 1223755, 1263100, 19596,
  consumable auras, and the rune's hit on the player.
- An unknown ID or line shape, on a pet line too, still throws with its line number.
- Commit the CSV with this task.

## Verify (agent)

1. The logs regenerate: `npm run test-logs` — exits 0 and `test-logs/beast-mastery/sim-beast-mastery.txt` exists.
2. The other logs did not move: `git status --short test-logs` — lists only `test-logs/beast-mastery/` and
   `test-logs/sim/bm-baseline.csv`, or nothing once committed.
3. The converted log holds what the sim did: `npx vitest run --root . scripts/convert-sim.test.ts` — passes, with cases
   asserting 71 Auto Shot, 8 and 14 Aimed Shot (20904, 19434), 9 and 3 Serpent Sting (13555, 13551), 14 Summon Hawk, 6
   Arcane Shot, 2 Bestial Wrath, 1 Rapid Fire, 90 Claw and 7 Bite casts, two mana potions and two runes.
4. Pet damage can be credited: the same file asserts that every Cat and Hawk swing names the player as owner.
5. Bad input fails loudly: the same file has a case where an unknown spell ID on a pet line throws with the line number.
6. Nothing else broke: `npm test`, `npm run typecheck` and `npm run lint` — all exit 0.

## Verify (human)

- None.

## As built

## Verification log

- 2026-12-24 PASS (opus), 0 gaps fixed
