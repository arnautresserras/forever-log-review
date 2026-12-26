---
id: T01
title: Rankings and raid-wide events per spec
status: done
size: M
depends_on: []
verifier: default
---

# T01 — Rankings and raid-wide events per spec

## Outcome

`rankings` and `kill` read what a given spec needs, and nothing read for one spec is reused for another. Deep Sub's comparison is unchanged.

## Context files

- `src/wcl/api.ts`: `RANKINGS`, `EVENTS`, `Kill`, `KillProgress`, `rankings`, `kill`
- `src/wcl/session.ts`: `createSession` — `pages`, `run`
- `src/wcl/compare.ts`: `CompareRules`
- `src/specs/deep-sub/rules.json`: `compare`
- `scripts/wcl.ts`, `scripts/wcl-cache.ts`, `scripts/wcl-gaps.ts`, `scripts/wcl-check.ts`: their calls of `rankings` and `cachedKill`
- `scripts/wcl-api.test.ts`, `src/wcl/session.test.ts`
- `docs/plans/016-m14-comparison-other-specs/reference/wcl-shaman-hunter.md`: Rankings, Raid-wide events

## Changes

- `CompareRules` gains `wcl: { class: string; spec: string; raid_spells: number[] }` (D6). Deep Sub's: `Rogue`, `Subtlety`, `[]`.
- `rankings` takes the class and spec, as GraphQL variables.
- `kill` takes `raid_spells`. When there are any, after the player's events it reads every event of those spell IDs in the fight, without
  `sourceID`, through a `filterExpression` on `ability.id`, all pages. `Kill` gets them as `raidEvents`, without those whose source or target is the
  player: `events` already has them. With no raid spells it sends no extra request and `raidEvents` is `[]`.
- `KillProgress` covers the raid-wide pages, so a comparison stopped by the hourly limit asks only for the rest.
- `session.ts`: ranking pages are kept per WCL class, spec and encounter (D7).
- Scripts: `npm run wcl -- rankings` and `kill` take `SPEC` (`deep-sub` by default, IDs as in `src/specs/index.ts`). Cache names hold the spec, and for a
  kill also its raid spells. A cached Deep Sub kill from before has no `raidEvents`: read it as `[]`.
- `toFacts` ignores `raidEvents` for now (T02).

## Verify (agent)

1. Nothing else broke: `npm test`, `npm run typecheck`, `npm run lint` — all pass.
2. The query names the spec: `scripts/wcl-api.test.ts` has a case where `rankings` sends the class and spec it is given.
3. Raid-wide events are read and de-duplicated: `scripts/wcl-api.test.ts` has cases for two raid-wide pages joined in order, an event of the player's left out,
   and no extra request without raid spells.
4. An interrupted read resumes: a test where the raid-wide request fails with `limit` and the next `kill` with the same progress repeats no request that
   had been answered.
5. Two specs do not share rankings: `src/wcl/session.test.ts` has a case comparing a pull of each of two specs on one encounter, and each reads its own pages.
6. No spec is named in the shared code: `grep -nE "Rogue|Subtlety|Shaman|Hunter" src/wcl/api.ts src/wcl/session.ts` — no hits.
7. Live names are right: `SPEC=enhancement npm run wcl -- rankings 3491` and `SPEC=beast-mastery npm run wcl -- rankings 3491` — `100 entries` each. Needs
   `.env.local`. Until T02 and T03 add those specs' `compare`, the script may hold their WCL names itself.

## Verify (human)

- none

## As built

- Cache names hold the spec except Deep Sub's, which keep their old form: with a spec in them, no answer cached before would be read again.
- `scripts/wcl.ts` holds the other two specs' `wcl` values, with only the top rank of Hunter's Mark. T02 and T03 replace them with the rules'.
- `src/wcl/auth.test.ts` also calls `rankings`, so it changed too.

## Verification log

- 2026-12-26 PASS (default), 0 gaps fixed; one passed on to T02
