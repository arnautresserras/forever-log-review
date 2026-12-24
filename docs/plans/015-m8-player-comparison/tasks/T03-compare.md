---
id: T03
title: Pick the kills and compute the gaps
status: done
size: M
depends_on: [T02]
verifier: default
---

# T03 — Pick the kills and compute the gaps

## Outcome

Given one Deep Sub pull, pure code picks the reference kills and returns every compared number with their median and range.

## Context files

- `src/wcl/api.ts`, `src/wcl/facts.ts`: exports
- `src/specs/deep-sub/score.ts`: `scoreItems`
- `src/specs/deep-sub/report.ts`: `Pull`, `buildReport`
- `src/specs/deep-sub/index.ts`: `buildTimelines`
- `src/specs/deep-sub/rules.json`: `score`, `cooldowns_s`, `top_rank`

## Changes

- New `src/wcl/pick.ts`: `pickKills(nextPage, pull)`. It reads ranking pages in order and stops at 5 matches, at rank 2,000 or on the
  last page.
  - A kill matches within 15% of the pull's `duration_s` (D3). For a wipe, it matches when it lasted at least as long (D4).
  - It skips an entry that is the reviewed player (same name and server; `wcl-api.md` "One kill" has WCL's form of a name), and a second kill by a player already picked.
  - Returns the picks with rank, name, server, kill time, report code and fight ID, and how many ranks it read.
- New `src/wcl/compare.ts`: `compare(pull, kills)`, pure. Each kill goes through `toFacts`, with `until` for a wipe, then the spec's
  `buildReport` and `buildTimelines`. A kill whose build is not Subtlety, or that fails to convert, is dropped and counted.
  - Rows (D5): each score item; casts per minute of boss time for each spell cast by either side; boss DPS; item level, the mean of
    `gear` without shirt, tabard and empty slots; consumables and cooldown items, as how many of the kills used each.
  - A row has the pull's value, their median, minimum and maximum, how many kills had it, and which direction is better, when
    one is. A value that can't be known is null, never 0.
  - Which casts count as consumables or items is a list by name in `rules.json`, filled from the casts seen in the fetched kills.
  - Energy capped is the app's normal value on both sides: T02 showed WCL gives the same one.
- New `scripts/wcl-gaps.ts`, as `npm run wcl-gaps -- <log> <player> <pull>`: runs both on a local log through the T01 cache and writes
  the result to `fixtures/wcl/gaps-<encounter>-<pull>.json`. Prints rows and points spent, no names.

## Verify (agent)

1. Picking is right: `npx vitest run --root . scripts/wcl-pick.test.ts --reporter=verbose` — passes, with cases for: a match on a later
   page; exactly 15% off; fewer than 5; none; stopping at rank 2,000; a wipe; the reviewed player and a repeated player skipped.
2. Gaps are right: `npx vitest run --root . scripts/wcl-compare.test.ts --reporter=verbose` — passes, with cases for: median and range of
   5, of 2 and of 1; a spell only one side cast; a dropped kill counted; a null value; a wipe cut to its length on both sides.
3. It works on real pulls (needs `fixtures/` and `.env.local`): `npm run wcl-gaps -- fixtures/merged-raid.txt <player> <pull>` for the
   Chillhowl kill — finds 5 kills of 142 to 193 s and writes the JSON. The player's name is in the file names under `fixtures/`.
4. Existing pages are unchanged: `npm test`, then `git status --short test-logs` — tests pass and no golden changed.
5. Types and lint: `npm run typecheck` and `npm run lint` — both pass.
6. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (human)

none

## As built

- `compare` takes the pull with its timeline, which has the casts made on adds, and the `Spec`, so it names no Deep Sub spell.
- The pull's own item level is null until the after-gate task reads the log's gear.
- A listed consumable or item has no casts-per-minute row. For casts, consumables and items, `kills` counts the kills that cast it.
- Hidden ranking entries (no name, no server) are skipped; their rank still counts.
- `median` in `src/core/damage.ts` is now exported.

## Verification log

2026-12-24 PASS (default model), 1 gap fixed (stale local gaps file)
