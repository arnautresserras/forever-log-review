---
id: T05
title: Timeline view shaping
status: done
size: M
depends_on: [T02, T03]
---

# T05 — Timeline view shaping

## Outcome

A pure `timelineView(pull, timeline, rules)` in `src/timeline.ts` turns a pull and its primitives
into everything the SVG draws, in seconds, laid out as the approved mock. It is tested on
`test-logs/`, and handles a pull with no stored timeline.

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: D4, D5, D6, D7.
- `docs/plans/007-m5-cast-timeline/reference/design-timeline.html`: the approved mock (T03).
- `src/specs/deep-sub/timeline.ts`: `Timeline`, `readyWindows`.
- `src/specs/deep-sub/rules.json`, `src/specs/deep-sub/rules.ts`: `SpecRules`, `findings`.
- `src/specs/deep-sub/resources.ts`: how capped energy spans are counted.
- `src/pull.tsx`: `AliveBar`, whose ticks and death/rez labels move here.
- `src/card.ts`: how a pure UI shaper is written here (`f1`, no Preact).
- `scripts/timeline.test.ts`: how tests load test logs and build timelines.

## Changes

- `rules.json`: `"timeline": { "lanes": ["Death Mark", "Rupture", "Garrote", "Hemorrhage", "Shank", "Ghostly Strike"] }`,
  or the list confirmed in T03 (D5). `SpecRules` gains `timeline: { lanes: string[] }`.
- `src/timeline.ts` (new), pure, with no Preact or DOM. `timelineView(pull: Pull, timeline: Timeline | undefined, rules: Rules): TimelineView`:
  - `duration` = `pull.duration_s`. `ticks` use the step rule moved from `AliveBar`.
    `minWidth` = `duration × PX_PER_S_MIN` with `PX_PER_S_MIN = 3`, a layout constant (D6).
  - `dead`: the complement of the alive segments in `[0, duration]`. It uses `timeline.alive`
    when present, else `pull.alive_segments`.
  - `markers`: death and rez with the same label and sub-label text `AliveBar` shows today.
  - `missing: true` when `timeline` is undefined. Then there are no lanes, windows, CP or auras.
  - `lanes`: one per `rules.spec.timeline.lanes` entry, in order, then `Other`. Every cast is in
    exactly one lane, as `{t, title, highlight}`. `title` is spell, time to 0.1 s, and `· n CP` when
    the cast spent CP. `highlight` marks a cast that is in a window's `between` and is a
    `tracked_finishers` spell other than Death Mark.
  - `windows`: `readyWindows(timeline, rules.spec)`, each with
    `tier: 'FIX' | 'WATCH' | undefined`. FIX when the held total is ≥
    `findings['dm-wait'].min_s`. WATCH when it is ≥ `findings['dm-wait-near'].min_s`.
  - `cp`: the step points. `cpMax` = `rules.spec.cp_cap`.
  - `energy`: step points from `timeline.energy`: each sample `{t, energy}`, and after a cast with
    `cost > 0` a second point at the same `t` with `energy − cost`, floored at 0. No point is
    invented between samples (energy refills in ticks the log does not record). `energyMax` =
    `rules.spec.energy_cap`. `capped`: the `[t1, t2]` spans between consecutive samples both
    `≥ energyMax`, as `resourceMetrics` counts them.
  - `auras`: one row per `uptime_auras` entry, in order, with its `[from, to]` spans. The Deadly
    row instead carries `{from, to, stacks}` spans built from `timeline.deadly`, up to
    `deadly.max_stacks`.
- `scripts/timeline-view.test.ts` (new), on `test-logs/`:
  - lane names equal the rules list plus `Other`;
  - the lanes' total mark count equals the number of casts;
  - `dead` plus the alive segments cover `[0, duration]` exactly once;
  - `missing` is true and `lanes` is empty for `timeline` undefined;
  - on `dm-ready-cp.txt` a window has a tier;
  - a cast is highlighted only inside a window;
  - on `resources.txt` the `capped` spans sum to `energy_capped_s` within 0.1, and every
    `energy` point lies in `[0, energyMax]`.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0, and the output lists
   `scripts/timeline-view.test.ts`.
2. `grep -nwE "preact|document|window" src/timeline.ts` prints nothing. Whole words, so the
   `windows` field does not match.
3. `grep -nE "'(Rupture|Garrote|Hemorrhage|Shank|Ghostly Strike)'" src/timeline.ts` prints nothing.
   Spell names come from rules (roadmap D5).
4. `grep -rn "src/timeline\|\.\./\.\./timeline" src/core src/specs` prints nothing (roadmap D4).
5. `npm run oracle` still exits 0. The `rules.json` addition does not disturb Python.

## Verify (human)

None. The look is checked in T06.

## As built

- Casts and windows carry the mock's tooltip text; a highlighted cast's title ends
  `· while Death Mark was ready`, as on the mock.
- `dead` skips a trailing gap of 0.05 s or less: `duration_s` is rounded to 0.1, so on fixture
  pull 14 the last alive segment ended at 164.657 s against 164.7 s.
- Ticks and death/rez labels are copied from `AliveBar`, which stays in `src/pull.tsx` until T06
  replaces it.

## Verification log

- 2026-12-16 task-verifier vs 08bac3f (uncommitted): FAIL on criterion 2 only. The grep matches the
  `windows` field the Changes require (3 hits); `grep -nwE` prints nothing. Criteria 1, 3, 4, 5 PASS
  (oracle: fixture 0 mismatches, timelines 14 pulls, failures 0).
- 2026-12-16 after Arnau had criterion 2 made whole-word: `grep -nwE "preact|document|window"
  src/timeline.ts` prints nothing. Done. Arnau kept the rules name "Deadly Poison IV" on the
  Deadly row over the mock's "Deadly Poison".
