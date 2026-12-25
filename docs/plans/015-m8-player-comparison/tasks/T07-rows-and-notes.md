---
id: T07
title: Rows and notes as approved
status: done
size: M
depends_on: [T06]
verifier: default
---

# T07 — Rows and notes as approved

## Outcome

`compare` returns the approved rows, and pure code gives each gap its INFO or WATCH.

## Context files

- `src/wcl/compare.ts`; `scripts/wcl-compare.test.ts`
- `src/specs/deep-sub/rules.json`, `rules.ts`: `compare`
- `scripts/fetch-icons.ts`: `EXTRA`, `FIXED`, and where the rules files' spells are collected
- `scripts/wcl-gaps.ts`: the printed table

## Changes

- `compare` in `rules.json` becomes the only place that names these spells:
  - **slots**, each a name, an icon and the casts it counts: under cooldowns, "Racial" (Blood Fury, Eureka!, Elune's Light; icon Blood Fury); under
    consumables, "Frenzy Potion" (Frenzy, Major Frenzy, Greater Frenzy, Superior Frenzy Potion).
  - Ez-Thro Dynamite joins the consumables.
  - **steps**, `[info, watch]` per row, as the distance behind the median:

    | Row | INFO, WATCH |
    |---|---|
    | Garrote uptime, Rupture uptime | 5, 10 points |
    | Hemorrhage uptime | 3, 6 points |
    | Death Mark uptime | 10, 20 points |
    | Deadly Poison at 5 stacks | 20, 40 points |
    | Death Mark casts vs possible | 0.10, 0.20 |
    | Shank casts vs possible | 0.04, 0.15 |
    | Death Mark held at 4+ CP, s a minute | 2, 5 |
    | Ruptures while Death Mark ready, a minute | 0.5, 1 |
    | First Death Mark, s | 2, 5 |
    | Energy capped | 3, 6 points |
    | Wasted CP a minute | 1, 2 |
    | Hemorrhage casts a minute | 1.5, 3 |
    | Ghostly Strike casts a minute | 0.5, 1 |

  - **cast at all**: Premeditation is INFO when more than half of the kills cast it and the pull's rate is at most half the median, WATCH when the
    pull has none.
  - **used at all**: Restore Energy, Frenzy Potion and Goblin Sapper Charge are INFO when more than half of the kills used it and the pull did not.
- New pure function beside `compare`: the notes, WATCH first, then INFO, each in row order. A step is reached at exactly its value. Every other row,
  boss DPS and item level included, never gives a note. A null on either side gives none.
- Row order: score items, casts per minute, cooldowns, consumables, boss DPS, item level. A cast neither the pull nor the median has is left out.
- Icons for every name in `compare`: `npm run icons`, then commit `src/icons/` and `src/icons.json`.

## Verify (agent)

1. Rows and notes are right: `npx vitest run --root . scripts/wcl-compare.test.ts --reporter=verbose` — passes, with cases for: two racials in one
   slot; two kinds of frenzy potion; exactly at INFO, just under it, exactly at WATCH; a row where lower is better; Premeditation at half and at
   none; a consumable used by exactly half of the kills; a null value; boss DPS far behind giving no note.
2. No spell is named outside the rules: a read of the diff of `src/wcl/` — no spell name in it.
3. Every compared name has an icon: `npx vitest run --root . scripts/icons.test.ts --reporter=verbose` — passes, and covers the names in `compare`.
4. `npm run typecheck`, `npm run lint` and `npm test` — all pass.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (human)

none

## As built

## Verification log

2026-12-25 PASS (default model), 0 gaps fixed
