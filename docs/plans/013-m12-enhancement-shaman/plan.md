# 013 Enhancement Shaman — Gebe gets a scored review of the pulls played as Enhancement

Links: [ROADMAP](../ROADMAP.md) M12 · built on [012](../implemented/012-m11-spec-split/)

## Goal and done means

- Gebe drops a log on the live site and gets a scored review of the Enhancement pulls.
- A pull in another build shows as a row such as "Restoration · not reviewed", with deaths and avoidable hits, and
  never counts in scores or trends.
- Deep Sub's oracle JSON and pull cards do not change.

## Non-goals

- Findings on the fire totem, mana, cooldown use or self buffs: shown, never judged (Arnau).
- Listing players without a Deep Sub or Enhancement raid pull (Arnau).

## Current state

- 312 tests, typecheck and lint pass at `35bd719`.
- `npm run test-logs` fails: `scripts/convert-sim.ts` knows only Deep Sub's spells.
- Every log directly in `test-logs/` is read as Deep Sub by the golden, oracle and test-log checks.
- Synthetic logs carry no talents in `COMBATANT_INFO`.

## Constraints

- `fixtures/` exists only on Arnau's PC: every task runs there. Never commit Gebe's full name or a real log line.
- Sim facts the thresholds must allow (roadmap D14): Stormstrike gaps up to 12.7 s, Flame Shock up 81%, 43 s without a
  Windfury Totem proc, 0–7% mana from 60 s on.

## Decisions

| # | Decision | Why, instead of | Reversible? |
|---|---|---|---|
| D1 | A stored pull gains `spec` and `build`; history schema 6; old pulls become Deep Sub | Explicit; not guessed from the pull's fields | **No**: stored data, a migration |
| D2 | The build is the talent tree with the most points, per pull, from `COMBATANT_INFO` | Players switch build between pulls; not spells cast, which call any rogue with Garrote Deep Sub | Yes |
| D3 | A pull in another build holds the shared keys only | Nothing to judge it by; not the spec's keys with zeros | Yes until stored |
| D4 | Enhancement's logs live in `test-logs/enhancement/` | The Deep Sub checks skip subfolders; not a name-to-spec table | Yes |
| D5 | Windfury Totem is judged by procs (spell 10610) on any raid member | Totems are dropped before the pull and moved with Totemic Call; not by drops | Yes |
| D6 | Shock time counts only with enough mana, and a Fire Nova uses the slot | The sim skips shocks for Fire Nova at 70–79% mana; not all idle time | Yes |
| D7 | Holds and idle time count boss time only | As Deep Sub (plan 011 D3) | Yes |
| D8 | Limits (Arnau, T04's gate): Stormstrike held ≥ 5 s; Maelstrom held ≥ 5 s; Flame Shock < 70%; shock idle ≥ 15 s per boss minute at ≥ 30% mana; Windfury gap ≥ 60 s. Holds and the gap are judged on the pull's longest | None fires on the sim; Stormstrike at 3 s would, and shock idle at 10 s/min fires on all 20 raid pulls | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [Convert the Enhancement sim log](tasks/T01-convert-sim.md) | M | done | — | no |
| T02 | [Build from talents, per pull](tasks/T02-build.md) | M | done | T01 | no |
| T03 | [Enhancement metrics in the oracle](tasks/T03-oracle-metrics.md) | M | done | T02 | no |
| T04 | [Threshold table and gate](tasks/T04-threshold-gate.md) | S | done | T03 | human (gate) |

## After the gate

The thresholds are set (D8). These tasks still have to be planned. Facts they need:

- Blackhand's Breadth (item 13965) and Lucky Shovelnose Tuft (item 280060, logged as "Lucky Shovelnose Snout") have a
  5 min cooldown each (Wowhead item tooltips).
- Totemic Call moves the standing totems to the shaman, but has a long cast time (Arnau).

Tasks:

- Alive time after Reincarnation, oracle first, then TS: confirmed on Amethrax pull 9; the log has no res event, so a death followed by the player's own
  casts must open a new segment (log.md, T04).
- TS core parity: totem events, mana, the metrics of T03, timeline primitives.
- Findings. FIX: Stormstrike held, Maelstrom held, low Flame Shock uptime. WATCH: shock unused, Windfury Totem gap.
  Plus every shared finding.
- Score: Stormstrike, Maelstrom, Flame Shock, Shocks, 25 points each, against the sim.
- History schema 6 (D1), import checked per spec, other builds kept out of scores and trends. `verifier: opus`.
- Pull card. Top tiles: Stormstrike casts vs possible, mean Maelstrom hold. Rows: totems, mana, Fire Nova count, self
  buffs (Flurry, Improved Stormstrike, Lightning Shield), casts vs possible for Stormstrike, shocks, Fire Nova, Rage of
  the Farseer, Blood Fury and trinkets.
- Timeline: lanes for Stormstrike, Lightning Bolt, Flame Shock, Earth Shock, Fire Nova and Other, with Stormstrike
  holds highlighted; Maelstrom and mana charts; a totem lane with Windfury procs; rows for Flame Shock and the self buffs.
- Night summary: Flame Shock uptime and Stormstrike casts columns; the row for another build, which opens no card.
- App: one picker with class icon and spec name, listing players with a Deep Sub or Enhancement raid pull; neutral
  start page; no "rogue" wording in shared screens.
- Close-out: docs, icons, live check by Gebe.

## Risks to watch

- Another build's name looks wrong on a rogue: the Combat and Assassination ranges are inferred, not confirmed by a log.
  Fix the range in `rules/classes/rogue.json`.

## Open questions

None.
