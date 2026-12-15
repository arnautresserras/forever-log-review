---
id: T02
title: Findings rules and buildFindings
status: done
size: M
depends_on: [T01, T08]
---

# T02 — Findings rules and buildFindings

## Outcome

`buildFindings(report, rules)` returns the D7 findings for every pull, from a `findings` block in
`rules.json`. Vitest checks it on the synthetic logs' committed oracle reports.

## Context files

- `src/specs/deep-sub/rules.json`, `src/specs/deep-sub/rules.ts`.
- `src/specs/deep-sub/report.ts`: the `Report` and `Pull` types.
- `scripts/rules.ts`, `scripts/test-logs.test.ts`: the pattern for tests that read `test-logs/`.
- `test-logs/*.oracle.json`: the inputs for the tests (`tank-hits` comes from T08).
- `docs/plans/ROADMAP.md`: decision D7 (rewritten for the Death Mark rule by plan 004 D3).

## Changes

- `rules.json` gains `findings`, an object keyed by kind ID. Each entry holds its `tier`
  (`FIX` | `WATCH` | `INFO`), a short `label`, and the thresholds the kind needs. Add the shape to
  `rules.ts` (`SpecRules.findings`). The oracle ignores the block. Kinds, in this order:

  | Kind | Tier | Fires when | `count` / `value` |
  |---|---|---|---|
  | `dm-wait` | FIX | some wait has `ready_4cp_s ≥ min_s` (3) | count = such waits; value = longest `ready_4cp_s` |
  | `rupture-while-dm-ready` | FIX | some wait has `rupture_while_ready` | count = such waits |
  | `late-first-dm` | FIX | `first_death_mark_s` is null or `> max_s` (6); `guide_s` 4 kept for copy | value = `first_death_mark_s` |
  | `avoidable-death` | FIX | some death's recap holds a `spell_id` tagged `avoidable` for the pull's `encounter_id` | count = such deaths |
  | `tank-hit-while-tank-alive` | FIX | some `tank_hits` entry has `tank_alive` true or null (plan D6) | count = such hits |
  | `deadly-drop-in-melee` | FIX | some `deadly.drops` entry has cause `in_melee` | count = such drops |
  | `energy-capped` | FIX | `energy_capped_s / alive_s × 100 > max_pct` (5) | value = that % (1 decimal) |
  | `bleed-uptime` | FIX | any aura in `auras` (Garrote, Rupture) has `uptime_pct < min_pct` (90) | value = lowest such uptime |
  | `dm-wait-near` | WATCH | some wait has `min_s ≤ ready_4cp_s < max_s` (1.5, 3) | count = such waits |
  | `wasted-cp` | WATCH | sum of `cp_wasted` > 0 | value = that sum |
  | `shank-late` | WATCH | mean of `lateness_s.Shank` (non-empty) `> max_mean_s` (2) | value = mean (1 decimal) |
  | `ghostly-strike-late` | INFO | some `lateness_s["Ghostly Strike"]` value > 0 | count = such casts |
  | `casts-vs-possible` | INFO | `alive_s > 0` | none |

- New `src/specs/deep-sub/findings.ts`:
  - **Signature:** `buildFindings(report: Report, rules: Rules): Finding[]`, where
    `Finding = {kind, tier, pull, count, value?}`. The tier comes from the rules, never from
    code (plan D1).
  - **Order:** pull order, then the kind order above.
  - **`avoidable-death`:** looks up tags via `rules.encounters[pull.encounter_id]`.
  - **Tank hits:** only `tank_hits` entries with `tank_alive` false yield nothing. A `tank`
    spell in a death recap never makes an `avoidable-death` (plan D6).
  - **Zero-alive pull:** a pull with `alive_s == 0` yields no `energy-capped`, `bleed-uptime`
    or `casts-vs-possible` (plan "Routing and storage").
  - **No I/O, no DOM** (roadmap D4).
- New `scripts/findings.test.ts`:
  - For each `test-logs/*.oracle.json`, assert the exact list of `[pull, kind]` pairs.
    Derive them by hand from the JSON and write them in the test.
  - Add focused cases on a copied, edited report for the boundaries: `ready_4cp_s` of exactly
    1.5 and exactly 3; `tank_alive` of true, false and null; zero alive time.
- If some kind never fires on any synthetic log, add a case for it to an existing scenario in
  `scripts/make-test-logs.ts`. Then regenerate the logs and the oracle output.

## Verify (agent)

1. `npm test -- scripts/findings.test.ts` exits 0, and the file contains a case for every kind
   ID above.
2. `grep -rnE "'(FIX|WATCH|INFO)'" src/specs/deep-sub/findings.ts` prints only type declarations,
   with no tier assigned to a kind in code.
3. `grep -rnE "\b(1\.5|90|6|5|2|3)\b" src/specs/deep-sub/findings.ts` prints no thresholds.
   Inspect any hits: each must be something other than a rule number, such as rounding digits.
4. `npm run oracle -- --strict` exits 0: the oracle still accepts `rules.json`.
5. `npm run typecheck && npm run lint && npm test` exits 0, and `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

- `shank-late` and `ghostly-strike-late` take their spell name from a `spell` field in the rule, so no spell name for a finding is written in TS.
- `late-first-dm` has no null branch: the report's `first_death_mark_s` is a number, the pull end when Death Mark is never cast.
- `energy-capped` and `shank-late` compare the 1-decimal value they report against the threshold, so the shown number agrees with whether the finding fired.
- `count` is 1 for kinds whose table entry gives none; `bleed-uptime` counts the auras below `min_pct`.
- `early-death` gained a Snowdrift hit and `no-death` a late Ghostly Strike and Shank, so every kind fires on some log.

## Verification log

- 2026-12-15, task-verifier vs 6fd6d6d: PASS (criteria 1–5).
