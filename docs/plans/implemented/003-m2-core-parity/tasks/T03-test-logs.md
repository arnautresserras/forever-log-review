---
id: T03
title: Synthetic test logs and the gate over them
status: done
size: M
depends_on: [T02]
---

# T03 — Synthetic test logs and the gate over them

## Outcome

Synthetic logs with fake names are generated into `test-logs/`. `npm run oracle` runs the oracle
on each one and compares it with the TS report, and CI runs the same comparison against the
committed oracle output (plan D5).

## Context files

- `scripts/oracle.ts`, `scripts/compare.ts`, `scripts/compare.test.ts`: the gate.
- `scripts/rules.ts`, `src/core/parse.ts`, `src/specs/deep-sub/report.ts`: from T02.
- `oracle/reference_metrics.py`: what a log needs so the oracle does not crash (player line,
  an event whose destination name equals the encounter name, player damage to the boss, alive
  time > 0, `COMBATANT_INFO` with the player).
- `docs/HANDOFF.md` §4: line format and field indexes.
- `package.json`: scripts.

## Changes

- New `scripts/testlog.ts`: a line builder, e.g. `header()`, `encounterStart()`,
  `combatant()`, `cast()`, `damage()`, `swing()`, `energize()`, `aura()`, `died()`, `res()`,
  emitting full advanced-format lines (19-field block, correct indexes, pipe-joined power on
  finishers) with timestamps as offsets in seconds from a base time. Defaults fill fields the
  metrics do not read.
- New `scripts/make-test-logs.ts` (`npm run test-logs`): writes each scenario to
  `test-logs/<name>.txt` with `\n` line endings. Names: player `Testrogue-Realm-EU`, others
  `Test<class>-Realm-EU`. Encounter Chillhowl (3491, instance 3052), so
  `rules/encounters/barrow-deeps.json` applies. This task adds one scenario, `basic`: one
  pull, player plus one other member, a few player casts and boss hits.
- Error scenarios go to `test-logs/errors/<code>.txt`, the file name being the expected
  `LogError` code. This task adds `advanced-logging-off.txt`.
- `scripts/oracle.ts`: after the fixture, for every `test-logs/*.txt`, always regenerate
  `test-logs/<name>.oracle.json` with the oracle (player `Testrogue-Realm-EU`), then compare.
  Print one summary line per log prefixed with its file name; in `--strict`, list not-implemented
  keys per log. Exit non-zero if any log fails.
- New `scripts/test-logs.test.ts` (runs in CI, no Python): for every `test-logs/*.txt`, parse,
  `findPlayer`, `buildReport`, and `compare` with its committed `.oracle.json`, non-strict
  (T09 makes it strict). For every `test-logs/errors/*.txt`, expect a `LogError` whose `code`
  equals the file's base name.
- Commit `test-logs/` (logs and oracle JSON).

## Verify (agent)

1. `npm run test-logs && git status --short test-logs` prints nothing (generator output
   committed and deterministic).
2. `npm run oracle` exits 0 and prints a summary line naming `basic.txt` with `mismatches 0`.
   Then `git status --short test-logs` prints nothing.
3. `npx vitest run --root . scripts/test-logs.test.ts` passes with at least 2 tests (one
   per log in `test-logs/` and `test-logs/errors/`).
4. `grep -rhoE '"[^"]+-[^"]+-[A-Z]{2}"' test-logs | sort -u` prints only names that start with
   `"Test`.
5. `npm run typecheck && npm run lint && npm test` exits 0. `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

- `scripts/oracle.ts` writes all oracle output with `\n` line endings (Python writes `\r\n` on Windows).

## Verification log

- 2026-12-15 task-verifier: PASS (5/5).
