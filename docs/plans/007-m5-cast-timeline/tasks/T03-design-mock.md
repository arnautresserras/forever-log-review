---
id: T03
title: Design mock of pull 14
status: done
size: S
depends_on: [T02]
---

# T03 — Design mock of pull 14

## Outcome

Arnau has approved a static mock of fixture pull 14's timeline, and it is committed as
`docs/plans/007-m5-cast-timeline/reference/design-timeline.html` for T05 and T06 to match.

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: Goal, D6, D7, D8, the lane open question, the density
  risk.
- `docs/plans/implemented/004-m3-review-ui/reference/design-pull-card.html`: the M3 pull card mock.
  The timeline replaces its "Alive segments" block and the dashed M5 placeholder.
- `src/styles.css`: the colours and type the live card uses.
- `src/specs/deep-sub/timeline.ts`: `buildTimelines`, `readyWindows`.
- `src/specs/deep-sub/rules.json`: `findings` tiers for the window colours.

## Changes

- A scratch script in the session scratchpad, not committed, prints pull 14's `Timeline`, its
  `readyWindows` and the report's `death_mark_waits`, `deaths` and `alive_segments` from the
  fixture, plus its energy samples with each cast's cost, as T08 will store them. The mock draws
  these real values.
- The mock is built in the claude.ai Design canvas, in the live card's styles. It is one card
  holding:
  - the time axis and ticks;
  - one row per proposed lane plus "Other". The lanes are Death Mark, Rupture, Garrote,
    Hemorrhage, Shank and Ghostly Strike;
  - ready windows on the Death Mark lane, with the `held` part in the FIX or WATCH colour by its
    total;
  - Rupture casts inside a window highlighted;
  - a CP step line from 0 to 5;
  - an energy step line from 0 to `energy_cap`: it rises to each logged sample and drops by each
    cast's cost, with capped spans marked;
  - aura rows for `uptime_auras`, with Deadly shaded by stack count;
  - dead time greyed across all rows, and the death and rez lines with their existing labels.

  A note on the mock says tooltips are native `<title>` (D7).
- Arnau reviews it. When he approves, copy its HTML to
  `docs/plans/007-m5-cast-timeline/reference/design-timeline.html`. Record the lane list he
  confirms: move the open question to plan.md Changes, and put the list in T05's Changes if it
  differs.

## Verify (agent)

1. `test -f docs/plans/007-m5-cast-timeline/reference/design-timeline.html` succeeds.
2. `grep -oE "[A-Z][a-z]+-[A-Za-z]+-[A-Za-z]+-EU" docs/plans/007-m5-cast-timeline/reference/design-timeline.html | sort -u`
   prints nothing other than `Karg-Threepeaks-PvP-EU`. No other player's name is committed.
3. `git ls-files fixtures` prints nothing.

## Verify (human)

- Arnau opens the mock in the Design canvas. Pass:
  - he can point to the 13.6 s wait, with its 5 CP held part and the Rupture inside it;
  - the death at 66.1 s and the rez at ≈91.8 s line up across all rows;
  - the lane list and order are what he wants.

## As built

- The mock also draws an energy step line, added at Arnau's request (plan.md Changes, T08).

## Verification log

- 2026-12-16 task-verifier vs ed4e4c8: PASS (criteria 1–3). Human: Arnau approved the mock and the
  lane list and order as proposed.
