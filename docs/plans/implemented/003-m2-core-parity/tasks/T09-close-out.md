---
id: T09
title: Bad-pull errors, benchmark and strict close-out
status: done
size: M
depends_on: [T05, T06, T07, T08]
---

# T09 — Bad-pull errors, benchmark and strict close-out

## Outcome

Every oracle key matches strictly on the fixture and the synthetic logs, CI compares strictly,
pulls the oracle cannot handle raise typed errors, `npm run bench` meets the 3 s budget, and the
docs record M2 as done.

## Context files

- `src/specs/deep-sub/report.ts`, `src/core/parse.ts` (`LogError`), `src/core/pull.ts`
  (`raidMembers`).
- `scripts/oracle.ts`, `scripts/test-logs.test.ts`, `scripts/make-test-logs.ts`,
  `scripts/rules.ts`.
- `package.json`, `CLAUDE.md` (Commands section).
- `docs/HANDOFF.md` §7, `docs/plans/ROADMAP.md` (M2 row, Changes).

## Changes

- `buildReport` (plan D6): a pull with no `COMBATANT_INFO` throws
  `LogError('no-combatant-info', {pull})`. A pull whose raid members do not include the player
  throws `LogError('player-not-in-pull', {pull})`. Check both before any metric of that pull.
- `scripts/make-test-logs.ts`: add `test-logs/errors/no-combatant-info.txt` and
  `test-logs/errors/player-not-in-pull.txt`.
- `scripts/test-logs.test.ts`: compare strictly.
- New `scripts/bench.ts` (`npm run bench`, local only, needs the fixture like the oracle runner):
  3 runs of stream-read → `createParser` → `finish` → `detectRogues` → `findPlayer` →
  `buildReport`, timed with `performance.now()`. Print each run and `median <n> ms`; exit 1 if
  the median exceeds 3000 (roadmap D10).
- `docs/HANDOFF.md` §7: add the recap caveat (plan D9): a death less than 6 s after the pull
  starts shows only the hits since the pull started.
- `CLAUDE.md` Commands: add `npm run bench` (local, fixture needed, ≤3000 ms median) and
  `npm run test-logs` (regenerates `test-logs/`; `npm run oracle` refreshes their
  `.oracle.json`, which are committed and compared in CI).
- `docs/plans/ROADMAP.md`: M2 status `done`, plan link to `implemented/003-m2-core-parity/`, a
  Changes line with the bench median. Then set this plan's tasks to done and move the folder to
  `docs/plans/implemented/`.

## Verify (agent)

1. `npm run test-logs && npm run oracle -- --strict`: exits 0, and every summary line shows
   `mismatches 0` and `not implemented 0`. Afterwards `git status --short test-logs` prints
   nothing.
2. `grep -n "strict\|true" scripts/test-logs.test.ts`: the `compare` call passes `true`.
   `npx vitest run --root . scripts/test-logs.test.ts` passes, including one error-log test
   each for `advanced-logging-off`, `no-combatant-info` and `player-not-in-pull`.
3. `npm run bench`: exits 0 and prints `median <n> ms` with n ≤ 3000.
4. `grep -n "npm run bench" CLAUDE.md && grep -n "npm run test-logs" CLAUDE.md`: one hit each.
   `grep -n "6 s" docs/HANDOFF.md`: a hit in §7 about the recap.
5. `grep -n "| M2 |" docs/plans/ROADMAP.md`: the row shows `done` and links
   `implemented/003-m2-core-parity/`. `test -d docs/plans/implemented/003-m2-core-parity`
   succeeds.
6. `npm run typecheck && npm run lint && npm test && npm run build` exits 0. `git ls-files fixtures`
   prints nothing.

## Verify (human)

none

## As built

- `npm run bench` median 880 ms (runs 880, 883, 774 ms; 87,260 kept events).
- The oracle does not crash on `errors/no-combatant-info.txt` (plan Found while working); the TS
  still raises the D6 error there.

## Verification log

- 2026-12-15 task-verifier: PASS (6/6; bench median 798 ms on its run). Flagged the D6 premise, now an open question.
