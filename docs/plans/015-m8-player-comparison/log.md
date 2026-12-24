# 015 Player comparison — log

History for this plan. Agents add to it; nobody reads it to do a task.

## Found while working

- (planning, open) A Subtlety rogue's talents on WCL include node 105708, and the 14 December log has it too, but
  `rules/classes/rogue.json` starts Assassination at 105709. Those points are not counted, so a build near a tie could be named
  wrongly. Not this plan's to fix.

- (T01, open) A 200 answer with an unexpected null inside `data` throws a plain `TypeError`, not a `WclError`. The login task's
  failure states must cover it.

## Changes
