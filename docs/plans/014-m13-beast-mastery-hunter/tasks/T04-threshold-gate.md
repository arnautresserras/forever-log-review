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

Arnau has one table with the sim beside every raid pull of the hunter, and has set each limit from it.

## Context files

- `oracle/enhancement_table.py`: whole file, the pattern to follow
- `docs/HANDOFF.md`: §5, "Beast Mastery metrics"

## Changes

- New `oracle/beast_mastery_table.py`, with the same arguments and rules as `enhancement_table.py`: the sim first, pulls
  named by log number and boss, never by player. Leave the Enhancement script as it is.
- Columns: length, boss time; Auto Shots, longest gap, gap seconds per boss minute; Serpent Sting %, affordable down time;
  Bestial Wrath and Rapid Fire first use and longest affordable hold; hawk slot idle per minute; Aimed Shot top and low
  casts, idle per minute at 75 and 310 mana; pet deaths, longest pet gap, pet and hawk damage %; lowest and final mana
  %, mana items; Hunter's Mark %.
- Under it, for each finding, how many raid pulls and whether the sim fires at three candidate limits:
  - longest Auto Shot gap 5, 8, 12 s, and gap time 5, 10, 15 s per minute;
  - Serpent Sting under 60, 70, 80%, with unaffordable time left out of the pull's time;
  - longest affordable hold of Bestial Wrath or Rapid Fire 10, 20, 30 s;
  - hawk slot idle 10, 20, 30 s per minute;
  - Aimed Shot idle 10, 20, 30 s per minute, at 75 and at 310 mana;
  - pet deaths 1 or more; longest pet gap 5, 10, 15 s.
- List every pet death with its pull, time and last hit taken, so Arnau can rule on whether it was avoidable.
- Write it to `fixtures/beast-mastery-review.md`, which is gitignored, from the sim log,
  `fixtures/WoWCombatLog-121426_211114.txt` and `fixtures/split-raid.txt`.
- After the gate, record the limits and the answers to plan.md's open questions in plan.md. The tasks after the gate need
  their own planning session.

## Verify (agent)

1. The table is complete: `fixtures/beast-mastery-review.md` has 1 sim row and one row per Beast Mastery pull the oracle
   reports on the two raid logs.
2. Its numbers are the oracle's: for the sim row and two raid rows, every cell equals the oracle's JSON, rounded.
3. A failed oracle run stops it: the script given a player who is not in the log exits non-zero and writes no file.
4. Nothing private is tracked: `git ls-files fixtures` — prints nothing; the diff holds no real player name.

## Verify (human)

- **Gate.** Arnau reads the table. Pass: each finding in plan.md D5 has one agreed limit, every open question in plan.md is
  answered, and no FIX or WATCH fires on the sim, or a ruling says why it may (roadmap D14).

## As built

- One more column, "Sting % judged": the uptime the Serpent Sting finding uses, with unaffordable time left out.
- First use is rebuilt from rounded oracle values, so it can be 0.1 s off the log.

## Verification log

- 2026-12-24 PASS (default model), 1 gap fixed
- 2026-12-24 gate PASS (Arnau): all proposed limits and answers accepted, plan.md D11–D15
