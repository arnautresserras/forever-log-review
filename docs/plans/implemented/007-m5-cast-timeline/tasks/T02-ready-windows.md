---
id: T02
title: Ready windows and invariants
status: done
size: M
depends_on: [T01]
---

# T02 — Ready windows and invariants

## Outcome

`readyWindows(timeline, spec)` derives every Death Mark ready window from the stored primitives and
the current rules, and the invariant check proves each window matches the oracle-checked
`death_mark_waits` on `test-logs/` and on the fixture.

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: D4, D9, and the risk on rounding.
- `src/specs/deep-sub/timeline.ts`: `Timeline`, from T01.
- `src/specs/deep-sub/cp.ts`: `cpMetrics`, the rule this must reproduce.
- `src/specs/deep-sub/rules.ts`, `src/specs/deep-sub/rules.json`: `cooldowns_s`,
  `death_mark_wait_min_s`, `death_mark_ready_cp`, `tracked_finishers`.
- `src/core/pull.ts`: `sameLife`.
- `scripts/timeline-check.ts`, `scripts/timeline.test.ts`: from T01.

## Changes

- `src/specs/deep-sub/timeline.ts`: add
  `export interface ReadyWindow { ready: number; cast: number; cpAtReady: number; held: [number, number][]; between: { t: number; spell: string }[] }`
  and `readyWindows(t: Timeline, spec: SpecRules): ReadyWindow[]` (D4):
  - Over consecutive `Death Mark` casts `a`, `b` in `t.casts`: `ready = a.t + spec.cooldowns_s['Death Mark']`.
    Keep the pair only if `sameLife(t.alive, a.t, b.t)` and `b.t − ready ≥ spec.death_mark_wait_min_s`.
  - `cpAtReady`: the `t.cp` point with the latest `t ≤ ready`, the larger `cp` on a tie.
  - `held`: walking `t.cp` points with `ready < p.t < b.t` in order, the spans during which CP was
    ≥ `spec.death_mark_ready_cp`, ending at `b.t`.
  - `between`: casts with `ready < c.t < b.t`, in order.
  - No spell name other than `'Death Mark'` is typed. The Rupture highlight is "a
    `tracked_finishers` spell other than Death Mark" (roadmap D5).
- `scripts/timeline-check.ts`: add the window invariants of D9 per pull. The window count equals
  `death_mark_waits.length`. Pairwise, `cast − ready` is within 0.1 of `wait_s`, `cpAtReady`
  equals `cp_when_ready`, and the sum of `held` is within 0.1 of `ready_4cp_s`. `between` holds
  a tracked finisher other than Death Mark exactly when `rupture_while_ready` is true.
- `scripts/timeline.test.ts`: on `dm-ready-cp.txt`, some window has a non-empty `held`, and
  `readyWindows` with `death_mark_wait_min_s` raised to 1000 returns `[]` for every pull. That
  shows the rules are read, not copied.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0.
2. `npm run oracle` exits 0 with `failures 0` on every `timelines` line, the fixture included.
3. `grep -n "'Rupture'" src/specs/deep-sub/timeline.ts` prints nothing.
4. `grep -nE "\b(10|1\.5|4)\b" src/specs/deep-sub/timeline.ts` shows no rule threshold typed as a
   literal (roadmap D5); any hit is explained in As built.
5. `git diff <base> -- oracle src/specs/deep-sub/cp.ts` prints nothing.

## Verify (human)

None.

## As built

- `ready` and the wait compared with `death_mark_wait_min_s` are `round4`'d, so float noise in
  the sum does not move a stored 0.0001 s point across `ready`.
- `between` is the casts logged between the two Death Marks with `c.t > ready`, as `cpMetrics`
  takes them, rather than `ready < c.t < b.t`: a cast logged before `b` at the same time counts.

## Verification log

- 2026-12-16 BLOCKED (task-verifier, base 244d7dd, cloud session without `fixtures/`): 1, 3–5 pass
  (107 tests; the one criterion-4 hit is a comment, explained in As built). 2: `npm run oracle`
  exits 2 without the fixture. Every test log's windows match `death_mark_waits` in `npm test`, and a
  stand-in run printed `failures 0` on every line. Needs a local run with the fixture.
- 2026-12-16 PASS (task-verifier, base 244d7dd, local with `fixtures/`, after D2 moved to
  0.0001 s): 1–5 pass. 2: fixture `mismatches 0` and `timelines 14 pulls · 95 KB · failures 0`;
  every test log `failures 0`. 4: the grep now has no hits.
