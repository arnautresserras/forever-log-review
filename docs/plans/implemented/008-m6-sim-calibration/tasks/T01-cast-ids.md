---
id: T01
title: "Spell IDs per cast: cast_ids and history schema 3"
status: done
size: M
depends_on: []
---

# T01 — Spell IDs per cast: `cast_ids` and history schema 3

## Outcome

Every pull in the oracle and in the TS report carries `cast_ids: {name: {id: count}}`. On the
fixture it shows Death Mark cast as 1316709 (rank 1). History stores it under schema 3, and
schema-1 and schema-2 records migrate with `cast_ids: null`.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D7, D8, Constraints.
- `oracle/reference_metrics.py`: the `SPELL_CAST_SUCCESS` branch that builds `casts` (spell name
  at `r[10]`, ID at `r[9]`) and the per-pull output dict.
- `src/specs/deep-sub/casts.ts`: `Cast`, `playerCasts`, `castMetrics`.
- `src/core/parse.ts`: the `Ev` fields, to find the spell ID.
- `src/history.ts`: `HISTORY_SCHEMA`, `PullRecord`, `migrate`, `parseImport`.
- `scripts/history.test.ts`: pins the schema and `Pull`'s top-level keys.
- `scripts/compare.ts`: how report keys are compared with the oracle.
- `docs/HANDOFF.md` §5, metric 4.

## Changes

- Python first (roadmap D3): each pull gains `cast_ids`. It counts every player
  `SPELL_CAST_SUCCESS` in the pull window, the same casts as `casts`, keyed by spell name, then by
  spell ID as a string. It appears even when empty (`{}`).
- TS: `Cast` gains `id: number`, and `castMetrics` returns `cast_ids` in the oracle's shape and key
  order.
- `src/history.ts`: `HISTORY_SCHEMA = 3`. `migrate` takes schema 1 and schema 2 to 3, setting
  `pull.cast_ids = null`; schema 1 also keeps no `timeline`, as today. The stored pull's type
  allows `cast_ids: … | null`. An import record whose `cast_ids` is neither `null` nor an object of
  objects of numbers is `bad-record`.
- `scripts/history.test.ts`: pins schema 3 and the new key, and tests both migrations.
- Run `npm run oracle` to regenerate `fixtures/oracle.json` and every `test-logs/*.oracle.json`.
  Commit the `test-logs/` ones.
- HANDOFF §5 metric 4 gains one sentence defining `cast_ids`.

## Verify (agent)

1. `npm run oracle -- --strict` exits 0.
2. `node -e "const o=require('./fixtures/oracle.json');console.log(o.pulls.some(p=>'1316709' in (p.cast_ids['Death Mark']??{})))"`
   prints `true`.
3. `grep -c '"cast_ids"' test-logs/*.oracle.json` prints a non-zero count for every file.
4. `grep -n "HISTORY_SCHEMA = 3" src/history.ts` prints a hit.
5. `npx vitest run --root . scripts/history.test.ts` passes, including a schema-2 → 3 case asserting
   `cast_ids === null`.
6. `npm run typecheck && npm run lint && npm test` exits 0.
7. `git ls-files fixtures` prints nothing.

## Verify (human)

None.

## As built

- The oracle writes each spell's IDs in ascending order, not first-cast order: a JS object always
  orders integer-like keys ascending, so this is the only order TS can match.
- `null` is allowed on the core `Pull` type itself (`castMetrics`), not only on the stored record:
  `nightReport` feeds stored pulls to `buildFindings` as a `Report`.

## Verification log

- 2026-12-17 task-verifier: PASS, 7/7 criteria, scope clean.
