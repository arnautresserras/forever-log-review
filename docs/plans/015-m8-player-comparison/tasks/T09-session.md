---
id: T09
title: Fetch and keep a comparison for the session
status: done
size: M
depends_on: [T07, T08]
verifier: default
---

# T09 — Fetch and keep a comparison for the session

## Outcome

Given a pull and a login, one call finds the kills, compares them and reports progress. The result lives until the tab closes.

## Context files

- `src/wcl/api.ts`, `src/wcl/pick.ts`, `src/wcl/compare.ts`
- `src/core/rules.ts`: `EncounterRules`, `encounterRules`; `rules/encounters/onyxias-lair.json`
- `src/history.ts`: `pullKey`

## Changes

- New `src/wcl/session.ts`, no Preact. It holds the state of each pull by `pullKey`: `idle`, `ranks` (ranks read, kills found), `kills` (n of m), `done`,
  `none`, or `failed` with a code. Subscribers hear every change.
- **Memory only** (D6): no `localStorage`, IndexedDB, Cache API or export. Requests go out with `cache: 'no-store'`.
- Ranking pages are kept in memory per encounter, so a second pull on a boss reads them again for free. `pickKills` reports its progress.
- One comparison runs at a time. A second click on the same pull does nothing. Logging out stops the running one and clears everything.
- A kill that WCL refuses, for example one made private, is dropped like one that can't be converted, and the rest are compared. When every kill is
  dropped, the state is `none`.
- `limit`, `auth` and `unavailable` end the run as `failed`. A retry goes on from the pages and kills already read.
- An answer of an unexpected shape is `unavailable`, not a `TypeError`. That fixes T01's open finding in `log.md`.
- An optional `wcl_id` in an encounter's rules is the ID used for rankings. Onyxia's is 251084; every other boss has the log's ID.
- `done` holds the picks used, the rows, the notes, and each kill's pull and timeline, for the card.

## Verify (agent)

1. The states are right, against a fake client: `npx vitest run --root . src/wcl/session.test.ts --reporter=verbose` — passes, with cases for: 5 kills;
   3 kills; none; a refused kill dropped; every kill dropped; limit in the rankings and in a kill, then a retry that repeats no request; 401; WCL not
   answering; an answer with an unexpected null; a double click; log out during a run; a second pull on the same boss reading no page twice; Onyxia's ID.
2. Nothing is stored: `git grep -nE "localStorage|indexedDB|caches[.]" -- src/wcl ':!src/wcl/auth*'` — no hits.
3. The history export is unchanged: `npx vitest run --root . scripts/history.test.ts` — passes with no edit to that file from this task.
4. `npm run typecheck`, `npm run lint` and `npm test` — all pass.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (human)

none

## As built

- Starting another pull stops the running comparison, whose pull goes back to `idle`. What it had read is kept.
- `kill` takes a progress object, so a retry goes on inside a half-read kill too. The events are let go once the comparison is done.
- Refused rankings end as `failed` with `unavailable`, not `none`: they don't say that no kill matches.
- `none` and `done` also hold the ranks read. `Comparison.used` in `compare.ts` now holds each kill's pull.
- `session.logout()` also deletes the login, so T10 calls only that.

## Verification log

- 2026-12-25 PASS (default model), 2 gaps fixed
