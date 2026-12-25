---
id: T07
title: Feigns in the shared views
status: done
size: S
depends_on: [T02]
verifier: default
---

# T07 — Feigns in the shared views

## Outcome

A feign never reads as a death or a battle-rez on the timeline, in the outcome line or in the night's alive bar.

## Context files

- `src/card.ts`: `lifeLine`
- `src/timeline.ts`: `Marker`, `TimelineView`, `markers`, `timelineView`
- `src/pull.tsx`: `view.dead` and `view.markers` in the chart, `Legend`
- `src/summary.ts`: `PullRow`, `pullRow`; `src/night.tsx`: `ReviewedRow`
- `src/styles.css`: `.tl-dead`, `.tl-marker`, `.sw.dead`, `.bar-track`, `.bar-fill`
- `src/core/lives.ts`; `src/core/feign.test.ts`
- `scripts/timeline-view.test.ts`: cases to extend

## Changes

- One pure helper gives a pull's feign spans from its alive segments and deaths (D17): a segment that ends before the pull does,
  with no death at that time, ended in a feign. The span runs to the next segment, the next death or the pull's end, whichever
  is first. Stored times are rounded (segments in the timeline to 0.0001 s, deaths to 0.1 s), so compare within 0.051 s.
- `lifeLine`: only a segment opened after a death counts as a new life, and "alive at the wipe" means a segment opened after the
  last death. Today the first log's pull 5 (feign at 7.4 s, up at 10.6 s, died at 157.9 s) would read "battle-rezzed, alive
  at the wipe". A feign is not mentioned (Arnau).
- Timeline (Arnau): a "Feign Death 7.4 s" marker at the start of each feign, its stretch shaded in its own style with the
  tooltip "Feigning 7.4–10.6 s", and "Feigning" in the legend only when there is one. The segment after a feign gets no
  "Battle-rez" marker. Time dead after dying while feigned stays "Dead".
- Night's alive bar (Arnau): each feign is drawn in the timeline's feign colour with the same tooltip, not left as a gap.
- A pull with no feign renders the same HTML as before.

## Verify (agent)

1. Feigns are told from deaths: tests of the helper for a feign mid-pull, one until the pull's end, a death while feigned, a death
   then a res then a feign, a death and res with no feign, and a segment end that differs from the death by rounding.
2. The outcome line is right: tests — a feign then a death reads "died at 157.9 s, dead at the wipe"; a feign only reads
   "survived"; a death, a res, then a feign until the end reads "alive at the wipe".
3. The timeline is right: tests of `timelineView` on the same cases — marker kinds and labels, dead and feign spans that never
   overlap, and the legend entry only with a feign.
4. The night's bar shows it: a test that a pull with a feign renders the feign span and its tooltip.
5. The other specs did not move: `git status --short test-logs` — nothing.
6. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- None. Arnau sees it in T09.

## As built

- `scripts/enhancement-card.test.tsx`: its resurrection case had a timeline gap with no death in the report, which now
  reads as a feign. The report got the matching death.

## Verification log

2026-12-24 PASS (default model), 0 gaps fixed
