---
id: T05
title: CP model, cp_check and Death Mark waits
status: done
size: M
depends_on: [T04]
---

# T05 — CP model, cp_check and Death Mark waits

## Outcome

The report matches the oracle on `cp_check` and `death_mark_waits`, and the combo-point rule
lives once in TS (in Python it lives twice, per M1's Found while working).

## Context files

- `oracle/reference_metrics.py`: `is_finisher`, the whole-log CP pre-walk (`cp_at_start`),
  the per-pull `cp` / `cp_timeline` / `cp_check` handling, `dm_waits`.
- `src/core/pull.ts`, `src/specs/deep-sub/report.ts`, `src/specs/deep-sub/rules.json`.
- `scripts/testlog.ts`, `scripts/make-test-logs.ts`.
- `docs/HANDOFF.md` §5 metric 5, §7 CP caveat.

## Changes

- New `src/specs/deep-sub/cp.ts`: one walk over the player's events across the **whole log**
  (not per pull), in log order: the player's `UNIT_DIED` (as destination) → 0; the player's
  powerType-4 `SPELL_ENERGIZE` → `min(cp_cap, cp + amount)`; the player's
  `SPELL_CAST_SUCCESS` with power types `3|4` (a finisher) → record `{t, spell, rebuilt: cp,
  spent: CP element of powerCost}`, then 0. It yields the timeline of `(t, cp)` points the
  oracle's per-pull `cp_timeline` would hold (pull start, each player cast, each CP energize,
  each death) and the finisher records. Implement the rule once; per-pull values are slices
  of this walk.
- `cp_check` per pull: `{matched, total, misses: [{t_s, spell, rebuilt, spent}]}` over the
  finishers inside the pull; `t_s` relative to pull start, 1 decimal.
- `death_mark_waits` per pull, as the oracle: for consecutive Death Mark casts in the same life,
  `ready = previous + cooldown`; skip when `next − ready < death_mark_wait_min_s`;
  `wait_s` (1 decimal), `cp_when_ready` = CP at the latest timeline point at or before `ready`
  (oracle takes `max((t, cp))`, so on equal `t` the larger CP wins; 0 if none),
  `casts_while_ready` = spells cast after `ready` and before the next Death Mark, and
  `rupture_while_ready`.
- `scripts/make-test-logs.ts`: add `cp-carry`: a 2-CP Premeditation energize before
  `ENCOUNTER_START` that the first in-pull finisher spends; a death that resets CP; an
  energize that would exceed the cap; one finisher whose powerCost disagrees with the rebuild
  (so `misses` is non-empty); and two Death Marks with a ≥1.5 s wait and a Rupture inside it.
  Regenerate and commit `test-logs/`.

## Verify (agent)

1. `npm run test-logs && npm run oracle`: exits 0; afterwards `git status --short test-logs`
   prints nothing.
2. `npm run oracle -- --strict 2>&1 | grep -E "not implemented .*\.(cp_check|death_mark_waits)\b"`
   prints no hits.
3. `python -I -c "import json; p=json.load(open('test-logs/cp-carry.oracle.json'))['pulls'][0]; c=p['cp_check']; print(c['total'] > c['matched'] > 0, len(c['misses']) == c['total'] - c['matched'], any(w['rupture_while_ready'] for w in p['death_mark_waits']))"`
   prints `True True True`.
4. `grep -rn "cp_cap" src/specs/deep-sub/*.ts | wc -l` prints `1` or more, and
   `grep -rnE "min\(5|Math\.min\(5" src/specs` prints no hits.
5. `npm run typecheck && npm run lint && npm test` exits 0. `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

- Also fixed T04's rounding: `num.ts` `pyRound` rounds as CPython (plan Found while working), with
  `num.test.ts`.

## Verification log

- 2026-12-15 task-verifier: PASS (5/5).
