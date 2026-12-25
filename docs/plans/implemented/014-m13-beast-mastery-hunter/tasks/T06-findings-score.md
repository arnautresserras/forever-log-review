---
id: T06
title: Findings and score
status: done
size: M
depends_on: [T05]
verifier: default
---

# T06 — Findings and score

## Outcome

A Beast Mastery pull has its findings and a 0–100 score, and the sim scores 100 with no FIX or WATCH.

## Context files

- `src/specs/enhancement/findings.ts`, `score.ts`, `rules.ts`, and `rules.json` from `top_rank` on: the pattern
- `src/specs/shared-findings.ts`: `SharedFindingRules`, `sharedFindings`, `extreme`, `findingsOf`
- `src/specs/score.ts`: `scoreOf`
- `src/specs/beast-mastery/`
- `scripts/enhancement-findings.test.ts`, `scripts/enhancement-score.test.ts`: cases to mirror

## Changes

- `beast-mastery/findings.ts`, limits in `rules.json` (D5, D11). "Per minute" is per minute of `boss_s`:

| Kind | Tier | Label | Fires when |
|---|---|---|---|
| `sting-uptime` | FIX | Low Serpent Sting uptime | judged uptime < 80% |
| `cooldown-held` | FIX | Bestial Wrath or Rapid Fire held | longest `affordable_s` of either ≥ 20 s |
| `pet-death` | FIX | Pet died | 1 or more |
| `auto-shot-gaps` | WATCH | Auto Shot gaps | sum of `gap_s` ≥ 15 s per minute |
| `hawk-idle` | WATCH | Summon Hawk or Arcane Shot unused | `hawk_idle_s` ≥ 30 s per minute |
| `aimed-idle` | WATCH | Aimed Shot unused | `aimed_idle_s["310"]` ≥ 30 s per minute |
| `pet-idle` | WATCH | Pet idle | longest `idle_gaps` ≥ 10 s |
| `aimed-mana` | INFO | Mana spent on Aimed Shot | any top-rank cast; its value is `top_mana` |

- Judged uptime: `up / (up + down_affordable_s)`, with `up = boss_s − down_s`. With no such time, the finding does not fire and
  is unchecked. With no boss time, no per-minute, uptime or hold kind fires.
- Then every shared finding, with Enhancement's tiers and labels. `casts-vs-possible` is the hunter's own version: Summon Hawk
  plus Arcane Shot casts over the one slot's possible count, since they share it (D4, Arnau).
- `top_rank`: Bestial Wrath 19574, Rapid Fire 3045, Blood Fury 20572, Blackhand's Breadth 1318944, Summon Hawk 1293527, Arcane
  Shot 14287, Hunter's Mark 14325, Aimed Shot 20904 and 19434, Serpent Sting 13555 and 13551 (D6). Potions and runes stay out:
  the raids use Restore Mana 11903 and the sim 17531 (Arnau). `detect_spells`: ["Bestial Wrath"].
- `beast-mastery/score.ts` (D7, scale by Arnau): `min_alive_s` 60, bands 50 and 80, four groups of 25:

| Group | Item | Baseline | Zero |
|---|---|---|---|
| Auto Shot | gap s per boss minute | 0 | 45 |
| Serpent Sting | judged uptime % | 98.0 | 40 |
| Cooldowns | longest affordable Bestial Wrath hold, s | 5.2 | 40 |
| Cooldowns | longest affordable Rapid Fire hold, s | 5.2 | 40 |
| Hawk slot | idle s per boss minute | 2.7 | 45 |

- A cooldown with no hold entry was never ready: its item is skipped. So is Serpent Sting with no judged time.
- `captured`: `test-logs/sim/bm-baseline.csv`, 175.8 s, 2026-12-24, `provisional: true` unless the CSV names gear and talents.

## Verify (agent)

1. The sim is the yardstick: a test on `sim-beast-mastery.txt` — score 100, no FIX or WATCH, `aimed-mana` with value 2480.
2. Limits sit where they should: tests that each kind with a limit fires at it (Serpent Sting at 79.9) and not just inside it.
3. The findings match the gate's table: over the 24 Beast Mastery pulls of `fixtures/WoWCombatLog-121426_211114.txt` and
   `fixtures/split-raid.txt`, for the player who casts "Bestial Wrath" (keep the name out of the report) — `sting-uptime` 14,
   `cooldown-held` 5, `pet-death` 3, `auto-shot-gaps` 16, `hawk-idle` 8, `aimed-idle` 18, `pet-idle` 6, `low-rank` 0.
4. Real pulls score as agreed, ±1: the first log's pull 5 scores 62 and pull 3 scores 46; the second log's pull 7 scores 79,
   pull 8 scores 41 and pull 9 scores 86.
5. Edges hold: tests for no Auto Shot, no mana sample, no pet, neither cooldown ready, 59 s and 0 s on the boss — the score is
   null or 0–100, never `NaN`.
6. Limits live in the config only (roadmap D7): no limit from the tables above is written in `src/specs/beast-mastery/*.ts`.
7. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0; `git status --short test-logs/golden` — nothing.

## Verify (human)

- None.

## As built

## Verification log

2026-12-24 PASS (default model), 1 gap fixed
