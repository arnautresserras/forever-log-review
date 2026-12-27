# Handoff: Deep Sub log reviewer (new project) — grill-me brief

> **How to start:** put this file and `reference_metrics.py` in an empty repo folder, then tell Claude Code:
> `/grill-me new project — read HANDOFF.md and reference_metrics.py first, then grill me on the open questions at the end.`

## 1. Goal

A static web app on GitHub Pages. I drop my `WoWCombatLog.txt` onto it and get a per-pull review of my **Subtlety (Deep Sub) Rogue** play in **WoW Forever**. The review is a list of concrete rotation and survival mistakes ("Death Mark was ready for 14 s while you cast Rupture"), not a damage meter.

Why: Warcraft Logs shows the raw data but has no Forever-specific rules. WoWAnalyzer doesn't cover Forever. In-game addons can't read the combat log under Forever's addon rules (secondary source, unverified). I want a repeatable weekly check that tells me whether my fixes are working.

User: just me (Arnau, Horde Orc rogue "Karg-Threepeaks-PvP-EU"). Maybe guildmates later.

## 2. Decisions already made (don't reopen unless something blocks them)

| Decision | Choice | Why it matters |
|---|---|---|
| Hosting | GitHub Pages, static, no backend | Free; logs never leave the browser (they contain other players' names). |
| Parsing | In the browser, streamed in a Web Worker | Logs are 30–40 MB / ~125k lines. A Python prototype parses one in ~3 s. |
| Input | Raw `WoWCombatLog*.txt` with **Advanced Combat Logging on** | Energy and combo points exist only in the advanced fields. Detect when it's missing and say so. |
| Scope v1 | One spec (Deep Sub Rogue), all encounters in the file, wipes included | Wipes are where the practice happens. |
| Correctness oracle | `reference_metrics.py` output on my log must match the app | Already validated by hand in a chat analysis session. |

## 3. Game and spec facts (WoW Forever, client build 1.60.1)

Forever is a Classic-era (level 60) re-release with reworked classes. Deep Sub never uses Slice and Dice or Eviscerate.

Ability facts (from ConquestCapped / Icy Veins Forever guides, Dec 2026):
- **Death Mark**: finisher, 25 energy, **10 s cooldown**, lasts 6 s. Stores a share of your damage (48% at 4 CP, 60% at 5 CP; bleeds count double), then detonates. Wasted if the target dies within 6 s.
- **Shank**: 5 energy, refunds 25, **10 s cooldown**, +2 CP (Boot Knife). Use at ≤3 CP.
- **Ghostly Strike**: 40 energy, **20 s cooldown**, 1 CP, enables Garrote out of stealth.
- **Garrote**: 30 energy, +2 CP (Initiative), ~27 s.
- **Rupture**: 25 energy, ~22 s.
- **Hemorrhage**: 30 energy, 1 CP, debuff makes bleeds deal +40%.
- **Premeditation**: free, 2 CP, **2 min cooldown**.
- Energy cap 100 (110 with talent), ~10/s regen, Thistle Tea = "Restore Energy" (spell 9512) refills 100.

Priority (Deep Sub, single target), top first:
1. Garrote via Ghostly Strike when Garrote is about to expire.
2. **Death Mark at 4+ CP whenever off cooldown, even if Rupture is due.**
3. Rupture at 4+ CP when missing or about to expire.
4. Shank on cooldown (at ≤3 CP).
5. Premeditation on cooldown (at ≤3 CP).
6. Hemorrhage as filler.

Opener (guide): Premeditation → (Frenzy potion) → Ghostly Strike → Garrote → **Death Mark** → Shank → Hemorrhage → Rupture. Racial and trinket just before the first Death Mark.

Poisons: Instant on main hand, Deadly on off-hand by default. The guide says to swap if Deadly stacks keep falling off.

Rules may change with Forever patches, so keep them in one rules config, not scattered through the code.

## 4. Combat log format (worked out from a real 1.60.1 log)

- Line = `MM/DD/YYYY HH:MM:SS.ffff␣␣EVENT,field,field,...`. Two spaces before the event name. Fields are CSV with quoted names (`"Karg-Threepeaks-PvP-EU"`), and names can contain non-ASCII (`Kora-Naköa`).
- Header: `COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18`.
- Base fields: `[0]event [1]srcGUID [2]srcName [3]srcFlags [4]srcRaidFlags [5]dstGUID [6]dstName [7]dstFlags [8]dstRaidFlags`, and for SPELL_*: `[9]spellId [10]spellName [11]school`.
- **Advanced block**, 19 fields, starts at index 12 for SPELL_* and index 9 for SWING_*:
  `infoGUID, ownerGUID, curHP, maxHP, AP, SP, armor, absorb, ?, ?, powerType, curPower, maxPower, powerCost, x, y, uiMapID, facing, level`
  - Which unit the block describes: **caster** on `SPELL_CAST_SUCCESS` and `SWING_DAMAGE`; **target** on `SPELL_DAMAGE`, `SPELL_PERIODIC_DAMAGE` and `SWING_DAMAGE_LANDED`.
  - Multiple power types are pipe-joined: on a finisher, `powerType=3|4, curPower=100|5, maxPower=100|5, powerCost=25|5`. Type 3 = energy, type 4 = combo points. **The CP cost element = combo points spent.** Builders only show `3`.
- Damage amount = first field after the advanced block (index 31 for SPELL damage, 28 for SWING_DAMAGE). Count `SWING_DAMAGE` only, never also `SWING_DAMAGE_LANDED`, which duplicates it.
- `SPELL_ENERGIZE` ends with `amount, overEnergize, powerType, maxPower`. Combo-point gains are powerType 4, with the source spell named (Hemorrhage, Boot Knife, Initiative, Ruthlessness, Premeditation…). **overEnergize > 0 = wasted CP / energy.**
- Aura stacks: `SPELL_AURA_APPLIED_DOSE` has the stack count as its last field.
- Encounters: `ENCOUNTER_START,id,"Name",difficulty,size,instanceId` / `ENCOUNTER_END,id,"Name",difficulty,size,success(0/1),durationMs`. The boss GUID = first unit whose name equals the encounter name.
- One file can hold several runs, because Forever logs the whole time Advanced Combat Logging is on (Gebe's raid log also held a Scholomance run). `ENCOUNTER_START`'s size is 5 in dungeons and 10 in Barrow Deeps. The review keeps only raid pulls the player is in and lists the rest as left out (plan 009 D1).
- Deaths: `UNIT_DIED` (dst). Res: `SPELL_RESURRECT` (dst). Battle-rezzes happen mid-pull, so alive time is a list of segments.
- `COMBATANT_INFO` appears at each encounter start (stats, talents, gear, aura list). The aura IDs haven't been mapped yet, so don't rely on them for consumable checks.
- Known gaps: no off-hand flag on swings in this client (can't tell which hand a proc came from), and no combo-point field on builders (rebuild CP from energize and spend events).
- Pets: map pet → owner via the advanced block's `ownerGUID` on the pet's own `SWING_DAMAGE` / `SPELL_CAST_SUCCESS`.

## 5. Metrics for v1 (all implemented in `reference_metrics.py`)

Per pull, for the selected player. Two terms are used throughout:

- **Boss units.** An encounter's rules may list `bosses`, the names of its boss units; without it, the encounter's own name is used. The first unit seen with each name is a boss unit. If no unit has a listed name, the boss is the creature that took the most raid damage. "The boss" below means any boss unit.
- **Add time and boss time.** An encounter's rules may list `adds`, units the raid kills as a team call. Add time runs from the player's first swing or cast on a listed add to the next one on a boss unit, or to the pull's end; a moment `t` is add time if `start ≤ t < end`. Boss time is alive time minus add time, so without adds the two are equal. Each pull reports `boss_s`, `add_segments: [[start_s, end_s], …]` (relative to pull start, not clipped to alive time) and `add_units` (names, first hit first). Boss time is used for uptimes, Deadly stacks, Death Mark waits, possible casts, energy capping and the score. Boss DPS, lateness, wasted CP, the opener and raid rank keep the whole pull, so the cost of adds stays visible there.

1. **Alive segments** (`alive_segments: [[start_s, end_s], …]`, relative to pull start; a rez's segment starts at the player's first `SPELL_CAST_SUCCESS` after it; Reincarnation has no event, so a `SPELL_CAST_SUCCESS` of the player's own while dead, with no `SPELL_RESURRECT` since the death, starts a segment at that cast; a Feign Death, a `UNIT_DIED` whose last field is `1`, closes a segment and the player's next cast opens one, but it is never a death in any metric), the encounter ID as written in `ENCOUNTER_START` (`encounter_id`, a string), first death time (`died_at_s`), and every death of the player in the pull: `deaths: [{at_s, killing_blow, recap: [{dt, ability, spell_id, amount}]}]`. The recap is the hostile damage (as in metric 10) taken in the 6 s up to the death, in time order: `SPELL_DAMAGE` and `SPELL_PERIODIC_DAMAGE` (amount at index 31) and melee `SWING_DAMAGE` (ability `Melee`, `spell_id` null, amount at index 28). `dt` = event time − death, so ≤ 0; `killing_blow` = the last recap entry without `dt`, null if the recap is empty.
2. **Boss DPS while alive** and damage share by ability, summed over the boss units. `RANGE_DAMAGE` (Auto Shot) counts; pets do not.
3. **Uptime on boss** (% of boss time): Garrote, Rupture, Hemorrhage debuff, Death Mark, Deadly Poison. An aura is up while at least one boss unit has it. A boss unit's auras end when it dies, unless it is the last one. Garrote below 90% or Rupture below 85% is a FIX.
4. **Cooldown use**: casts vs. possible (`casts_on_boss`, the casts outside add time, against `possible`, which counts boss time only; `casts` still counts every cast), and per-cast lateness (gap between casts minus cooldown, within one life) for Death Mark, Shank and Ghostly Strike. Lateness for Ghostly Strike is informational only, because refreshing Garrote late is fine (see §7). `cast_ids` counts the same casts by spell name, then spell ID (ascending), so a lower rank shows by its ID: the fixture's Death Mark is 1316709 (rank 1), the top rank is 1325758. The `low-rank` FIX finding ("Cast below top rank") counts casts whose ID is not in `rules.json` `top_rank` for a name listed there; `top_rank` lists every spell the sim baseline casts, at the sim's ID. A pull stored before `cast_ids` existed (`null`) is not checked.
5. **Death Mark waits** (the key check): every time Death Mark was ready ≥1.5 s before being cast, report the wait, the rebuilt CP at the ready moment, and what was cast meanwhile. The wait, its seconds at 4+ CP and the casts listed count boss time only. Flag "Rupture cast while Death Mark was ready". Each wait also reports `ready_4cp_s`: the seconds between the ready moment and the cast during which rebuilt CP was ≥4 (`death_mark_ready_cp` in `rules.json`), starting from the CP at ready and walking the later CP points in log order. `ready_5cp_s` counts the seconds at 5 CP (`cp_cap`) the same way. A wait with 3 s or more at 5 CP is a FIX; any other with 2 s or more at 4+ CP is a WATCH, because waiting at 4 CP for a 5 CP Death Mark is often the fight's flow. A pull saved before history schema 8 without a timeline has `ready_5cp_s` null, so its holds show as WATCH. CP is rebuilt across the whole log, not per pull: +amount on the player's powerType-4 `SPELL_ENERGIZE` (cap 5), reset to 0 on any finisher (`SPELL_CAST_SUCCESS` with power types `3|4`) and on the player's `UNIT_DIED`; each pull starts with the carried value (pre-pull Premeditation). Each pull also reports `cp_check: {matched, total, misses}`, comparing the rebuilt CP with the CP the finisher's powerCost says it spent.
6. **Finisher CP spent** (Death Mark, Rupture). Bleed context at each Death Mark: were Garrote, Rupture and Hemorrhage all up?
7. **First Death Mark time** (opener check; the guide target is ≈4 s).
8. **Resources**: time energy-capped (consecutive samples ≥ max, less any add time and free casts between them), wasted energy, wasted CP by source spell. An encounter's rules may list `free_cast_auras`, auras by spell ID that make every ability of the player free, such as Power Overwhelming on Well of Sorrow. `free_casts_s` is the boss time one is on the player, whoever applied it, and energy-capped % is taken over boss time without it.
9. **Deadly Poison**: average stacks and % time at 5 stacks over boss time, taking the highest stack on any boss unit at each moment, and drops per boss unit with cause (`movement` if the longest gap between the player's swings on it in the 12 s before the drop is >4 s, else `in_melee`). `crippling_only` is true when the player's Crippling Poison was applied to a boss unit in the pull and Deadly Poison never was.
10. **Avoidable damage**: hit counts per encounter ability, compared across raid members. Abilities come from `rules/encounters/<instance>.json`, keyed by encounter ID, or by the encounter's name while no log has shown the ID; the ID is looked up first. Under `abilities` each spell ID has a name and a tag: `avoidable`, `tank` or `unavoidable`. Under `guide` a spell name has a tag and the guide page it comes from; it applies only to a spell whose ID is not in `abilities`. A spell in neither is unclassified, not avoidable. The "Unclassified abilities" panel lists every spell whose ID is not in `abilities`, with the guide's tag in its snippet. Raid members of a pull are the player GUIDs of its `COMBATANT_INFO` lines. Each pull reports `avoidable_hits: {<ability name>: {me, raid_median, raid_max}}`, counting hostile `SPELL_DAMAGE` and `SPELL_PERIODIC_DAMAGE` events (each tick counts) on members for spells tagged `avoidable` for that encounter; median (float) and max are over all members including zeros, spell IDs sharing a name merge into one key, and a key appears only if some member was hit. A hostile hit comes from a `Creature-` or `Vehicle-` unit, or from the nil GUID `0000000000000000`, which ground effects such as Unstable Amethyst use. The `avoidable-hits` WATCH fires when `me` is at least 2 above `raid_median` (`over_median` in `rules.json`). Chillhowl: Stalagmite Upheaval (two IDs), Furious Smash, Snowdrift, Blizzard, Snowlder Toss are avoidable; Rime Slam is tagged `tank`. A `tank` ability is one aimed at the boss's current target, or a frontal the tank should face away from the raid, such as Crystal Breaker or Flame Breath. Each pull also reports `tank_hits: [{at_s, ability, spell_id, tank_alive}]`, one entry per hostile `SPELL_DAMAGE` or `SPELL_PERIODIC_DAMAGE` on the player from a spell tagged `tank` for that encounter, in log order, `at_s` relative to pull start. The log has no role field, so tanks are inferred: walking the pull in log order, a tank hit on a raid member other than the player adds that member to the tank set, and the set is frozen at the first `UNIT_DIED` of any member in it, so whoever the boss turns to next is not a tank. A tank is alive at a moment if its last `UNIT_DIED` or `SPELL_RESURRECT` before it, in log order, is not a `UNIT_DIED`. `tank_alive` is `true` if any tank in the pull's final set is alive at the hit, `false` if all are dead, `null` if the set is empty.
11. **Raid rank**: each pull reports `raid_rank: {rank, of}`, the player's place among the pull's raid members (as in metric 10) by total damage to all boss units over the whole pull, not alive time, so dying costs rank. Rank 1 is highest, ties share the better rank, `of` = number of members. Counted events: `SPELL_DAMAGE`, `SPELL_PERIODIC_DAMAGE`, `RANGE_DAMAGE`, `DAMAGE_SHIELD` (amount at index 31) and `SWING_DAMAGE` (index 28), never `SWING_DAMAGE_LANDED`. Pets and guardians are folded into owners: any non-player source whose `SWING_DAMAGE` or `SPELL_CAST_SUCCESS` in the pull carries a raid member as `ownerGUID` counts for that member.
12. **Pull score** (M6; computed in TS by `src/specs/score.ts` from the item values in `src/specs/deep-sub/score.ts`, not by the oracle, and never stored): 0–100, capped, from four groups of 25 points, each split equally between its items. **Uptimes:** Garrote, Rupture, Hemorrhage and Death Mark `uptime_pct`, and Deadly `pct_at_5`; on a `crippling_only` pull Deadly is left out and the other four share its points. **Cooldowns:** `casts_on_boss` ÷ possible for Death Mark and Shank. **DM timing:** Σ`ready_4cp_s` per boss minute, Ruptures while Death Mark ready per boss minute, and `first_death_mark_s`. **Waste:** energy-capped % of boss time without free casts, and Σ`cp_wasted` per alive minute. Each item earns `of × clamp((v − zero) / (baseline − zero), 0, 1)`, where `baseline` is the sim's value and `zero` a per-item point, both in `rules.json` `score`; the same formula serves higher- and lower-is-better items. A pull with less than `min_alive_s` of boss time has no score. The night score is the mean of the scored pulls, weighted by boss time.

### Enhancement metrics

Computed by `oracle/specs/enhancement.py`, with the constants in `src/specs/enhancement/rules.json`. Metrics 1–4, 10 and 11 above are shared. A pull in another build reports the shared keys only (plan 013 D3); a pull with no talents in the log counts as Enhancement. Times are seconds from pull start, and durations count boss time only.

- **Stormstrike holds** (`stormstrike_holds: [{ready_s, held_s}]`): one per pair of casts in one life; ready = previous cast + 8 s.
- **Maelstrom holds** (`maelstrom_holds: [{from_s, held_s, used}]`): from Maelstrom Ready! (408501, 5 stacks) applied to removed. `used` = Lightning Bolt was cast within 0.3 s of the removal. One still up at the pull's end closes there, `used` false.
- **Shocks** (`shocks: {casts, possible}`): Earth, Flame and Frost Shock share a 6 s cooldown. Casts on adds are left out, as in `casts_on_boss`.
- **Idle shock time** (`shock_idle_s: {"10", "20", "30", "40"}`): time with the shock ready and mana at or above that %. A shock or a Fire Nova uses the slot for 6 s. Mana is the last known value, even from before the pull: a cast's current mana minus its cost, or a swing's.
- **Windfury Totem** (`windfury: {procs, longest_gap_s}`): hits and misses of spell 10610 by any raid member. The pull's start and end count as gap ends.
- **Totems** (`totems: [{at_s, spell}]`): the player's `SPELL_SUMMON`s, Totemic Call included, plus the last one of each spell in the 120 s before the pull (negative `at_s`) unless Totemic Recall followed.
- **Mana** (`mana: {min_pct, end_pct}`): from the samples inside the pull; null without any.
- **Self buffs** (`self_uptime_pct`): Flurry, Improved Stormstrike and Lightning Shield, tracked across the whole log. A buff removed before it was ever applied was up when the log began.

**Score and findings.** The score uses metric 12's formula, with four groups of one item each, 25 points: Stormstrike `casts_on_boss` ÷ possible, mean Maelstrom hold, Flame Shock uptime, and idle shock time at 30%+ mana per boss minute. A pull where Maelstrom never got ready leaves that group out, and the other three share its points. FIX: Stormstrike held 10 s or more, Maelstrom held 8 s or more, and Flame Shock uptime below 70%. WATCH: the shock idle 15 s or more per boss minute at 30%+ mana, and a Windfury Totem gap of 60 s or more. The deaths, avoidable and tank hits, casts vs possible, low rank and add time findings are the shared ones. The fire totem, mana and self buffs are shown and never judged. The limits live in `rules.json`.

### Beast Mastery metrics

Computed by `oracle/specs/beast_mastery.py`, with the constants in `src/specs/beast-mastery/rules.json`. Metrics 1–4, 10 and 11 above are shared; another build is treated as for Enhancement. Times are seconds from pull start, and durations count boss time only. "Affordable" time is time when the last known mana, the current mana of the player's last cast minus its cost, covers the spell; before the first sample nothing is affordable.

- **Auto Shot gaps** (`auto_shot_gaps: [{from_s, gap_s}]`): each stretch of 4 s or more without an Auto Shot cast in one life, the life's start and end included.
- **Serpent Sting** (`sting: {down_s, down_affordable_s}`): time without the player's sting on any boss unit.
- **Held cooldowns** (`cooldown_holds: {<spell>: [{ready_s, held_s, affordable_s, used}]}`): Bestial Wrath (120 s) and Rapid Fire (180 s), from ready to the next cast. The first is ready at pull start unless a cast before the pull still has it on cooldown. One never used again ends at the pull's end, `used` false. A death or a feign does not end a hold.
- **Hawk slot** (`hawk_idle_s`): affordable time with the 6 s cooldown that Summon Hawk and Arcane Shot share free.
- **Aimed Shot** (`aimed_idle_s: {"75", "310"}`): time with it off its 6 s cooldown and at least that much mana, the costs of rank 1 (19434) and the top rank (20904). The cooldown runs from the end of a cast, so the next cast's own cast time counts as idle. `aimed: {top, low, top_mana}` counts the casts of those two ranks and the mana the top-rank ones cost.
- **Pet** (`pet: {damage_pct, hawk_damage_pct, dps_alive, deaths, idle_gaps}`): the shares are of player, pet and hawk boss damage together, and `dps_alive` is that total per alive second. The hit of Summon Hawk itself is the player's; the hawks' swings are theirs. `deaths: [{at_s, back_s, killing_blow}]`, `back_s` null if no pet came back in the pull. `killing_blow: {source, ability, amount}` is the last hit the pet took at or before its death, null with none; `ability` is "Melee" for a swing, and `source` is null unless a creature dealt it. `idle_gaps: [{from_s, gap_s}]` are stretches of 5 s or more without a swing or cast while the pet is out. Both count only while the hunter is alive. Dismiss Pet ends a pet's time without a death. A pet with no summon in the log was out from the pull's start, unless the pull already had another.
- **Support** (`support: {hunters_mark_pct, trueshot_pct, aspects}`): Hunter's Mark on a boss unit from any raid member; Trueshot Aura and each Aspect that was up are the player's own, tracked across the whole log.
- **Mana** (`mana: {min_pct, end_pct}`), as for Enhancement, and **mana items** (`mana_items: [{at_s, spell}]`): Restore Mana (potions), Dark Rune and Demonic Rune.

**Score and findings.** The score uses metric 12's formula, with four groups of 25 points: Auto Shot gap seconds per boss minute; Serpent Sting uptime, with time down that the mana did not cover left out of the pull's time; the longest affordable hold of Bestial Wrath and of Rapid Fire, sharing one group; and idle hawk slot seconds per boss minute. A cooldown that was never ready leaves its item out. FIX: that Serpent Sting uptime below 80%, Bestial Wrath or Rapid Fire held 20 s or more, and any pet death. WATCH: Auto Shot gaps of 15 s or more per boss minute, the hawk slot idle 30 s or more per boss minute, Aimed Shot idle 40 s or more per boss minute at 310 mana, and a pet gap of 10 s or more. INFO: mana spent on top-rank Aimed Shot. The shared findings are the same as Enhancement's, except that casts vs possible counts Summon Hawk and Arcane Shot together. The DPS and damage shares shown include the pet and the hawks. Mana, mana items, Hunter's Mark, Trueshot Aura and aspects are shown on the timeline and never judged. The limits live in `rules.json`.

## 6. Verification oracle

Fixture: `WoWCombatLog-121426_211114.txt` from my WoW `Logs` folder (14 Chillhowl wipes, The Barrow Deeps, 14 Dec 2026). **Keep it out of git**: put it in `fixtures/` and gitignore it. Generate the oracle with:

```
python3 reference_metrics.py fixtures/WoWCombatLog-121426_211114.txt "Karg-Threepeaks-PvP-EU" > fixtures/oracle.json
```

The app's per-pull numbers must match the oracle (±0.5 for percentages and seconds, exact for counts). Headline values to sanity-check:

| Pull | Dur s | Alive s | Died s | DPS | Garrote % | Rupture % | Hemo % | DM % | DM casts | Shank | 1st DM s | Deadly @5 % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 96.8 | 83.3 | 83.3 | 423.0 | 81.9 | 79.3 | 69.9 | 28.9 | 4 | 5 | 11.4 | 0.0 |
| 2 | 100.0 | 67.8 | 67.8 | 471.4 | 88.8 | 71.1 | 85.0 | 26.5 | 3 | 5 | 12.9 | 23.2 |
| 3 | 156.3 | 113.7 | 113.7 | 538.8 | 95.6 | 88.8 | 81.6 | 26.4 | 5 | 8 | 13.1 | 10.6 |
| 4 | 165.1 | 150.5 | 150.5 | 568.0 | 94.1 | 93.3 | 93.9 | 31.9 | 8 | 12 | 13.4 | 8.0 |
| 5 | 164.0 | 157.2 | 157.2 | 522.7 | 98.0 | 87.0 | 96.2 | 22.9 | 6 | 11 | 13.6 | 47.7 |
| 6 | 157.8 | 157.8 | — | 449.8 | 95.5 | 91.5 | 92.0 | 26.6 | 7 | 11 | 12.8 | 9.1 |
| 7 | 119.2 | 109.0 | 109.0 | 486.7 | 95.9 | 94.6 | 95.5 | 22.4 | 5 | 8 | 10.0 | 11.0 |
| 8 | 105.3 | 105.3 | — | 493.4 | 91.3 | 87.5 | 95.2 | 34.3 | 6 | 7 | 11.1 | 26.0 |
| 9 | 157.0 | 156.8 | 156.8 | 439.7 | 95.9 | 82.3 | 82.4 | 34.5 | 9 | 12 | 13.5 | 10.0 |
| 10 | 208.6 | 196.9 | 196.9 | 516.3 | 98.4 | 97.3 | 94.0 | 28.2 | 10 | 14 | 10.3 | 23.2 |
| 11 | 159.3 | 143.3 | 143.3 | 499.1 | 97.6 | 94.9 | 95.4 | 33.5 | 8 | 11 | 10.5 | 20.8 |
| 12 | 200.3 | 160.0 | 160.0 | 557.6 | 97.4 | 94.9 | 96.9 | 34.6 | 10 | 13 | 12.0 | 44.9 |
| 13 | 195.2 | 150.7 | 150.7 | 511.2 | 97.0 | 96.0 | 97.0 | 27.9 | 7 | 11 | 11.2 | 20.7 |
| 14 | 164.7 | 139.0 | 66.1 | 580.3 | 97.7 | 90.9 | 90.6 | 34.6 | 8 | 10 | 11.6 | 20.1 |

Across all pulls: 63 Death Mark waits, 35 of them with Rupture cast while Death Mark was ready. Pull 14 has a battle-rez (died 66.1 s, later rezzed), which tests the alive-segment logic.

This table is unchanged after M1 (2026-12-15): the oracle fixes added and reshaped keys but moved no headline value.

## 7. Known caveats and judgement calls

The caveats live here, not in the UI. The UI shows only "≤" in front of every possible cast count, so the upper bound stays visible (plan 005 D2).

- "Possible casts" ignores forced movement, so it's an upper bound.
- Ghostly Strike: refreshing Garrote just before it expires is fine, and so is pressing it early to reach 4 CP for Death Mark. Don't flag it as "late" against its 20 s cooldown.
- The guides disagree on some points (Icy Veins: Ghostly Strike on cooldown; ConquestCapped: refresh Garrote on expiry). The rules config should name its source.
- Warcraft Logs percentiles exist only for kills. This app doesn't compute parses.
- The CP rebuild (§5 metric 5) matches the CP spent on 271/271 finishers in the fixture log (197 inside encounters), Ruthlessness procs included. Limit: the check sees CP only at finishers, so the 5-CP cap can mask an error in the middle of a builder sequence.
- The death recap uses the pull's events only: a death less than 6 s after the pull starts shows only the hits since the pull started.
- Add time starts and ends at a hit, so running between targets counts to the one just left: the run to an add is boss time, and the run back is add time.
- Tags under `guide` come from one community site and no log has confirmed them. A spell the log names differently stays unclassified.
- The pull score's baseline is one ~180 s single-target WoWSims run with my gear and talents, not an average, and it is recaptured on each Forever patch. A recapture rescores every stored night, because the score is recomputed.

## 8. Open questions — grill me on these

1. **Stack**: vanilla TS + Vite, or a framework? Charts library, or hand-rolled SVG timeline?
2. **Output shape**: one summary card per pull, a night summary, a per-pull cast timeline with Death Mark windows marked? Which is v1 and which comes later?
3. **Severity**: which findings count as "fix this", and with what thresholds (e.g. Death Mark wait > 3 s)?
4. **Player selection**: auto-detect rogues in the log and offer a picker, or a typed name?
5. **History**: compare raid nights over time (localStorage / IndexedDB), or one log at a time?
6. **Encounter knowledge**: how to maintain per-boss avoidable-ability lists as I progress through Barrow Deeps (8 bosses)?
7. **Other builds or classes later** (Hemo Seal Fate, Combat, guildmates)? It decides how general the rules engine must be.
8. **Repo and deploy**: repo name, GitHub Actions to Pages, how to run the oracle comparison in CI without committing the private log.
9. **Performance budget**: target parse time and memory for a 40 MB log on my PC.

## 9. Out of scope for v1

Warcraft Logs API import, live/in-game analysis, DPS simulation (post-v1, M6 covers sim-backed calibration: a converted WoWSims log sets the rules' baseline and the pull score), healer and tank specs, ranking or percentile estimates.
