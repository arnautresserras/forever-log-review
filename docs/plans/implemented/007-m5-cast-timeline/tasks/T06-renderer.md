---
id: T06
title: SVG timeline on the pull card
status: done
size: M
depends_on: [T04, T05]
---

# T06 — SVG timeline on the pull card

## Outcome

The pull card draws the timeline as SVG in place of `AliveBar`, matching the mock, for a dropped log
and for a night reopened from History. A schema-1 night shows "Drop this night's log to see the
timeline".

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: Goal, D6, D7.
- `docs/plans/007-m5-cast-timeline/reference/design-timeline.html`: the approved mock.
- `src/timeline.ts`: `timelineView`, `TimelineView` (T05).
- `src/pull.tsx`: `AliveBar`, `PullCard`.
- `src/card.ts`: `CardInput`, `Card`, `buildCard`, `aliveNote`.
- `src/app.tsx`: `card` and `storedCard` memos, `review`, `stored`.
- `src/history.ts`: `nightTimelines` (T04).
- `src/styles.css`: `.timeline`, `.lane`, `.flag`, `.tick`.

## Changes

- `src/card.ts`: `CardInput` gains `timelines?: (Timeline | undefined)[]`. `Card` gains
  `timeline: TimelineView`, from `timelineView(pull, timelines?.[pull − 1], rules)`.
- `src/app.tsx`: the review card passes `review.timelines`. The stored card passes
  `nightTimelines(storedNight)`.
- `src/pull.tsx`: replace `AliveBar` with `TimelineChart({ view })`, a hand-rolled `<svg>`:
  - the width is the card width, with `min-width: view.minWidth` px in a horizontally scrolling
    wrapper;
  - rows in the mock's order, with dead spans greyed across all rows;
  - death and rez lines through every row, with their labels;
  - each cast mark and window has a `<title>` (D7).

  The card head reads "Timeline" with `aliveNote`. When `view.missing`, the axis, dead spans and
  markers stay, and the line "Drop this night's log to see the timeline." shows below them.
- `src/styles.css`: timeline classes, using the existing colour variables. The rules that only
  `AliveBar` used are removed.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.
2. `grep -n "AliveBar" src` prints nothing.
3. `grep -c "<svg" src/pull.tsx` is at least 1. `grep -n "<title>" src/pull.tsx` prints a hit.
4. `grep -rn "Drop this night's log to see the timeline" src` prints one hit.
5. `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints nothing (roadmap D12).
6. `git diff <base> -- package.json package-lock.json oracle src/core` prints nothing.

## Verify (human)

On `npm run dev`, or on the live site after merge:

- Drop the fixture, pick Karg and open pull 14. Pass:
  - it reads like the mock;
  - the 13.6 s wait shows its held part in FIX colour, with Rupture highlighted inside;
  - the first Death Mark sits at 11.6 s;
  - three cast tooltips, chosen at random, match WCL's timestamps for that pull to ±0.1 s.
- Open History, reopen the same night and open pull 14. Pass: it shows the same timeline without
  the log.
- Import an export file made before this change (schema 1) into a fresh profile, or use the
  existing browser data before re-dropping. Pass: a pull shows the "Drop this night's log" note,
  and after dropping the log the timeline appears.
- Narrow the window to phone width. Pass: the timeline scrolls sideways and nothing overlaps the
  findings.

## As built

- `TimelineView` (T05) gains `dm`, `finishers` and `deadlyMax`, so the renderer finds the Death Mark
  lane, the legend names the highlighted finishers, and Deadly is shaded without typing spell names.
- The 3 px/s floor applies to the plot; the 120 px lane-name column is added to it. The card width
  is measured with a `ResizeObserver`.
- The mock's legend sits above the chart and is hidden when `missing`. A window below the WATCH
  threshold draws its ready bar only, with a muted wait label.

## Verification log

- 2026-12-16 task-verifier vs c087527 (uncommitted): PASS, criteria 1–6. Human checks pending.
- 2026-12-16 Arnau ran every Verify (human) check on localhost: pass. Done.
