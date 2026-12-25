---
id: T01
title: WCL queries and a cached local fetch
status: done
size: S
depends_on: []
verifier: default
---

# T01 — WCL queries and a cached local fetch

## Outcome

`npm run wcl` fetches a boss's rankings, or one player's kill, from WCL into `fixtures/wcl/`, through query code the browser can
use unchanged.

## Context files

- `docs/plans/015-m8-player-comparison/reference/wcl-api.md`: all of it
- `scripts/survey.ts`: the pattern for a local script
- `package.json`: `scripts`

## Changes

- New `src/wcl/api.ts`, free of DOM and Node APIs. It takes `{ fetch, token }` and exports:
  - `rankings(encounterId, page)`: Subtlety Rogue rankings, one page.
  - `kill(code, fightID, actor)`: the fight, `masterData`, and all of the player's events with resources, following
    `nextPageTimestamp` until null. `actor` is a player name or a report actor ID.
  - `WclError` with a code: `auth` (401), `limit` (429), `unavailable` (404, 5xx, a network failure or a non-JSON body), `refused`
    (GraphQL `errors`, or rankings with `error`).
- Host `https://forever.warcraftlogs.com`; send `accept: application/json`. Types only for the fields the plan uses.
- New `scripts/wcl.ts`, run as `node --env-file=.env.local scripts/wcl.ts`, added to `package.json` as `wcl`:
  - Gets a client-credentials token from `clientID` and `clientSecret`. Never prints either, nor the token.
  - `rankings <encounterId> [pages]` and `kill <code> <fightID> <player>`. Each answer is cached as JSON in `fixtures/wcl/` and read
    from there next time; `--fresh` refetches.
  - Prints counts, points spent and the cache path. Never a player name.

## Verify (agent)

1. The queries and failures behave: `npx vitest run --root . scripts/wcl-api.test.ts --reporter=verbose` — passes, with a fake
   `fetch` and invented names, and cases for: two event pages joined in order; each `WclError` code; an HTML body with status 404;
   rankings that come back as `{ error }` with status 200.
2. Nothing else broke: `npm run typecheck`, `npm run lint` and `npm test` — all pass.
3. It works live (needs `.env.local`): `npm run wcl -- rankings 3491 1` — prints 100 entries and a path in `fixtures/wcl/`. A second
   run spends 0 points.
4. The module runs in the browser and in Node: `grep -nE "from 'node:|process[.]|document[.]|window[.]" src/wcl/api.ts` — no hits.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (human)

none

## As built

- `src/wcl/api.ts` also exports `pointsSpent`, which the script needs to print points.
- A `kill` cache file is named with a hash of the player, because its path is printed.

## Verification log

2026-12-24 PASS (default model), 1 gap fixed
