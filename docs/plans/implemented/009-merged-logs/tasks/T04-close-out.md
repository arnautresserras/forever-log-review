---
id: T04
title: Check on Gebe's merged log and close out
status: done
size: S
depends_on: [T03]
---

# T04 — Check on Gebe's merged log and close out

## Outcome

On Arnau's PC, the oracle and the TS core agree on Gebe's merged file, its reviewed pulls equal the
hand-split file's, and the docs record that a log can hold several runs.

## Context files

- `scripts/oracle.ts` — `FIXTURE=` and `PLAYER=` overrides.
- `docs/HANDOFF.md` — §4 log format (the `ENCOUNTER_START` line).
- `docs/plans/ROADMAP.md` — Changes.
- `docs/plans/009-merged-logs/plan.md` — this plan, to close.

## Changes

- Arnau puts Gebe's original file at `fixtures/merged-raid.txt` and his hand-split file at
  `fixtures/split-raid.txt` (gitignored, roadmap D1).
- HANDOFF §4: one file can hold several runs, because Forever logs while Advanced Combat Logging is
  on. `ENCOUNTER_START`'s size is 5 in dungeons. The review keeps only raid pulls the player is
  in, and lists the rest as left out (plan 009 D1).
- ROADMAP Changes: one line for plan 009, which replaces plan 003 D6. The open question on
  hand-picking pulls moves to ROADMAP Open questions.
- When every task is `done`, move `docs/plans/009-merged-logs/` to `docs/plans/implemented/` and
  fix the relative links in its `plan.md` and in ROADMAP.

## Verify (agent)

Criteria 1–3 run only on Arnau's PC, where `fixtures/` exists.

1. `npm run oracle -- --strict` — exits 0 on the default fixture and every `test-logs/` file.
2. `FIXTURE=fixtures/merged-raid.txt npm run oracle -- --strict` — exits 0 with 0 mismatches.
3. `python -I oracle/reference_metrics.py fixtures/merged-raid.txt Karg-Threepeaks-PvP-EU > fixtures/m.json && python -I oracle/reference_metrics.py fixtures/split-raid.txt Karg-Threepeaks-PvP-EU > fixtures/s.json && node -e "const a=require('./fixtures/m.json'),b=require('./fixtures/s.json');console.log(JSON.stringify(a.pulls)===JSON.stringify(b.pulls),a.left_out.every(l=>l.reason==='not-raid'))"`
   — prints `true true`.
4. `git ls-files fixtures` — prints nothing.
5. `grep -n "several runs" docs/HANDOFF.md` — one hit.
6. `grep -n "009" docs/plans/ROADMAP.md` — at least one hit in Changes.

## Verify (human)

none

## As built

- `scripts/oracle.ts` caches a `FIXTURE=` or `PLAYER=` run's oracle output in
  `<fixture>.<player>.oracle.json` instead of the shared `fixtures/oracle.json`, which had made
  criterion 2 compare against the default fixture's output (Arnau's call; see plan.md "Found while
  working").
- The two logs came from `fixtures/reviews/` and were copied to `fixtures/merged-raid.txt` and
  `fixtures/split-raid.txt`.

## Verification log

- 2026-12-21 — FAIL — criterion 2: 914 mismatches from the shared oracle cache; the other 5 met.
- 2026-12-21 — PASS — all 6 agent criteria met after the per-fixture cache. Its two gaps (a fixture
  not ending in `.txt` became its own cache path; `PLAYER=` was not keyed) were then closed, and
  criteria 1–2, typecheck and lint rerun green.
