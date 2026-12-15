---
id: T02
title: Whole-log CP model and per-pull cp_check
status: done
size: M
depends_on: [T01]
---

# T02 — Whole-log CP model and per-pull cp_check

## Outcome

The oracle rebuilds combo points across the whole log, so each pull starts with the CP carried
from before `ENCOUNTER_START`. Every pull reports a `cp_check` that matches on all 197
in-encounter finishers of the fixture.

## Context files

- `oracle/reference_metrics.py` — event loading (top), per-pull loop, `cp` / `cp_timeline`,
  `SPELL_ENERGIZE` handling, `death_mark_waits`.
- `oracle/diff_oracle.py`, `fixtures/oracle.baseline.json` — from T01.
- `docs/HANDOFF.md` §5 (metrics 5, 6) and §7 (CP caveat).

## Changes

- CP model (plan D1): before the per-pull loop, walk all events of the player in log order with
  `cp = 0`: powerType-4 `SPELL_ENERGIZE` from the player adds the amount (cap 5); a player
  `SPELL_CAST_SUCCESS` whose power types are `3|4` resets to 0; `UNIT_DIED` with dstGUID = player
  resets to 0. Record the CP value at each `ENCOUNTER_START`.
- Per pull: start `cp` at the recorded value and put `(st, cp)` as the first `cp_timeline` entry,
  so `cp_when_ready` sees it. Reset `cp` to 0 on the player's `UNIT_DIED` inside the pull. This
  has to run before the `if r[1] != ME: continue` line, because `UNIT_DIED` has an empty source.
- `cp_check` (plan D2): on each finisher inside the pull, compare `cp` before the reset with the
  CP element of powerCost. Output per pull
  `cp_check: {matched, total, misses: [{t_s, spell, rebuilt, spent}]}`, with `t_s` relative to
  pull start and rounded to 1 decimal.
- Nothing else in the output may change: finisher CP spent comes from powerCost and does not
  depend on the rebuild, and wait detection does not use CP either.
- HANDOFF.md: §5 metric 5 states the D1 model; §7 replaces "resets to 0 on any finisher. It
  hasn't been checked…" with the observed 271/271 result and the remaining limit (the check sees
  CP at finishers only; the 5-CP cap can mask a mid-sequence error).

## Verify (agent)

1. `npm run oracle` — exits 0; `fixtures/oracle.json` regenerated.
2. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); c=[p['cp_check'] for p in d['pulls']]; print(sum(x['matched'] for x in c), sum(x['total'] for x in c), sum(len(x['misses']) for x in c))"`
   — prints `197 197 0`.
3. `python -I oracle/diff_oracle.py fixtures/oracle.baseline.json fixtures/oracle.json` — every
   `changed` line's path ends in `.cp_when_ready`, and there are 14 `added … .cp_check` lines. Any
   other line must belong to a key named in a T03, T04 or T05 task that has already landed.
4. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); w=[x for p in d['pulls'] for x in p['death_mark_waits']]; print(len(w), sum(x['rupture_while_ready'] for x in w))"`
   — prints `63 35`.
5. `grep -n "271" docs/HANDOFF.md` — at least one hit in §7.
6. `git diff --stat main -- src` — empty; `git ls-files fixtures` prints nothing.

## Verify (human)

none

## As built

- No `cp_when_ready` value changed (diff: 0 changed, 14 added). This is expected. A wait is
  measured from 10 s after a Death Mark, a finisher that resets CP, and `same_life` drops waits
  that span a death. So the carried start CP and the reset on death never reach it.
- A finisher now resets CP whenever its power types are `3|4`, even if it spent 0 (per D1). The
  old code reset only when the spend was non-zero. This changes nothing on the fixture.

## Verification log

- 2026-12-15 task-verifier vs main (working tree): PASS, 6/6 criteria. `197 197 0`, `63 35`,
  diff 0 changed / 14 added `cp_check` / 0 removed; 271/271 reproduced independently.
