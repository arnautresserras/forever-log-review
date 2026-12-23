---
id: T10
title: Pull card and spec per player
status: done
size: M
depends_on: [T08, T09]
verifier: default
---

# T10 — Pull card and spec per player

## Outcome

Dropping Gebe's log in the app reviews, saves and shows the Enhancement pulls, each with its card.

## Context files

- `src/specs/deep-sub/index.ts` and `card.ts`: the pattern; `src/specs/index.ts`
- `src/specs/shared-articles.ts`; `src/specs/spec.ts`: `CardContent`, `SummaryContent`; `src/card.ts`
- `src/rules.ts`, `src/worker.ts`; `src/core/parse.ts`: `detectPlayers`
- `src/app.tsx`: every use of `spec`, `pick`, `receive`; `src/history-view.tsx`
- `scripts/golden.test.tsx`; `scripts/fetch-icons.ts`

## Changes

- `enhancement/card.ts` and `index.ts`, registered as `enhancement`:
  - Top tiles: Stormstrike casts / ≤possible, and mean Maelstrom hold.
  - Articles: one per kind; `stormstrike-held` lists each hold at or over the limit with its time; `maelstrom-held` also says
    whether Lightning Bolt spent it.
  - A table that judges nothing: casts vs possible for Stormstrike, shocks, Fire Nova, Rage of the Farseer and Blood Fury;
    each 5-minute trinket only if used in any pull of the night (Arnau); Fire Nova count; lowest and final mana; totems;
    self-buff uptimes. Add an optional part to `CardContent` for it; Deep Sub passes none.
  - Uptime line: Flame Shock at the finding's limit.
  - Summary: `kpis` with the mean Maelstrom hold, `auras` Flame Shock, `castSpell` Stormstrike.
- `src/card.ts`: a score group worth 0 of 0 (no Maelstrom hold) reads as skipped, with no percentage or band; today
  `scoreView` divides by its `of`. Test it.
- `markers` in `src/timeline.ts` labels every new life "Battle-rez", also a Reincarnation (merged raid, pull 9). Arnau's
  wording: a shaman's card says "Resurrected" and "resurrected" for both; a rogue's keeps "Battle-rez". Each spec names its own.
- `src/rules.ts` exports every spec by ID, not one `spec`. The worker lists players by D11, each with a spec ID, and reviews
  with it. The app uses the review's spec for a dropped log and the record's spec for a stored night and History.
- Icons: `fetch-icons.ts` reads every spec's rules, and names the totems, trinkets, Maelstrom, Mana, Shaman and Enhancement.
  Run `npm run icons` and commit the result.
- Goldens for `test-logs/enhancement/*.txt`, in `test-logs/golden/enhancement/`.

## Verify (agent)

1. Players are listed by D11: tests for a Subtlety rogue, an Enhancement shaman, a shaman with one Enhancement and one
   Restoration pull (listed), one with only Restoration pulls and a Combat rogue (neither listed), and a log with no talents.
2. Pages render for every Enhancement log: `npm test` — exits 0; the new goldens hold no `NaN` or `undefined`, and
   `other-build` has no card for its Restoration pull.
3. A trinket shows only when used that night: a test with one used in one of two pulls (0 / ≤1 on the other) and one never
   used (no row).
4. A stored Enhancement night shows as the dropped log did: a test that builds the card from `toRecords` output.
5. No name falls back to the question mark: a test that every icon name the Enhancement rules and card use is in
   `src/icons.json`.
6. Deep Sub is unchanged: `git status --short test-logs/golden` — only new files under `golden/enhancement/`.
7. `npm run typecheck`, `npm run lint`, `npm run build`, `npm run oracle -- --strict` — each exits 0.

## Verify (human)

- **Before any push.** With `npm run dev`, Arnau drops `fixtures/merged-raid.txt`, picks Gebe and opens pulls 7, 9 and 10.
  Pass: the numbers match `fixtures/enhancement-review.md` (pull 9 now runs past 121 s), the totem lane, charts and table
  read clearly, and nothing looks like a mistake that isn't one. Then a rogue's card from the same log looks as before.

## As built

- `detectPlayers` moved from `src/core/parse.ts` to `src/core/build.ts`: it needs the build.
- The Casts vs possible article hides unused trinkets too, through the same list as the table.
- A mana % below 0 shows as 0.0%, as on the timeline; `fixtures/enhancement-review.md` has -1.0 and -0.9.
- The picker button says "Pick a player" already; the rest of the shared wording is T12's.

## Verification log

- 2026-12-23 PASS (default model), 0 gaps
- 2026-12-23 human check PASS (Arnau), with a Gebe log
