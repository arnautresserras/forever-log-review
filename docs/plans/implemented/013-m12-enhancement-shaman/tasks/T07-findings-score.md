---
id: T07
title: Findings and score
status: done
size: M
depends_on: [T06]
verifier: default
---

# T07 — Findings and score

## Outcome

An Enhancement pull has its findings and a 0–100 score, and the sim fires no FIX or WATCH of the five new kinds.

## Context files

- `src/specs/deep-sub/findings.ts`, `score.ts` and `rules.ts`: the pattern
- `src/specs/deep-sub/rules.json`: `findings`, `score`, `top_rank`
- `src/specs/shared-findings.ts`: `SharedFindingRules`, `findingsOf`; `src/specs/score.ts`: `scoreOf`
- `src/specs/enhancement/`
- `scripts/score.test.ts`, `scripts/sim-state.test.ts`, `scripts/findings.test.ts`: cases to mirror

## Changes

- `enhancement/findings.ts`, limits in `rules.json` (D8):

| Kind | Tier | Label | Fires when |
|---|---|---|---|
| `stormstrike-held` | FIX | Stormstrike held | a hold ≥ 5 s |
| `maelstrom-held` | FIX | Maelstrom held | a hold ≥ 5 s |
| `flame-shock-uptime` | FIX | Low Flame Shock uptime | uptime < 70% |
| `shock-idle` | WATCH | Shock unused | ≥ 15 s per boss minute at ≥ 30% mana |
| `windfury-gap` | WATCH | Windfury Totem gap | longest gap ≥ 60 s |

- Then every shared finding, with Deep Sub's tiers and labels; `casts-vs-possible` is on Stormstrike. With no boss time,
  the uptime, idle and gap kinds do not fire.
- `top_rank`: every spell the sim casts, at the sim's IDs, as in Deep Sub. `detect_spells`: ["Stormstrike"].
- `enhancement/score.ts` (Arnau): four groups of 25 points, one item each, `min_alive_s` 60, bands 50 and 80. The sim's
  values are the baselines:

| Group | Item | Baseline | Zero |
|---|---|---|---|
| Stormstrike | casts on boss ÷ possible | 0.83 | 0.25 |
| Maelstrom | mean hold, s | 0.56 | 5 |
| Flame Shock | uptime % | 81.1 | 30 |
| Shocks | idle s per boss minute at ≥ 30% mana | 0.17 | 30 |

- A pull with no Maelstrom hold skips that item, and its 25 points are spread over the other groups. `scoreOf` gives a
  group with every item skipped `of` 0; today that divides by zero.
- `captured`: `test-logs/sim/enhancement-baseline.csv`, 181.3 s, with the sim's gear and talents if the CSV names them,
  otherwise `provisional: true`.

## Verify (agent)

1. The sim is the yardstick: a test on `sim-enhancement.txt` — score 100 ±1, and none of the five new kinds fires.
2. Limits sit where they should: tests that each of the five kinds fires at its limit (Flame Shock at 69.9) and not just
   inside it.
3. Score edges: tests for a pull with no Stormstrike, no Maelstrom hold (score finite, 0–100), 59 s and 0 s on the boss
   (no score).
4. Real pulls score as agreed: for Gebe, `fixtures/WoWCombatLog-121426_211114.txt` pull 14 scores 82 ±1 and
   `fixtures/merged-raid.txt` pull 10 scores 86 ±1.
5. Thresholds live in the config only (roadmap D7): no limit from the tables above is written in
   `src/specs/enhancement/*.ts`.
6. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0; `git status --short test-logs/golden` — nothing.

## Verify (human)

- None.

## As built

- The baseline is `provisional`: the sim CSV names neither gear nor talents.
- `extreme` moved from Deep Sub's findings to `shared-findings.ts`, as both specs use it.
- `buildFindings` and `scorePull` take own-build pulls only; T08's helper picks them.

## Verification log

- 2026-12-23 PASS (default model), 1 gap fixed
