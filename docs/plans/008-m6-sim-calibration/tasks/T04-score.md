---
id: T04
title: Score module and the rules score block
status: done
size: M
depends_on: [T02]
---

# T04 — Score module and the rules `score` block

## Outcome

`scorePull(pull, rules)` returns each pull's 0–100 score with its four groups and their items,
computed from the `Pull` keys and a new `score` block in `rules.json`. A CI test ties every
baseline value to the committed sim log.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D1, D2, D3, D4.
- `src/specs/deep-sub/report.ts`: `Pull` (built from `lives`, `auraMetrics`, `castMetrics`,
  `cpMetrics`, `resourceMetrics`).
- `src/specs/deep-sub/findings.ts`, `src/specs/deep-sub/rules.ts`: the pattern for a per-kind
  table checked against typed rules.
- `src/specs/deep-sub/rules.json`.
- `test-logs/sim-deep-sub.oracle.json`: the baseline pull.
- `scripts/findings.test.ts`: test style.

## Changes

- `rules.json` gains a `score` block:
  - `captured`: `{date, source: "test-logs/sim/deep-sub-baseline.csv", length_s, gear, talents,
    provisional: true}`;
  - `min_alive_s`: 30, provisional;
  - `groups`: in order, `uptimes`, `cooldowns`, `dm_timing`, `waste`, each `{label, items}`. Each
    item is `{label, baseline, zero}`, keyed as follows:
    - `uptimes`: `garrote_uptime`, `rupture_uptime`, `hemorrhage_uptime`, `death_mark_uptime`,
      `deadly_at_5`;
    - `cooldowns`: `death_mark_use`, `shank_use`;
    - `dm_timing`: `held_4cp_per_min`, `rupture_while_ready_per_min`, `first_death_mark_s`;
    - `waste`: `energy_capped_pct`, `cp_wasted_per_min`.
  - The provisional zeros, until T07: uptimes 50; `deadly_at_5` 0; the `_use` items 0.5;
    `held_4cp_per_min` 10; `rupture_while_ready_per_min` 1; `first_death_mark_s` 10;
    `energy_capped_pct` 20; `cp_wasted_per_min` 3.
- `rules.ts` types the block.
- New `src/specs/deep-sub/score.ts`:
  - `scoreItems(pull, spec)` returns each item's raw value. Per alive minute means divided by
    `alive_s / 60`. `_use` is `casts ÷ possible`, and 1 when `possible` is 0. `energy_capped_pct` is
    `energy_capped_s / alive_s × 100`.
  - `scorePull(pull, rules)` follows D2 and D3: each group gets `100 / group count` points, split
    equally between its items. Points are kept unrounded; `score` is the rounded total, or `null`
    when `alive_s < min_alive_s`.
  - Item keys and their extractors live in TS, like finding checks. Labels, baselines and zeros
    come only from `rules.json` (roadmap D5).
- New `scripts/score.test.ts`:
  - a pull equal to every baseline scores 100;
  - a pull at every zero scores 0;
  - halfway on one item earns half of that item's points;
  - a pull below `min_alive_s` scores `null`;
  - a lower-is-better item beyond its zero earns 0, not a negative;
  - **drift:** every `baseline` equals `scoreItems` of `test-logs/sim-deep-sub.oracle.json`'s pull,
    rounded as stored. On failure, the message prints the expected values to paste.
  - every item has `baseline !== zero`.

## Verify (agent)

1. `npx vitest run --root . --reporter=verbose scripts/score.test.ts` passes, listing the drift case.
2. `node -e "const r=require('./src/specs/deep-sub/rules.json');console.log(Object.keys(r.score.groups).join(),r.score.captured.provisional)"`
   prints `uptimes,cooldowns,dm_timing,waste true`.
3. `grep -nE "preact|document|indexedDB" src/specs/deep-sub/score.ts` prints nothing (roadmap D4).
4. `git diff <base> -- oracle` is empty.
5. `npm run typecheck && npm run lint && npm test` exits 0.

## Verify (human)

None.

## As built

- `scoreItems(pull)` takes no `spec`: no extractor reads the rules.
- Below `min_alive_s`, `scorePull` returns `{score: null, groups: []}`.
- `captured.gear` and `.talents` read "unknown" until T07's capture; the date is the sample's (2026-12-16).
- Baselines are stored rounded to 2 decimals (`round2`); the drift test compares at that precision.

## Verification log

- 2026-12-17 task-verifier vs 4f5357f: PASS (criteria 1–5).
