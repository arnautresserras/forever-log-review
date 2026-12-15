---
id: T01
title: "Oracle keys: encounter_id, alive_segments, ready_4cp_s"
status: done
size: M
depends_on: []
---

# T01 — Oracle keys: encounter_id, alive_segments, ready_4cp_s

## Outcome

The oracle and the TS report both emit `encounter_id`, `alive_segments` and, on each Death Mark
wait, `ready_4cp_s`. The gate matches them on the fixture and on every synthetic log.

## Context files

- `oracle/reference_metrics.py`: `alive_segments`, the per-pull loop, `cp_timeline`, `dm_waits`
  and the per-pull `dict(...)` that builds the report.
- `oracle/diff_oracle.py`: compares two oracle outputs.
- `src/specs/deep-sub/report.ts`, `src/specs/deep-sub/lives.ts`, `src/specs/deep-sub/cp.ts`,
  `src/specs/deep-sub/num.ts`.
- `src/core/pull.ts`: `aliveSegments`, `Segment`.
- `scripts/make-test-logs.ts`, `scripts/testlog.ts`, `scripts/test-logs.test.ts`.
- `docs/HANDOFF.md` §5, metrics 1 and 5.

## Changes

- **Oracle first** (roadmap D3), in `reference_metrics.py`:
  - **`encounter_id`:** a per-pull string, the ID from `ENCOUNTER_START`, as written in the log.
  - **`alive_segments`:** the pull's existing `segs`, as `[[round(a - st, 1), round(b - st, 1)], …]`.
    This includes the oracle's rule that a rez's segment starts at the player's first
    `SPELL_CAST_SUCCESS` after it.
  - **`ready_4cp_s` on each `dm_waits` entry:**
    - Start the CP at `ready` from `cp_when_ready`.
    - Walk the `cp_timeline` points with `ready < t < casts[b]['t']`, in list (log) order.
    - Sum the time spent at CP ≥4 between `ready` and the next Death Mark's time.
    - Round to 1 decimal (plan D3).
- Keep a copy of `fixtures/oracle.json` before the change. Then run
  `python -I oracle/diff_oracle.py <old> fixtures/oracle.json`. It must report only added keys,
  no changed values. Note the result in As built.
- **TS parity:** add the same three keys in `report.ts`/`lives.ts`/`cp.ts`, using the existing
  `segs` and the CP timeline in `cpMetrics`. Rounding goes through `num.ts`, as for every other
  key.
- **`scripts/make-test-logs.ts`:** add a `dm-ready-cp` scenario. It needs:
  - a Death Mark wait that starts at <4 CP and crosses to ≥4 CP partway through, so
    `0 < ready_4cp_s < wait_s`;
  - a wait with a Rupture inside it, after reaching 4 CP, so the CP drops back to 0 before the
    Death Mark;
  - a wait at ≥4 CP from the start, so `ready_4cp_s == wait_s`.

  Then run `npm run test-logs && npm run oracle` and commit `test-logs/`.
- **`docs/HANDOFF.md` §5:**
  - Metric 1 gains `alive_segments` and `encounter_id`.
  - Metric 5 gains `ready_4cp_s` and its definition.
  - Section 6's headline table is unchanged.

## Verify (agent)

1. `npm run test-logs && npm run oracle -- --strict` exits 0. Afterwards
   `git status --short test-logs` prints nothing.
2. Run `python -I -c "import json; d=json.load(open('fixtures/oracle.json',encoding='utf8')); p=d['pulls'][13]; print(p['encounter_id'], p['alive_segments'][0][1], len(p['alive_segments']), all('ready_4cp_s' in w for q in d['pulls'] for w in q['death_mark_waits']))"`.
   It prints `3491 66.1 2 True`.
3. Run `python -I -c "import json; w=[w for p in json.load(open('test-logs/dm-ready-cp.oracle.json'))['pulls'] for w in p['death_mark_waits']]; print(any(0 < x['ready_4cp_s'] < x['wait_s'] for x in w), any(x['ready_4cp_s'] == x['wait_s'] for x in w), any(x['rupture_while_ready'] and x['ready_4cp_s'] > 0 for x in w))"`.
   It prints `True True True`.
4. Run `python -I -c "import json; d=json.load(open('fixtures/oracle.json',encoding='utf8')); print(all(w['ready_4cp_s'] <= w['wait_s'] for p in d['pulls'] for w in p['death_mark_waits']))"`.
   It prints `True`.
5. `npm run typecheck && npm run lint && npm test` exits 0, and `git ls-files fixtures` prints
   nothing.

## Verify (human)

- On WCL for the 14 Dec fixture night, check:
  - pull 14's second `alive_segments` start, the battle-rez moment;
  - `ready_4cp_s` for three waits: pull 10's 25.1 s wait at 1 CP, pull 14's 13.6 s wait at
    5 CP, and one more of your choice.

  Pass: each matches what WCL shows within about 0.5 s.

## As built

- The 4 CP threshold is `death_mark_ready_cp: 4` in `rules.json` (and `SpecRules`), read by both
  oracle and TS, not a literal (CLAUDE.md: thresholds live in the rules config).
- `diff_oracle.py` old vs new fixture output: `0 changed · 91 added · 0 removed`.

## Verification log

- 2026-12-15, task-verifier vs 90867b6: PASS (criteria 1–5). Human check pending.
- 2026-12-15, human (Arnau): PASS. Pull 14 rez and three ready_4cp_s values match WCL.
