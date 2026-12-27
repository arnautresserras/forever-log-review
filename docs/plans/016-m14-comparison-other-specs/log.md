# 016 Player comparison for Enhancement and Beast Mastery — log

History for this plan. Agents add to it; nobody reads it to do a task.

## Found while working

- `WCL_REPORT` in `.env.local` is the 23 December report, while `wcl-check` reads the 14 December log by default: with both defaults no pull matches.
  Set `WCL_REPORT` to the 14 December report, as T02 and T03 need (T01, moved to T02).
- On a kill from Warcraft Logs, shock idle leaves out the time to the first cast or swing (0–2.6 s per minute on the 14 December pulls), so the kills
  look slightly better than the pull on that row. T05's threshold for it should allow for that (T02, moved to T05).
- Warcraft Logs answered once that a report has no fight N, for a fight it has; the same request worked a minute later (T02, won't fix).
- A passive talent listed at the pull is told from the buff of the same name only by that buff's events. In a kill where Improved Stormstrike never
  procs, its uptime would read 100% instead of 0%; not seen in the 11 cached kills (T02, won't fix).
- On a hunter kill from Warcraft Logs, the rows that need mana leave out the time to the first cast, so the kills look slightly better than the pull:
  up to 2 s per minute of hawk slot idle, up to 5.1 s on a hold, up to 3.3 points of Serpent Sting on the 24 pulls checked (T03, moved to T05).
- An owned unit that no spell summons in the fight reads as a real pet, even a hawk whose summon is missing; not seen in the 24 pulls checked (T03, won't fix).
- Enhancement's mana at the end can read below 0% (down to -2.9% on 2 of 28 kills; the combat log does it too): the log lists a spell's base cost, not the
  lower one paid. Showing at least 0% was accepted at the gate (T05, moved to T07).
- "EZ-Thro Thorium Grenade" has no icon in `icons.json`: run `npm run icons` when it becomes a consumable (T05, moved to T06).
- Blizzard has redrawn `spell_fire_sealoffire`, Fire Nova's icon. The next `npm run icons` brings it again and changes the three Enhancement goldens, which
  hash the icons: either keep the old file or accept it as an intended change (T06, won't fix).
- Casts per minute leave out casts made on adds, so a pull whose only Magma Totem or Multi-Shot fell on adds shows 0 and gets the WATCH for never casting
  it, if most kills cast it on the boss. Read in the code, not seen on a pull (T06, open).

## Changes

- 2026-12-26: D6 also names the casts that summon a real pet, `pet_summons`: `facts.ts` needs them and may not name a spec's spells (T03).
- 2026-12-27: gate ruled. D8, D9 and D10 added, "After the gate" replaced by T06, T07 and T08. "Haste", "Analyzing Weaknesses", "Rapid Regeneration" and
  "Skysight" get no row of their own kind: nobody has said what they are (T05).
- 2026-12-27: the risk "many kills dropped" is gone: 58 kills in 13 comparisons, none dropped (T05).
