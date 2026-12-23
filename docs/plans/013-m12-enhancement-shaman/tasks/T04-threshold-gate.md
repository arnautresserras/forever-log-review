---
id: T04
title: Threshold table and gate
status: done
size: S
depends_on: [T03]
verifier: default
---

# T04 — Threshold table and gate

## Outcome

Arnau and Gebe have one table with the sim beside every one of Gebe's Enhancement pulls, and have set each threshold from it.

## Context files

- `oracle/reference_metrics.py`: its command line
- `docs/HANDOFF.md`: §5, the Enhancement subsection

## Changes

- New `oracle/enhancement_table.py <out.md> <log> <player> [<log> <player>…]`: runs the oracle on each log and writes a
  Markdown table, one row per Enhancement pull, the sim first. It names pulls by log number and boss, never by player.
- Columns: length, boss time; Stormstrike casts/possible, mean and longest hold; Maelstrom mean and longest hold; Flame
  Shock %; shocks cast/possible, idle seconds per minute at 10, 20, 30 and 40% mana; Windfury procs and longest gap;
  Fire Nova casts; lowest mana; Flurry, Improved Stormstrike and Lightning Shield %.
- Under it, for each finding, how many of Gebe's pulls and whether the sim would fire at three candidate limits:
  Stormstrike held 3, 5, 8 s; Maelstrom held 3, 5, 8 s; Flame Shock under 60, 70, 75%; shock idle 5, 10, 15 s per minute at
  each mana limit; Windfury gap 45, 60, 90 s.
- Write it to `fixtures/enhancement-review.md`, which is gitignored, from the sim log, `fixtures/WoWCombatLog-121426_211114.txt`
  and `fixtures/merged-raid.txt`.
- After the gate, record the agreed limits and the answers to plan.md's open questions in plan.md.

## Verify (agent)

1. The table is complete: `fixtures/enhancement-review.md` has 1 sim row and 20 raid rows, and no Restoration pull.
2. Its numbers are the oracle's: for the sim row and two raid rows, every cell equals the oracle's JSON, rounded.
3. A failed oracle run stops it: the script given a player not in the log exits non-zero and writes no file.
4. Nothing private is tracked: `git ls-files fixtures` — prints nothing; the diff holds no real player name.

## Verify (human)

- **Gate.** Arnau and Gebe read the table. Pass: each of the five findings has one agreed limit, the shock rule one mana
  limit, and no FIX or WATCH fires on the sim, or a ruling says why it may (roadmap D14).

## As built

- Started from `25e913a`, all checks green.
- The script takes the first log as the sim. A held finding and the Windfury gap fire on the pull's longest one.
- Every limit fires at or above its value, Flame Shock below it.
- The table's intro says why Amethrax pull 9 has more casts than possible (log.md).

## Verification log

- 2026-12-23 PASS (session model), 0 gaps fixed
- 2026-12-23 Gate: Arnau set the limits (plan.md D8), none fires on the sim. Open questions answered (plan.md).
