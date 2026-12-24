# 015 Player comparison — log

History for this plan. Agents add to it; nobody reads it to do a task.

## Found while working

- (planning, open) A Subtlety rogue's talents on WCL include node 105708, and the 14 December log has it too, but
  `rules/classes/rogue.json` starts Assassination at 105709. Those points are not counted, so a build near a tie could be named
  wrongly. Not this plan's to fix.

- (T01, open) A 200 answer with an unexpected null inside `data` throws a plain `TypeError`, not a `WclError`. The login task's
  failure states must cover it.

- (T02, open) A cast without a target, such as Sprint, has none in the combat log, but WCL gives it the player's current target. On a
  fight with listed adds that could open or close add time early. Chillhowl has no adds, so T02's check cannot show it.
- (T02, open) WCL's events for one player leave out other units' deaths, so on a fight with several bosses an aura on a dead boss
  ends only if WCL sends its removal. Not seen: the check's fights have one boss.

## Changes

- 2026-12-24 (T02): a swing was to get empty `powerTypes`, on the belief that WCL gives a swing no energy. Its melee `cast` event has it,
  and capped energy equals the log's on all 14 pulls. T03 no longer needs a casts-only measure.
