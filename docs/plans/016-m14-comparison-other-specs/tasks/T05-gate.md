---
id: T05
title: Gap tables and gate
status: todo
size: S
depends_on: [T04]
verifier: default
---

# T05 — Gap tables and gate

## Outcome

Arnau has read real gap tables for both specs and ruled on rows, thresholds and findings. The remaining tasks are written.

## Context files

- `fixtures/wcl/gaps-*.json`: what `npm run wcl-gaps` wrote for these pulls
- `src/specs/enhancement/rules.json`, `src/specs/beast-mastery/rules.json`: `findings`, `compare`
- `src/specs/deep-sub/rules.json`: `compare`, as the example
- `docs/plans/016-m14-comparison-other-specs/plan.md`: "After the gate"

## Changes

- Run `npm run wcl-gaps` on six pulls per spec. Enhancement from `fixtures/merged-raid.txt`, Beast Mastery from `fixtures/split-raid.txt`: the four kills
  (pulls 1, 3, 7 and 10) and the longest Khalith wipe (pull 6). The sixth is pull 13 of `fixtures/WoWCombatLog-121426_211114.txt`, a Chillhowl wipe.
- Write `fixtures/wcl/gate-016.md` (local, never committed), a part per spec:
  - one table per pull, with every row;
  - casts to move to consumables, cooldowns or a slot, and rows that say nothing: "Maelstrom Ready!" is cast with each Lightning Bolt spent on it;
  - an INFO and a WATCH step proposed for each score item and judged extra, and casts worth noting, with how often each would fire on the six pulls;
    Enhancement's shock idle step must allow for a bias: a kill leaves out the time to its first cast or swing, 0-2.6 s per minute;
    so must Beast Mastery's rows that need mana: up to 2 s per minute on hawk and Aimed Shot idle, 5 s on a hold, 3 points on Serpent Sting;
  - how often the best kills would themselves trigger each of the spec's findings, which shows a threshold that is too strict;
  - kills dropped with their reason, ranks read and points spent.
- After the ruling, record it in `plan.md` and write the remaining task files.

## Verify (agent)

1. The material is complete: `fixtures/wcl/gate-016.md` has twelve pull tables, and a proposed step for each score item and judged extra of both specs.
2. The numbers are the computed ones: five values picked from each spec's part equal its gaps JSON, rounded.
3. No real data is committed: `git ls-files fixtures` prints nothing, and no name or report code from the gaps JSON files appears in `docs/`.

## Verify (human)

- Arnau reads `fixtures/wcl/gate-016.md`. Pass: he has ruled on
  - rows that look wrong or are not worth showing;
  - what counts as a consumable, a cooldown and a slot;
  - each INFO and WATCH step, or none;
  - whether any finding's threshold changes.

## As built

## Verification log
