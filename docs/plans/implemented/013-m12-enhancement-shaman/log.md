# 013 Enhancement Shaman — log

History for this plan. Agents add to it; nobody reads it to do a task.

## Found while working

- (T04, moved to "After the gate") The log has no event for Reincarnation, so alive time ends at the death although the
  player goes on casting: merged raid, Amethrax pull 9, died at 114.3 s, casts from 121.0 s, died again at 230.1 s.
  `alive_segments` in `oracle/shared.py` only opens a segment on `SPELL_RESURRECT`.
- (T04, won't fix) `mana.min_pct` goes down to -1.0 on two pulls (merged raid, pulls 7 and 9). Cause not looked into.
- (T06, fixed) `aura_spans` in `oracle/specs/enhancement.py` counted a refresh or stack change as the aura's first event,
  so a buff up since the log's start was lost. Gebe's Lightning Shield starts that way in the 14 Dec log.
- (T07, moved to T10) `scoreView` in `src/card.ts` divides a group's points by its `of`, which is 0 when every item is
  skipped: the group would show NaN.
- (T08, won't fix) An import does not check that a pull in the spec's own build holds the spec's keys: a hand-edited file
  could import and then break the score. Older than this task.
- (T09, moved to T10) The timeline marks a Reincarnation as "Battle-rez", as `markers` in `src/timeline.ts` calls every new
  life: merged raid, pull 9 at 121.0 s.
- (T10, won't fix) On the timeline, the "Improved Stormstrike" row name touches the start of its bar.

## Changes

- 2026-12-23: "After the gate" became T05–T12, after a second interview. Dropped from that outline: a separate TS parity
  task for timeline primitives (now in T09) and the "neutral start page" detail (now in T12).
- 2026-12-23 (T04): writing the tasks after the gate is no longer part of T04; they need their own planning session.
- 2026-12-23 (T02): the Combat range was 105757–105780. The fixture's mages use 105778 and 105781 on, so it ends at 105777.
