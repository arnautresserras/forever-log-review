# 015 Player comparison — log

History for this plan. Agents add to it; nobody reads it to do a task.

## Found while working

- (planning, open) A Subtlety rogue's talents on WCL include node 105708, and the 14 December log has it too, but
  `rules/classes/rogue.json` starts Assassination at 105709. Those points are not counted, so a build near a tie could be named
  wrongly. Not this plan's to fix.

- (T01, fixed in T09) A 200 answer with an unexpected null inside `data` throws a plain `TypeError`, not a `WclError`. The login task's
  failure states must cover it.

- (T02, checked) WCL gives a cast without a target, such as Sprint, the player's current target, and leaves out other units' deaths.
  Neither changed a compared value on the 23 December log and report: 10 pulls of 7 bosses, with adds and two-boss fights.
- (T02, fixed) `rules/encounters/barrow-deeps.json` keyed the two-boss fight by its guide name, "Ravus and Darlissa". The log calls it
  "Torment of the Sayaad", ID 3485, so its `bosses` never applied and a pull was measured on one of the two. On one 23 December wipe that
  was the one the player never hit: 0% uptimes and 0 boss DPS. Now keyed by 3485: WCL and the log agree on all four pulls.
- (T02, fixed) On Well of Sorrow the aura Power Overwhelming (1293537) makes every ability cost 0 energy, so "Energy capped" was a false
  FIX there (Arnau, confirmed in the 23 December log: up 155 of 194 s, 126 of 152 casts free, none on any other boss). The encounter's
  rules now name it in `free_cast_auras`. Its time is left out of `energy_capped_s`, and of the time the percentage is taken over
  (Arnau): 70.7% became 4.9%, on both the log and WCL. Pulls saved before history schema 7 keep the old number until their log is dropped again.
- (T02, open) The other metrics do not know free casts: `energy_wasted` still counts them, and so would Beast Mastery's affordable time,
  which reads mana.
- (T03, fixed in T09) Onyxia is 251084 on WCL and has another ID in the combat log, so its rankings need the ID mapped, and `toFacts` gives the
  WCL one. Added to the after-gate list.
- (T04, moved to T07) `compare` in `rules.json` lacks Greater Frenzy Potion, Superior Frenzy Potion and Ez-Thro Dynamite, so they show as casts per
  minute. Raised at the gate.
- (T04, open) The kills' median Rupture uptime is below 90% on all six gate pulls, so the "Low bleed uptime" FIX would fire for most of them.
  The threshold is not this plan's. Raised at the gate.
- (T04, moved to T05) Arnau wants a lower Rupture line in "Low bleed uptime", and a Death Mark hold at 4 CP judged less harshly than one at 5. Of the 27
  gate kills, 19 are under 90% Rupture uptime and 9 under 85%; 20 hold Death Mark 3 s or more at 4+ CP and 8 at 5 CP. Both change the
  spec's rules, not this comparison: moved to T05.
- (T05, won't fix) Importing a schema 7 Deep Sub record without `pull.death_mark_waits` throws a plain `TypeError`, not `bad-record`. It takes a
  hand-damaged file, nothing is stored, and an import checks no other key of the pull but `cast_ids`.
- (T08, won't fix) Two tabs of the app logging in at the same moment: the first answer ends the other tab's login as a wrong `state`. Trying
  again works.
- (T11, won't fix) A compared pull reopened in the same tab without its timeline shows the kill's chart without a legend: the legend is
  drawn with the pull's own timeline.

## Changes

- 2026-12-25 (T11): the two charts were to pick their tick labels each on its own. Arnau asked for the same labels on both.

- 2026-12-25 (T05): criterion 4 said no "other spec's file changed". Every stored record carries the schema number, so the bump to 8 changes that
  line in the other specs' `.records.json` files.
- 2026-12-25 (after T04): D6 was a versioned IndexedDB store keyed by pull key, and D7 also stored and exported names and ranks. The API terms
  bar stored copies, so comparisons stay in memory. D1 gained the build-time client ID.
- 2026-12-24 (T04 gate): gaps were to add a line to the finding that covers them, or show as a WATCH among the findings, under the name "Top
  players". Arnau ruled for a card of their own, INFO by default, named "Best similar kills" (D8, D9).

- 2026-12-24 (T02): a swing was to get empty `powerTypes`, on the belief that WCL gives a swing no energy. Its melee `cast` event has it,
  and capped energy equals the log's on all 14 pulls. T03 no longer needs a casts-only measure.
