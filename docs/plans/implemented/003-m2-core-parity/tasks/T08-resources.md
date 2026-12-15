---
id: T08
title: Energy and wasted resources
status: done
size: S
depends_on: [T04]
---

# T08 — Energy and wasted resources

## Outcome

The report matches the oracle on `energy_capped_s`, `energy_wasted` and `cp_wasted`, on the
fixture and on a synthetic log with energy capping and over-energize.

## Context files

- `oracle/reference_metrics.py`: `energy_samples`, `energy_waste`, `cp_waste`, `capped`, and the
  report lines for these keys.
- `src/specs/deep-sub/report.ts`, `src/core/pull.ts`,
  `src/specs/deep-sub/rules.json`.
- `scripts/make-test-logs.ts`.
- `docs/HANDOFF.md` §5 metric 8.

## Changes

- New `src/specs/deep-sub/resources.ts`:
  - Energy samples: the player's `SPELL_CAST_SUCCESS` and `SWING_DAMAGE` in the pull whose
    first power type is `3`, sampling the first `curPower` element.
  - `energy_capped_s`: sum of `t2 − t1` over consecutive samples both `≥ energy_cap` whose
    interval overlaps an alive segment at all (the oracle adds the whole interval, not the
    overlap), 1 decimal.
  - `energy_wasted`: sum of `over` on the player's powerType-3 `SPELL_ENERGIZE`, rounded to an
    integer the way Python's `round` does (half to even).
  - `cp_wasted`: sum of `over` on the player's powerType-4 `SPELL_ENERGIZE` with `over > 0`, by
    source spell name (a float per name, as in the oracle).
- `scripts/make-test-logs.ts`: add `resources`: three consecutive casts at 100 energy, a
  Thistle Tea ("Restore Energy", 9512) energize with over-energize, and a CP energize past the
  cap with `over > 0`. Regenerate and commit `test-logs/`.

## Verify (agent)

1. `npm run test-logs && npm run oracle`: exits 0; afterwards `git status --short test-logs`
   prints nothing.
2. `npm run oracle -- --strict 2>&1 | grep -E "not implemented .*\.(energy_capped_s|energy_wasted|cp_wasted)\b"`
   prints no hits.
3. `python -I -c "import json; p=json.load(open('test-logs/resources.oracle.json'))['pulls'][0]; print(p['energy_capped_s'] > 0, p['energy_wasted'] > 0, len(p['cp_wasted']) > 0)"`
   prints `True True True`.
4. `npm run typecheck && npm run lint && npm test` exits 0. `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

## Verification log

- 2026-12-15 task-verifier: PASS (4/4); the scenario's third full-energy sample was a swing, now a cast.
