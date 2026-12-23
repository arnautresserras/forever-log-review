---
id: T04
title: Boss time in the score, findings and card
status: done
size: M
depends_on: [T03]
---

# T04 — Boss time in the score, findings and card

## Outcome

The score and findings judge boss time only, and a pull with add time says how long it was and on what.

## Context files

- `src/specs/deep-sub/score.ts`, `findings.ts`, `rules.ts`, `rules.json`.
- `src/card.ts`: `builders`, `casts-vs-possible`, `energy-capped`, the KPIs, `passedLines`.
- `src/timeline.ts` (`timelineView`, `dead`), `src/pull.tsx` (the timeline SVG and legend), `src/styles.css`.
- `src/summary.ts`: `capPct`, `lowBleed`, `views`, and the pull and boss rows that print casts/possible.
- `scripts/score.test.ts`, `scripts/score-view.test.ts`, `scripts/findings.test.ts`, `scripts/overview.test.ts`,
  `scripts/timeline-view.test.ts`.

## Changes

- `score.ts`: held seconds, Ruptures while ready and energy capping use `boss_s`. Cooldown use is
  `casts_on_boss` ÷ `possible`. `min_alive_s` tests `boss_s`. Wasted CP stays per alive minute, because
  CP wasted on adds is still counted (D4). `meanScore` weighs by `boss_s`.
- `findings.ts`: `energy-capped` divides by `boss_s`; it and `bleed-uptime` are skipped when `boss_s` is
  0. `passedLines` and `capPct` follow.
- New INFO kind `add-time`, last in every kind list, `rules.json` label "Time on adds". It fires when
  `add_segments` is not empty, with value `alive_s − boss_s`. Card title: "90.0 s on adds". Body:
  "Earth Totem, Fire Totem, … Left out of uptimes, Death Mark holds, possible casts, energy capping and
  the score." Summary evidence: total seconds. Trend: seconds per pull.
- Every "casts/≤possible" pair shown in `card.ts` and `summary.ts` uses `casts_on_boss`.
- `energy-capped` body reads "… s capped of … s on the boss." when the pull has add time.
- Timeline (D5): `timelineView` gains `adds: Span[]` from the stored `Timeline.adds`, titled "On adds
  18.3–24.4 s". `pull.tsx` shades them across all lanes, as `dead` is, in a tone that differs from dead
  time, with an entry in the legend. A stored timeline with no adds draws as today.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. A test builds the `add-swap` report and asserts the `add-time` finding, its value and its unit names,
   and that a pull without adds has none. Another asserts `timelineView(…).adds` for `add-swap`, and that
   it is empty for `night-a`.
3. A test asserts that `scorePull` gives the same score as before this task for `night-a` and
   `sim-deep-sub`.
4. Local, on `$F17`, `scorePull` rounds to: pull 1 → 77, pull 2 → 59, pull 3 → 71, pull 8 → 73,
   pull 9 → 85, pull 10 → 84.
5. `grep -n "p.casts\[" src/summary.ts`: no hit that is paired with `possible`.

## Verify (human)

- Drop the 17 December log on the dev server and open the Tangleclaw kill. Pass: the INFO finding names
  the totems and 90.0 s, the score is 71, the casts line reads Death Mark 12/≤18, and the
  timeline shades eight add spans that can be told apart from dead time.

## As built

- `casts-vs-possible`, the uptime bars and the uptime cells are also skipped when `boss_s` is 0.
- `scripts/boss-time.test.ts` holds the `add-swap` tests of the card, summary and timeline.
- The human check no longer asks for light mode: the app has only a dark theme.

## Verification log

- 2026-12-22 task-verifier: PASS against af42f09, all 5 agent criteria. The SVG shading has no automated
  test; the implementer opened the Tangleclaw kill in Chromium and saw the eight spans, with no console
  errors.
- 2026-12-22 human check: PASS. Arnau approved the Tangleclaw kill's card from a screenshot.
