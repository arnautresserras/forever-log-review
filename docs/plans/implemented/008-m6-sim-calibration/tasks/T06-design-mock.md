---
id: T06
title: Design mock of the score and the rank finding
status: done
size: S
depends_on: [T04, T05]
---

# T06 — Design mock of the score and the rank finding

## Outcome

Arnau has approved a static mock of the score on the pull card, the night summary and the History
page, plus the rank finding. It is committed as
`docs/plans/008-m6-sim-calibration/reference/design-score.html` for T08 and T09 to match, and the
plan's two open questions are answered.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: Goal, D1, D9, D10, Open questions.
- `docs/plans/implemented/007-m5-cast-timeline/reference/design-timeline.html`: the current pull
  card mock.
- `docs/plans/implemented/004-m3-review-ui/reference/`: the summary and card mocks.
- `src/styles.css`: the live colours and type.
- `src/specs/deep-sub/score.ts`, `src/specs/deep-sub/findings.ts`.

## Changes

- A scratch script in the session scratchpad, not committed, prints each fixture pull's
  `scorePull` result, its `alive_s` and its `low-rank` finding. The mock draws these real values,
  with the baseline still provisional.
- The mock is built in the claude.ai Design canvas, in the live styles, and holds:
  - **Pull card (pull 14):** the score; four group bars with points earned of points possible; one
    bar in its hover state listing the items with your value, the sim's value and points; the
    `low-rank` FIX row for Death Mark.
  - **Pull card, too short:** a pull under `min_alive_s` showing "—" and "too short to score".
  - **Night summary:** a per-pull score sparkline and the alive-weighted night score. The last-night
    column shows a delta; a note says the previous value is made up, since the fixture is one
    night.
  - **History:** the grid with its new score row.
  - **Schema-2 night:** how a stored night without `cast_ids` shows the rank check, per Arnau's
    answer.
- Arnau reviews it and answers the open questions: score colour or bands, rounding of the group
  points, and the schema-2 rank note. On approval, copy the HTML to `reference/design-score.html`,
  move the answered questions to plan.md Changes, and put the answers in T08's Changes.

## Verify (agent)

1. `test -f docs/plans/008-m6-sim-calibration/reference/design-score.html` succeeds.
2. `grep -oE "[A-Z][a-z]+-[A-Za-z]+-[A-Za-z]+-EU" docs/plans/008-m6-sim-calibration/reference/design-score.html | sort -u`
   prints nothing other than `Karg-Threepeaks-PvP-EU`.
3. `grep -nE "coloured|schema-2 night show" docs/plans/008-m6-sim-calibration/plan.md` prints hits
   only under `## Changes`, not under `## Open questions`.
4. `git ls-files fixtures` prints nothing.

## Verify (human)

- Arnau opens the mock in the Design canvas. Pass:
  - the four bars on pull 14 add up to its score;
  - the hover lists every item of that group with both values;
  - the Death Mark rank row reads as a FIX he would act on;
  - the History score row and the summary delta are where he wants them.

## As built

- Standalone Claude Design closed on 2026-12-14, so the canvas is a Design artifact in Claude. Its six
  artboards are saved in `reference/design-score.html` one after another, each as its full `.dc.html` source.
- An extra "Open questions" artboard put the options side by side. No fixture pull is under `min_alive_s`, so
  the too-short card is a made-up pull 15.
- At Arnau's request the bands also colour each group bar by its own %, and the night and History scores.

## Verification log

- 2026-12-17 task-verifier vs 4389f64: PASS (criteria 1–4). Human: Arnau approved the mock, chose bands,
  one-decimal points, nothing for schema-2 nights and the drawn hover panel.
