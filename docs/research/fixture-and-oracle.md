# Fixture log and oracle — observed facts

Fixture: `fixtures/WoWCombatLog-121426_211114.txt` (gitignored). Oracle:
`oracle/reference_metrics.py`. All facts observed 2026-12-15 on Arnau's Windows PC.

| Fact | Confidence |
|---|---|
| Fixture is 36,501,585 bytes, 124,460 lines, UTF-8 | verified |
| `COMBAT_LOG_VERSION` header appears **15 times** in the one file (reloads/relogs), not just on line 1 | verified |
| First header: `COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18` | verified |
| 14 `ENCOUNTER_START` / 14 `ENCOUNTER_END`, 12 `SPELL_RESURRECT`, 218 `UNIT_DIED`, 140 `COMBATANT_INFO` | verified |
| Most common events: SPELL_CAST_SUCCESS 17,996; SPELL_DAMAGE 13,595; SWING_DAMAGE_LANDED 13,581; SWING_DAMAGE 13,486; SPELL_AURA_APPLIED 11,481 | verified |
| `python -I oracle/reference_metrics.py <fixture> "Karg-Threepeaks-PvP-EU"` runs in 2.3 s wall and writes ~47 KB JSON | verified |
| Oracle output matches every value in HANDOFF.md §6, including 63 Death Mark waits / 35 with Rupture while ready | verified |

## Oracle gaps (fixed in M1)

| Gap | Evidence | Confidence |
|---|---|---|
| Metric 11 (raid rank by boss damage, pets folded) is not implemented | No such key in the script | verified |
| Avoidable hits are counted for the player only, not compared across the raid | `avoid` counts only `r[5] == ME` | verified |
| `AVOIDABLE` includes `Rime Slam`, which HANDOFF.md §5 calls the tank hit | Constant in script | verified |
| Death recap ignores creature melee (`SWING_DAMAGE`), so a melee killing blow is missing | `taken` filled from SPELL_* only | verified |
| CP rebuild starts at 0 at `ENCOUNTER_START`; rebuilt CP equals CP spent on 260/271 finishers. All 11 misses are the pull's first Rupture, rebuilt 2 short | Self-check script run on fixture | verified |
| Cause of the 11 misses is CP gained before `ENCOUNTER_START`: Premeditation is cast 1.3–8.9 s before the pull in 13 of 14 pulls | Scratch script, 2026-12-15 | verified |
| Carrying CP across the whole log, reset to 0 on any finisher and on the player's `UNIT_DIED`, matches 271/271 finishers (197/197 inside encounters). Without the death reset, 1 miss remains (pull 10, stale CP from the previous wipe) | Scratch script, 2026-12-15 | verified |
| Chillhowl = encounter 3491, instance 3052. Creature abilities hitting players, by spell ID: Blizzard 1311628, Stalagmite Upheaval 1302989 and 1305105, Rime Slam 1302623, Snowlder Toss 1302846, Furious Smash 1304936, Snowdrift 1305338 | Scratch script, 2026-12-15 | verified |
| `COMBATANT_INFO`: 10 lines right after each `ENCOUNTER_START`, none outside encounters. `RANGE_DAMAGE` (991) and `DAMAGE_SHIELD` (741) occur besides SPELL/SWING damage | Scratch script, 2026-12-15 | verified |

The CP self-check: walk the player's events; on `SPELL_ENERGIZE` with powerType 4 add the
amount (cap 5); on a `SPELL_CAST_SUCCESS` whose power types are `3|4`, compare the running CP
with the CP element of powerCost (field 25), then reset to 0. Finishers seen in the fixture:
Rupture 135, Death Mark 123, Eviscerate 7, Kidney Shot 5, Slice and Dice 1 (some are outside
encounters).
