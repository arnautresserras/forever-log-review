---
id: T06
title: Rows and notes as ruled
status: done
size: M
depends_on: [T05]
verifier: default
---

# T06 — Rows and notes as ruled

## Outcome

Enhancement and Beast Mastery comparisons show the approved rows, and each approved gap gives its INFO or WATCH.

## Context files

- `src/wcl/compare.ts`: `CompareRules`, `compare`, `tierOf`
- `src/specs/enhancement/rules.json`, `src/specs/beast-mastery/rules.json`, `src/specs/deep-sub/rules.json`: `compare`
- `scripts/wcl-compare.test.ts`: `rows`, `notes`, `extras`; `scripts/icons.test.ts`: the comparison case
- `scripts/fetch-icons.ts`: `EXTRA`

## Changes

- `CompareRules` gets `hidden: string[]`: casts that never get a casts-per-minute row (D8). Deep Sub's is empty.
  - Enhancement: Maelstrom Ready!, Totemic Call, Totemic Recall, Call of the Elements.
  - Beast Mastery: Auto Shot.
- Both specs, `consumables`: Restore Mana, Mana rune, Frenzy Potion, Potion of Beast Slaying, Healing Potion, Major Healthstone, First Aid, Goblin Sapper
  Charge, Dense Dynamite, EZ-Thro Thorium Grenade, Powerful Anti-Venom, Behemoth Bone.
- Both specs, `slots`: Frenzy Potion as Deep Sub's; Mana rune (icon Demonic Rune) counts Demonic Rune and Dark Rune; Racial also counts Berserking. Deep Sub's
  Racial does not change.
- `items`, before those there now: Enhancement gets Rage of the Farseer; Beast Mastery gets Bestial Wrath, Rapid Fire and Intimidation.
- `steps`, `[info, watch]` behind the median:

  | Enhancement row | INFO, WATCH | Beast Mastery row | INFO, WATCH |
  |---|---|---|---|
  | `stormstrike_use` | 0.05, 0.15 | `auto_shot_gap_per_min` | 5, 10 |
  | `maelstrom_mean_hold_s` | 0.5, 1.5 | `serpent_sting_uptime` | 7, 15 |
  | `flame_shock_uptime` | 10, 20 | `bestial_wrath_hold_s` | 10, 20 |
  | `shock_idle_per_min` | 5, 10 | `rapid_fire_hold_s` | 10, 20 |
  | extra `stormstrike_longest_hold_s` | 5, 12 | `hawk_idle_per_min` | 7, 14 |
  | extra `windfury_longest_gap_s` | 10, 30 | extra `pet_idle_per_min` | 2, 5 |
  | casts Fire Nova | 1.5, 3 | extra `aimed_idle_per_min` | 7, 14 |
  | | | casts Aimed Shot | 1.5, 3 |

- `cast_at_all`: Enhancement Magma Totem, Beast Mastery Multi-Shot.
- `used_at_all`, both: Restore Mana, Mana rune, Goblin Sapper Charge, Frenzy Potion.
- `EXTRA` gets EZ-Thro Thorium Grenade, 1269330. Then `npm run icons`, and commit `src/icons/` and `src/icons.json`.

## Verify (agent)

1. Rows and notes are right: `npx vitest run --root . scripts/wcl-compare.test.ts --reporter=verbose` — passes, with cases for: a hidden cast that has no
   row although both sides cast it; Demonic and Dark Rune in one row; Berserking under Racial; every score item and judged extra of all three specs having
   steps; an extra exactly at its INFO and just under it; Magma Totem or Multi-Shot never cast giving a WATCH.
2. Every compared name has an icon: `npx vitest run --root . scripts/icons.test.ts --reporter=verbose` — passes.
3. The rules files hold the ruling: a read of `compare` in both — equal to the lists and the table above.
4. No spell is named outside the rules: a read of the diff of `src/wcl/` — no spell name in it.
5. Real pulls give the approved notes: `npm run wcl-gaps -- <log> <player> <pull>`, with the log in `fixtures/` and the player from the name of its
   `.oracle.json`. Every answer is cached, so it ends with `0 points spent`. Notes, in any order:
   - `SPEC=enhancement`, `merged-raid.txt`, pull 1: WATCH `shock_idle_per_min`, Fire Nova, Magma Totem; INFO `stormstrike_use`.
   - `SPEC=beast-mastery`, `split-raid.txt`, pull 3: WATCH Aimed Shot, Multi-Shot; INFO `bestial_wrath_hold_s`, `hawk_idle_per_min`, Frenzy Potion.
6. Nothing else changed: `npm run typecheck`, `npm run lint` and `npm test` — all pass, and `git status --short test-logs` prints nothing.
7. No private data: `git ls-files fixtures .env.local` — prints nothing, and the diff holds no real player name or report code.

## Verify (human)

- none

## As built

- `EXTRA` also gets Berserking, 20554: every cast of a slot needs an icon.
- `npm run icons` also brought new art for Fire Nova, which changes the Enhancement goldens. The committed icon was kept.

## Verification log

- 2026-12-27 BLOCKED (default): criterion 5, `fixtures/` and `.env.local` are only on Arnau's PC. The other six pass
- 2026-12-27 criterion 5 passed: Arnau ran it on his PC
