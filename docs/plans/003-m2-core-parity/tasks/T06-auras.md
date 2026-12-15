---
id: T06
title: Aura uptimes, Deadly Poison and bleed context
status: done
size: M
depends_on: [T04]
---

# T06 — Aura uptimes, Deadly Poison and bleed context

## Outcome

The report matches the oracle on `uptime_pct`, `deadly` and `death_mark_bleed_ctx`, on the
fixture and on synthetic logs where Deadly is never applied and where it drops for each cause.

## Context files

- `oracle/reference_metrics.py`: `boss` lookup, `aura_on` / `aura_up`, the Deadly Poison block
  (`dp_*`, `swings`), `ctx` on each cast, and the report lines for these keys.
- `src/core/pull.ts` (`pullEvents`, `aliveSegments`, `overlap`), `src/specs/deep-sub/report.ts`,
  `src/specs/deep-sub/rules.json`.
- `scripts/make-test-logs.ts`.
- `docs/HANDOFF.md` §5 metrics 3, 6, 9.

## Changes

- `src/core/pull.ts`: add `bossGuid(events, enc)` = destination GUID of the first event in the
  pull whose destination name equals the encounter name (as the oracle).
- New `src/specs/deep-sub/auras.ts`, following the oracle's order of operations exactly. Only
  the player's aura events on the boss count:
  - Tracking by aura name: `SPELL_AURA_APPLIED` sets the start (overwriting an open one, as the
    oracle does), `SPELL_AURA_REMOVED` adds the alive overlap; still-open auras run to pull end.
    `uptime_pct` over `uptime_auras`, in that order, as % of alive time, 1 decimal.
  - `death_mark_bleed_ctx`: for each player Death Mark, the sorted names from
    `bleed_context_auras` that are open at that cast, joined with `+` (empty string if none),
    counted.
  - `deadly` with `deadly.aura`: stack-time area and time at `max_stacks`, both clipped to
    alive segments; `avg_stacks` (2 decimals), `pct_at_5` (1 decimal; the key name stays as the
    oracle's). `drops`: on re-application after a removal, `{at, off_s, cause}`, where cause is
    `movement` if the longest gap among the window start, the player's swings at the boss
    (`SWING_DAMAGE`, `SWING_MISSED`) in the last `swing_window_s`, and the removal is greater
    than `movement_gap_s`; otherwise `in_melee`.
- `scripts/make-test-logs.ts`: add `deadly-never` (no Deadly events at all) and `deadly-drops`
  (one drop while swinging steadily → `in_melee`; one drop after a 6 s swing gap → `movement`;
  stacks built with `SPELL_AURA_APPLIED_DOSE` up to 5; a Death Mark cast with Garrote and Rupture
  up). Regenerate and commit `test-logs/`.

## Verify (agent)

1. `npm run test-logs && npm run oracle`: exits 0; afterwards `git status --short test-logs`
   prints nothing.
2. `npm run oracle -- --strict 2>&1 | grep -E "not implemented .*\.(uptime_pct|deadly|death_mark_bleed_ctx)\b"`
   prints no hits.
3. `python -I -c "import json; p=json.load(open('test-logs/deadly-drops.oracle.json'))['pulls'][0]; print(sorted(d['cause'] for d in p['deadly']['drops']), p['death_mark_bleed_ctx'])"`
   prints `['in_melee', 'movement']` and a dict with a `Garrote+Rupture` key.
4. `python -I -c "import json; p=json.load(open('test-logs/deadly-never.oracle.json'))['pulls'][0]; print(p['deadly'])"`
   prints `{'avg_stacks': 0.0, 'pct_at_5': 0.0, 'drops': []}`.
5. `npm run typecheck && npm run lint && npm test` exits 0. `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

## Verification log

- 2026-12-15 task-verifier: PASS (5/5).
