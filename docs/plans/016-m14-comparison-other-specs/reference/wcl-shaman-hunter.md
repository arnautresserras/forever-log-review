# Warcraft Logs data for Enhancement and Beast Mastery — measured facts

Measured on 2026-12-26 with live calls, on the guild's 14 and 23 December reports and three ranked Enhancement kills.

## Rankings

- Names: `className: "Shaman", specName: "Enhancement"` and `className: "Hunter", specName: "BeastMastery"`. `"Beast Mastery"` with a space
  answers `Invalid class and spec specified.`
- Kills within 15% of a guild kill's length, in the top 2,000 (rank of the fifth):

| Boss | Length | Enhancement | Beast Mastery |
|---|---|---|---|
| 3491 Chillhowl | 139 s | 570 (238) | 1,011 (75) |
| 3486 Elder Tangleclaw | 233 s | 149 (326) | 366 (112) |
| 3484 Amethrax | 191 s | 311 (203) | 665 (20) |
| 3489 Khalith | 246 s | 88 (267) | 298 (229) |

## Events of one player (`sourceID`, `dataType: All`)

- Every spell `cast` seen had the player's own mana: `classResources: [{ type: 0, amount, max, cost? }]`, no `cost` when free. Melee casts too, but for
  one melee cast without resources.
- The events of the player's pets, hawks and totems come with the player's: pet swings (`cast` and `damage` of ability 1), Claw, Bite, Frenzy, and
  a pet's `death`. `masterData.actors` gives them `petOwner`.
- Totems, hawks and pets are all actors of type `Pet`, subtype `Pet`. In the combat log only a real pet has a `Pet-` GUID; a hawk is
  `Creature-…-264850-…`. In three local logs every `SPELL_SUMMON` of a `Pet-` unit was `Call Pet` or `Revive Pet`.
- `summon` events: the totem spells, `Totemic Call`, and for a hawk `Summon Hawk` (1293248 or 1312637; the cast is 1293527).
- Maelstrom comes as in the log: 408505 for the stacks, 408501 for "Maelstrom Ready!", which is also a `cast`.
- `combatantinfo.auras` lists the buffs up at the pull: `{ source, ability, stacks, icon, name }`, `source` being the caster. It lists passive talents too, some
  with the name of the buff they give: `Improved Stormstrike` 1223031 (the buff is 1238931), `Maelstrom Weapon` 408498 (the stacks are 408505).
  It never listed Lightning Shield (11 kills): one from before the pull shows only as `removebuffstack`, `applybuffstack` or `removebuff`.

## Raid-wide events

- Windfury procs (10610) land on other raid members, so the player's events hold few of them (14–20 of 98–134). `filterExpression: "ability.id = 10610"`
  without `sourceID` gives all, for 2 points a kill. On the nine Enhancement pulls paired correctly on 14 December, the count of `damage` events equals
  the log's `windfury.procs`.
- Hunter's Mark: `filterExpression: "ability.id = 14325"`. Filtering by the name `Hunter's Mark` finds nothing: names carry the rank.
  With `dataType: Debuffs, hostilityType: Enemies`, the name filter also gave nothing.
- A mark from before the pull has no `applydebuff`: its first event is a `removedebuff` or `refreshdebuff`. One up all pull and never refreshed has none.

## Checking against the log

- The 14 December report has all 14 pulls of that night's log. The hunter is Beast Mastery in all, the shaman Enhancement in 1–8, 13 and 14.
- Pulls 4 and 14 are 165.1 s and 164.7 s long: pair pulls by length **in order**, as `wcl-check` does, or 14 pairs with 4's fight.
- The one pet death of the night (pull 12, 186.6 s) is at the same time in both.
