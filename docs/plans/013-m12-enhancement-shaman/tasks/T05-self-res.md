---
id: T05
title: Reincarnation in alive time
status: done
size: S
depends_on: [T04]
verifier: default
---

# T05 — Reincarnation in alive time

## Outcome

A pull where the player comes back without a res event is reviewed after the self-res too, in the oracle and in TS.

## Context files

- `oracle/shared.py`: `alive_segments`
- `src/core/pull.ts`: `aliveSegments`
- `scripts/make-test-logs.ts`: the `battle-rez` log, `SUBTLETY` and the list of logs written; `scripts/testlog.ts`: `cast`, `combatant`
- `docs/HANDOFF.md`: §5 metric 1

## Changes

- Oracle first, then TS (D9): while the player is dead in the pull, their own `SPELL_CAST_SUCCESS` opens a segment at that
  cast. A `SPELL_RESURRECT` opens one as today.
- New `test-logs/self-res.txt` for `Testrogue-Realm-EU`: a death, casts from 7 s later with no res event, a second death.
  A Deep Sub log, so the existing checks and goldens cover it.
- The card keeps the "Battle-rez" wording for it (Arnau): no UI change.
- HANDOFF §5 metric 1: add the rule.

## Verify (agent)

1. Both sides agree: `npm run oracle -- --strict` — exits 0, `self-res.txt` with 0 mismatches.
2. The rule works: `test-logs/self-res.oracle.json` has two `alive_segments`, the second from the first cast after the
   death to the second death, and two `deaths`.
3. The real case is fixed: the oracle's `enhancement` output for Gebe on `fixtures/merged-raid.txt` has two
   `alive_segments` on pull 9, the second starting at 121.0 ±0.1, and Stormstrike `casts_on_boss` ≤ `possible`.
4. Nothing else moved: `git status --short test-logs` — only new `self-res` files; no existing file is modified.
5. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- None.

## As built

## Verification log

- 2026-12-23 PASS (default model), 0 gaps fixed
