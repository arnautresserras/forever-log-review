---
id: T09
title: Enhancement timeline
status: done
size: M
depends_on: [T07]
verifier: default
---

# T09 — Enhancement timeline

## Outcome

An Enhancement pull has a stored timeline and the view the pull card draws from it.

## Context files

- `src/specs/deep-sub/timeline.ts`: `Timeline`, `buildTimelines`; `timeline-view.ts`
- `src/timeline.ts`: the view types, `timelineView`; `src/pull.tsx`: `TimelineChart`, `Legend`
- `src/styles.css`: the `.tl-` rules and the `.sw` swatches
- `src/specs/enhancement/`: the metric modules
- `scripts/timeline-check.ts`, `scripts/oracle.ts`: `check`

## Changes

- `enhancement/timeline.ts` stores rule-free primitives, seconds from pull start to 0.0001: `alive`, `adds`,
  `casts` {t, spell}, `auras` (Flame Shock on the boss), `buffs` {aura, from, to} (the three self buffs and Maelstrom Ready!),
  `maelstrom` {t, stacks} from Maelstrom Weapon (408505, doses 1–5), `mana` {t, mana, max, cost}, `totems` {t, spell},
  `procs` (times). What was up or down before the pull starts at 0; totems from before it keep a negative `t`. The shape is
  stored under schema 6 (**not reversible** once pushed).
- `enhancement/timeline-view.ts`:
  - Lanes: Stormstrike (tall), Lightning Bolt, Flame Shock, Earth Shock, Fire Nova, Other. Totem casts go on the totem lane
    only.
  - Windows: each Stormstrike hold, recomputed from the primitives on boss time; tier FIX at the finding's limit.
  - Totem lane (Arnau): an icon per drop and per Totemic Call, totems from before the pull at 0 s, a tick per Windfury proc,
    and each gap at or over the `windfury-gap` limit shaded.
  - Charts: Maelstrom stacks 0–5, with holds at or over the limit marked; mana in %, never below 0.
  - Rows: Flame Shock under "On boss", the three self buffs under "On you".
- Extend the shared view types with optional fields for the totem lane and the "On you" rows. Without them the SVG is
  byte-identical, so Deep Sub's goldens hold.
- `timeline-check.ts`: an Enhancement check, run by `npm run oracle` — cast counts, alive segments, Stormstrike and Maelstrom
  holds, longest Windfury gap, Flame Shock and self-buff uptimes agree with the report.

## Verify (agent)

1. The primitives agree with the checked report: `npm run oracle -- --strict`, then with `SPEC=enhancement`, `PLAYER` set to
   Gebe and `FIXTURE` set to each of `fixtures/WoWCombatLog-121426_211114.txt` and `fixtures/merged-raid.txt` — each exits 0
   with 0 timeline failures.
2. The view is right on `sim-enhancement.txt` and `edges.txt`: tests for the lane names, a pre-pull totem at 0, one tick per
   proc, a shaded gap only at or over the limit, a hold's tier, and mana never below 0.
3. Sparse pulls draw: a test that a pull with no mana sample, no totem and no proc renders with no `NaN` or `undefined`.
4. Deep Sub is unchanged: `git status --short test-logs/golden` — nothing.
5. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- None. Arnau sees it in T10.

## As built

- `Totemic Call` is itself a `SPELL_SUMMON`, so `totems` equals the report's list. `Totemic Recall` and `Call of the Elements`
  drop nothing, so their casts are in Other.
- The log writes `Maelstrom Ready!` as a cast: it is stored in `casts`, as the report counts it, and left out of the lanes.
- Every Stormstrike hold is drawn, but only one at the limit has its seconds above it; the rest are in the tooltip.
- `clip` moved from Deep Sub's `timeline.ts` to `src/core/pull.ts`. The check also covers totems and lowest and final mana.

## Verification log

- 2026-12-23 PASS (default), 1 gap fixed
