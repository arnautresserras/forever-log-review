# 012 Spec split — log

History for this plan. Agents add to it; nobody reads it to do a task.

## Found while working

- (planning, moved to M12) Any rogue who casts Garrote or Death Mark is reviewed as Deep Sub, whatever the build.
- (T01, won't fix) `app.tsx`'s shell (picker, night list, error pages) has no golden: T06's human check covers it.
- (T01, won't fix) Outside CI, Vitest rewrites a missing golden instead of failing; the `git status` criteria catch it.
- (T01, won't fix) RTK's rewritten `grep -l` can report 0 hits for a pattern that matches. Check with `command grep`.

- (T03, won't fix) Key order inside a stored pull changed, shared keys first: same keys and values, but the raw JSON of a
  new record is not byte-identical to `747e4c7`. Nothing reads the order; the goldens sort keys.
- (T04, moved to T07) `isTimeline` in `history.ts` checks an imported timeline for Deep Sub's keys (`cp`, `deadly`, `energy`).
  M12 must check by spec, or a Shaman export won't import.
- (T06, moved to M12) `scripts/rules.ts` and `scripts/timeline-check.ts` still know only Deep Sub; a second spec needs its
  own rules loading and timeline check in `scripts/oracle.ts`.

## Changes

- 2026-12-23: Plan created from the grill-me interview.
- 2026-12-23 (T01): the fixture's player came from `PLAYER` or the default in `scripts/oracle.ts`; it is now read from
  `fixtures/oracle.json`, because a real name may not appear in a test (roadmap D1).
- 2026-12-23 (T04): T06 lost two changes T04 already made: pairing rules with encounters, and the `Tier` and `Band` imports.
