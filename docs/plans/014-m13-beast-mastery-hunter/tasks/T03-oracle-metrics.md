---
id: T03
title: Hunter metrics in the oracle
status: done
size: M
depends_on: [T01, T02]
verifier: default
---

# T03 — Hunter metrics in the oracle

## Outcome

`python -I oracle/reference_metrics.py <log> <player> beast-mastery` reports every hunter metric, and shared keys only for a
pull in another build.

## Context files

- `oracle/reference_metrics.py`
- `oracle/shared.py`: `Pull`, `overlap`, `raid_damage`, `pull_keys`, `CLASSES`
- `oracle/specs/enhancement.py`: whole file, the pattern to follow
- `oracle/specs/test_enhancement.py`: its helpers
- `src/specs/enhancement/rules.json`: the keys above `findings`
- `docs/HANDOFF.md`: §5, "Enhancement metrics"

## Changes

- New `rules/classes/hunter.json`: Beast Mastery 104960–104976, Survival 104981–104996, Marksmanship 105002–105013. The
  edges are inferred. Other nodes, such as 110870, stay in no range.
- New `src/specs/beast-mastery/rules.json` with only what the oracle reads. Cooldowns: Bestial Wrath 120, Rapid Fire 180,
  Blood Fury 120, Summon Hawk 6, Arcane Shot 6, Aimed Shot 6. `uptime_auras`: Serpent Sting. Mana costs: Bestial Wrath
  206, Rapid Fire 100, Serpent Sting 230, Summon Hawk and Arcane Shot 189, Aimed Shot 310 (top rank) and 75 (rank 1).
  No findings or score: the gate comes first.
- `aura_spans` and `mana_samples` move from `enhancement.py` to `shared.py`, unchanged.
- New `oracle/specs/beast_mastery.py`, registered as `beast-mastery`. Times are seconds from pull start; durations count
  boss time only. "Affordable" means the last known mana covers the cost (D3).
  - `auto_shot_gaps`: `[{from_s, gap_s}]`, each stretch of 4 s or more without an Auto Shot cast in one life, the life's
    start and end included.
  - `sting`: `{down_s, down_affordable_s}`, boss time without the player's Serpent Sting on a boss unit.
  - `cooldown_holds`: per spell, for Bestial Wrath and Rapid Fire, `[{ready_s, held_s, affordable_s, used}]`. The first is
    ready at pull start, unless a cast before the pull still has it on cooldown. One never used again ends at the pull's
    end, `used` false. A death or a feign does not end a hold; its time is simply not boss time.
  - `hawk_idle_s`: affordable time with the shared Summon Hawk and Arcane Shot slot free (D4).
  - `aimed_idle_s`: `{"75": s, "310": s}`, time with Aimed Shot ready and that much mana.
  - `aimed`: `{top, low, top_mana}`, casts by rank and the mana the top-rank ones cost.
  - `pet`: `{damage_pct, hawk_damage_pct, dps_alive, deaths, idle_gaps}`. The percentages are of player, pet and hawk boss
    damage together, and `dps_alive` is that total per alive second. `deaths` is `[{at_s, back_s}]`, `back_s` null if it
    did not return. `idle_gaps` is `[{from_s, gap_s}]`, 5 s or more without a pet swing or cast while it lives. Deaths and
    gaps count only while the hunter is alive (D10).
  - `support`: `{hunters_mark_pct, trueshot_pct, aspects}`. Hunter's Mark is on a boss unit from any raid member; the
    others are the player's own auras.
  - `mana`: `{min_pct, end_pct}`, and `mana_items`: `[{at_s, spell}]` for the potion and rune spells named in the rules
    (Restore Mana, and those T01 mapped).
- `HANDOFF.md` §5: define these in a short "Beast Mastery metrics" subsection.

## Verify (agent)

1. The sim's numbers come out: run the oracle on `test-logs/beast-mastery/sim-beast-mastery.txt` for `Testhunter-Realm-EU`
   — no `auto_shot_gaps`, no pet deaths, 8 top and 14 low Aimed Shots with `top_mana` 2480, four `mana_items`, and Bestial
   Wrath holds of 5.2 and 13.9 s ±0.3, the second with `affordable_s` below its `held_s`.
2. Mana gates idle time: in that output, `aimed_idle_s["310"]` is not above `aimed_idle_s["75"]`.
3. Feigns are not deaths on a real log: for the hunter on `fixtures/WoWCombatLog-121426_211114.txt` (the player whose lines
   cast `"Bestial Wrath"`; keep the name out of the report) — 14 pulls, 8 `deaths` in total, `pet` in every pull.
4. Another build is not judged: for the player in that log with the most `"Raptor Strike"` casts, no pull has `cooldown_holds`
   and every pull has `deaths`.
5. Edge cases hold: `python -I oracle/specs/test_beast_mastery.py` (new) — exits 0, with asserts for a pull with no Auto
   Shot, no mana samples, no pet, a pet that dies and returns, a pet that dies while the hunter is feigned, Bestial Wrath
   cast before the pull, and Bestial Wrath held without the mana for it.
6. The other specs did not move: `python -I oracle/specs/test_enhancement.py` and `npm run oracle -- --strict` — both exit 0.

## Verify (human)

- None.

## As built

- `Pull` in `shared.py` also keeps `boss_aura_spans`, which `sting` needs; no reported number changed.
- Dismiss Pet ends the pet's time without a death: the hunter dismisses it before most wipes.
- The hunter's own auras that were up when the log began are found by the first event of the whole log, on top of
  `aura_spans`, which misses them in the pulls before their first removal.

## Verification log

- 2026-12-24 PASS (default model), 1 gap fixed
