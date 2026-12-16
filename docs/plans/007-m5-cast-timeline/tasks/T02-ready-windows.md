---
id: T02
title: Ready windows and invariants
status: todo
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

## Verification log
