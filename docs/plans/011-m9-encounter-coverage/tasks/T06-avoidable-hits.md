---
id: T06
title: WATCH for avoidable hits above the raid median
status: todo
size: S
depends_on: [T02]
---

# T06 — WATCH for avoidable hits above the raid median

## Outcome

A pull where the player took at least 2 more hits of an avoidable ability than the raid median shows a
WATCH finding with the hit table, even when nobody died.

## Context files

- `src/specs/deep-sub/findings.ts`, `rules.ts` (`FindingRules`), `rules.json` (`findings`).
- `src/card.ts`: the `avoidable-death` builder and `HitRow`. `src/pull.tsx`: how `hits` is drawn.
- `src/summary.ts`: `views`. `src/history.ts`: `bossNights`.
- `scripts/findings.test.ts`, `scripts/overview.test.ts`, `scripts/history.test.ts`.

## Changes

- New kind `avoidable-hits`, after `avoidable-death`: tier WATCH, label "Avoidable hits above the raid",
  `over_median` 2. An ability counts when `me − raid_median ≥ over_median` (D10).
  `count` is the number of such abilities, `value` the largest `me − raid_median`.
- Card title: "13 Unstable Amethyst hits, raid median 1" for one ability, or "Avoidable hits above the
  raid: Blizzard, Stalagmite Upheaval" for several. It carries the `hits` table. When it fires, the
  `avoidable-death` article leaves the table out, so it is shown once.
- Summary evidence: the ability with the most excess hits over the night, as "Unstable Amethyst 13
  (median 1, pull 10)". Trend: excess hits per pull.
- The kind appears in the History grid like any other WATCH kind, from the stored `avoidable_hits`.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. Tests on `ground-effect`: the finding fires with count 1; a report where `me` is 1 above the median does
   not fire; when `avoidable-death` also fires, only one article has `hits`.
3. Local: the finding fires on 6 of the 14 pulls of `$F14`, and on pulls 9 and 10 of `$F17`.
4. `grep -n "over_median" src/specs/deep-sub/rules.json`: one hit, and no margin number in `src/*.ts`.

## Verify (human)

- Open the Amethrax kill from the 17 December log. Pass: the WATCH title names 13 Unstable Amethyst hits
  against a median of 1, and the table below it is readable on a phone.

## As built

## Verification log
