---
id: T11
title: Their timeline under the pull's own
status: agent-verified
size: S
depends_on: [T10]
verifier: default
---

# T11 — Their timeline under the pull's own

## Outcome

After a comparison, the timeline card shows one similar kill's timeline under the pull's own, with a switch between them.

## Context files

- `reference/design-similar-kills.html`: the timeline card, in a browser
- `src/pull.tsx`: `TimelineChart`, and the timeline card in `PullCard`
- `src/timeline.ts`: `timelineView`, `PX_PER_S_MIN`
- `src/similar.tsx`

## Changes

- Under the pull's chart, inside the same card: "Best similar kills: their timeline", the kill's rank and length, one button per kill with its name and rank, and
  the chart. The best-ranked kill is chosen first.
- Their view comes from `timelineView` with the kill's pull and timeline, so it draws as the app's own.
- **One time scale:** a second is as wide in every chart, set by the longest of the pull and its kills, so a switch moves nothing. A shorter chart ends
  sooner. In the mock: `width: calc(144px + (100% - 144px) * length / longest)` on the chart's wrapper, 144 px being `NAMES`.
- **The same tick labels** on every chart, spaced by the longest of them (Arnau).
- The pull's own chart does not change until there is a comparison.
- A wipe's kills end at the wipe's length, as they were compared.

## Verify (agent)

1. It draws and switches: `npx vitest run --root . scripts/similar.test.tsx --reporter=verbose` — passes, with cases for: 5 kills, 3 kills, a kill longer
   and one shorter than the pull, a wipe, the same tick labels
   on both charts, and no comparison drawing no second chart.
2. The scale is shared: in a headless browser, the 60 s tick of both charts has the same x, for a longer and a shorter kill, at 1264 px and at 390 px once
   both are scrolled to the start.
3. Golden files are unchanged: `npm test`, then `git status --short test-logs` — tests pass, prints nothing.
4. `npm run typecheck`, `npm run lint` and `npm test` — all pass.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (human)

- Arnau switches between the kills on a real pull. Pass: the two timelines line up and are easy to compare.

## As built

- For a wipe, the heading above the kill's chart shows the cut length, as the chart does; the kills table keeps the full length.

## Verification log

- 2026-12-25 PASS (default model), 0 gaps fixed. The human check waits for Arnau.
