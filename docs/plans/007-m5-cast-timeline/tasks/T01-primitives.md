---
id: T01
title: Timeline primitives from Facts
status: done
size: M
depends_on: []
---

# T01 — Timeline primitives from Facts

## Outcome

`buildTimelines(facts, guid, rules)` returns one rule-free `Timeline` per pull, the Worker posts it
with the review, and a shared invariant check proves the primitives agree with the report on
`test-logs/` (CI) and on the fixture (`npm run oracle`).

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: D1, D2, D9.
- `src/specs/deep-sub/report.ts`: `buildPull`, `PullCtx`, `Report`, `Pull`.
- `src/specs/deep-sub/cp.ts`: `cpWalk`, and how `cpMetrics` takes in-pull points.
- `src/specs/deep-sub/auras.ts`: the aura pairing to copy exactly.
- `src/specs/deep-sub/casts.ts`: `playerCasts`, `cpSpent`.
- `src/specs/deep-sub/num.ts`: `pyRound`.
- `src/core/pull.ts`: `pullEvents`, `aliveSegments`, `bossGuid`, `overlap`.
- `src/worker.ts`, `scripts/bench.ts`, `scripts/oracle.ts`.
- `scripts/test-logs.test.ts`: how a test parses a test log and finds `Testrogue-Realm-EU`.

## Changes

- `src/specs/deep-sub/timeline.ts` (new), pure:
  - `export interface Timeline { alive: [number, number][]; casts: { t: number; spell: string; cp: number }[]; cp: { t: number; cp: number }[]; auras: { aura: string; from: number; to: number }[]; deadly: { t: number; stacks: number }[] }` (D2).
  - `buildTimelines(facts: Facts, guid: string, rules: Rules): Timeline[]`, one per
    `facts.encounters`, in the same order as `buildReport`'s pulls. Every time is
    `round4(t − enc.start)`, the log's 0.0001 s resolution; `round4` is added to `num.ts` beside
    `round2`.
    - `alive`: `aliveSegments(pullEvents(facts, enc), enc, guid)`.
    - `casts`: `playerCasts(events, guid)`, with `cp` = `cpSpent`.
    - `cp`: first `{t: 0, cp: walk.atEvent.get(enc.first)}`, then the walk's points with
      `enc.first ≤ i ≤ enc.last`, as `cpMetrics` takes them. Call `cpWalk` once for all pulls.
    - `auras`: for each name in `spec.uptime_auras`, the player's auras on `bossGuid`, paired as
      `auraMetrics` pairs them: `SPELL_AURA_APPLIED` sets the open start (a second APPLIED
      restarts it), `SPELL_AURA_REMOVED` closes an open one, still open at the end closes at
      `enc.end`. Not clipped to alive time.
    - `deadly`: for `spec.deadly.aura` on the boss, `{t, stacks}` at each APPLIED (1),
      APPLIED_DOSE (`stacks`) and REMOVED (0).
- `scripts/timeline-check.ts` (new): `checkTimelines(report: Report, timelines: Timeline[], rules): string[]`
  returns one message per failed D9 invariant, naming pull and key. In this task: same length as
  `report.pulls`; casts per spell = `pull.casts`; each `alive` pair within 0.051 of
  `alive_segments`; for each `uptime_auras` name, `overlap` of its intervals with `alive` ÷
  `alive_s` × 100 within 0.5 of `uptime_pct` (skip when `alive_s` is 0).
- `scripts/oracle.ts`: after each log's compare, build timelines and print
  `<file>: timelines <n> pulls · <k> KB · failures <m>`, where KB is
  `JSON.stringify(timelines).length / 1024` rounded. Then print each failure, and exit non-zero if any.
- `scripts/timeline.test.ts` (new): on every `test-logs/*.txt`, `checkTimelines` returns `[]`;
  every `t`, `from` and `to` lies in `[0, duration_s + 0.01]` with at most 4 decimals; on
  `cp-carry.txt` the first `cp` point has `cp > 0`; on `deadly-drops.txt` some `deadly` entry has
  `stacks: 0`.
- `src/worker.ts`: the `review` message gains `timelines: Timeline[]`.
- `scripts/bench.ts`: call `buildTimelines` after `buildReport` inside the timed run.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0, and the output lists
   `scripts/timeline.test.ts`.
2. `npm run oracle` exits 0 and prints a `timelines` line with `failures 0` for the fixture and
   for each `test-logs/*.txt`. The fixture line says `14 pulls`.
3. `npm run bench` exits 0 (median ≤3000 ms).
4. `grep -n "timelines" src/worker.ts` shows it in the `review` message type and in the `post` call.
5. `grep -rnE "from '(\.\./){2}[a-z-]+\.tsx?'" src/specs` and
   `grep -rnE "from '\.\./[a-z-]+\.tsx?'" src/core` print nothing: the core and spec import nothing
   from `src/` (roadmap D4).
6. `git diff <base> -- oracle package.json package-lock.json` prints nothing.

## Verify (human)

None.

## As built

## Verification log

- 2026-12-16 BLOCKED (task-verifier, base 6802ecf, cloud session without `fixtures/`): 4–6 pass.
  1: typecheck, lint and tests exit 0 (106 tests), but Vitest's default reporter in a non-TTY shell
  names no files; `--reporter=verbose` shows every `scripts/timeline.test.ts` case passing.
  2, 3: `npm run oracle` and `npm run bench` exit 2 without the fixture. A stand-in run with a
  synthetic log in the fixture slot printed `failures 0` for every `test-logs/*.txt` and exited 0.
  Needs a local run with the fixture (`14 pulls`, `failures 0`, bench median ≤3000 ms).
- 2026-12-16 BLOCKED (task-verifier, base 6802ecf, local with `fixtures/`, after D2 moved to
  0.0001 s): 2–6 pass. 2: fixture `timelines 14 pulls · 95 KB · failures 0`, `mismatches 0`, every
  test log `failures 0`. 3: bench median 799 ms. 1: typecheck, lint and tests exit 0 (107 tests),
  and `--reporter=verbose` shows all 17 `scripts/timeline.test.ts` cases passing. It stays BLOCKED
  only because the default reporter in a non-TTY shell names no files (see plan.md "Found while
  working"). Arnau marked it done on this result.
