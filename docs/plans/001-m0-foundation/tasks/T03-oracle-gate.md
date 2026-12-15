---
id: T03
title: "Oracle gate: npm run oracle compares TS core with the Python oracle"
status: done
size: M
depends_on: [T02]
---

# T03 — Oracle gate: `npm run oracle` compares TS core with the Python oracle

## Outcome

`npm run oracle` regenerates the Python oracle when needed, runs the TS core in Node on the
fixture, compares the two, and exits 0 with zero mismatches on the keys M0 implements
(`player`, `guid`, and per pull `pull`, `encounter`, `kill`, `duration_s`).

## Context files

- `oracle/reference_metrics.py` — output shape; encounter slicing (lines 29–35); `ME` lookup
  (line 27); `duration_s` rounding (line 154).
- `src/core/line.ts`, `src/core/line.test.ts` — from T02.
- `docs/research/fixture-and-oracle.md` — fixture facts (14 pulls, run time).
- `docs/research/environment.md` — Python is `python` on this PC.

## Changes

- `src/core/report.ts`: `buildReport(lines: Iterable<string>, playerName: string)` →
  `{ player, guid, pulls: [{ pull, encounter, kill, duration_s }] }`, matching the oracle:
  `guid` = srcGUID of the first event whose srcName equals `playerName`; pulls from
  `ENCOUNTER_START` / `ENCOUNTER_END` pairs, numbered from 1; `kill` = END field 5 is `"1"`;
  `duration_s` = END time − START time in seconds, rounded to 1 decimal. Uses `splitLine`.
  Pure (roadmap D4); `.ts` import extensions (plan D2).
- `scripts/compare.ts`: `compare(oracleText: string, actual: unknown, strict: boolean)` →
  `{ checked, mismatches: string[], notImplemented: string[], unexpected: string[] }`.
  Number type from the oracle text via the `JSON.parse` reviver's `context.source`: contains
  `.` or `e` → float, ±0.5; else exact (plan D3). Arrays compared index by index; length
  difference is a mismatch. Missing keys → `notImplemented`, fail only when `strict`; extra
  keys → `unexpected`, always fail (plan D4).
- `scripts/compare.test.ts` — synthetic JSON: float within 0.5 passes, 0.6 off fails;
  integer off by 1 fails; missing key passes non-strict and fails strict; extra key fails.
- `scripts/oracle.ts`, run as `"oracle": "node scripts/oracle.ts"`:
  - fixture path from `$FIXTURE`, default `fixtures/WoWCombatLog-121426_211114.txt`;
    player from `$PLAYER`, default `Karg-Threepeaks-PvP-EU`. Missing fixture → print
    `Oracle gate needs the private fixture at <path> (gitignored, see docs/plans/ROADMAP.md D2)`
    and exit 2.
  - Python = `$PYTHON`, else `python` on win32, else `python3`. Regenerate
    `fixtures/oracle.json` when it is missing or older than the fixture or
    `oracle/reference_metrics.py`.
  - Read the fixture line by line (`readline` over a stream), feed `buildReport`, compare,
    print `checked N · mismatches M · not implemented K · unexpected U`, then each mismatch
    path with both values. `--strict` flag passed through. Exit 1 on failure.
- Scripts and core must run under plain `node` (type stripping) — no `tsx`.

## Verify (agent)

1. `npm run oracle` — exits 0; summary shows `mismatches 0`, `unexpected 0`, and
   `checked` ≥ 58 (2 top-level + 14 pulls × 4 keys).
2. `npm run oracle -- --strict` — exits 1 (most keys are not implemented yet) and the
   not-implemented count is > 0.
3. `FIXTURE=fixtures/missing.txt npm run oracle; echo "exit=$?"` — prints the
   private-fixture message and `exit=2`.
4. `npm test` — exits 0 and includes `scripts/compare.test.ts` with at least 5 passing tests.
5. `npm run typecheck && npm run lint` — exit 0.
6. `git ls-files fixtures` — prints nothing.
7. `grep -c '"tsx"\|ts-node' package.json` — prints `0`.

## Verify (human)

none

## As built

- `compare()` also returns `ok`: the listed shape had no field for `strict` to affect.
- `tsconfig.node.json` `include` gained `scripts`, so `npm run typecheck` covers them.
- `oracle.ts` collects all fixture lines before `buildReport` (it is synchronous); M2 streaming
  needs an incremental form.

## Verification log

- 2026-12-15 task-verifier: PASS — 7/7 agent criteria; checked 58, mismatches 0, strict exit 1,
  missing fixture exit 2, 8 compare tests.
