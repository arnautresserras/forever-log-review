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

## Changes
