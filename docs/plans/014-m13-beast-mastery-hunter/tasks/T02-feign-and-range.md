---
id: T02
title: Feign Death and Auto Shot damage in the shared metrics
status: done
size: S
depends_on: []
verifier: default
---

# T02 — Feign Death and Auto Shot damage in the shared metrics

## Outcome

The oracle and the TS core no longer report a Feign Death as a death, and count Auto Shot in the player's boss damage.

## Context files

- `oracle/shared.py`: `Log`, `alive_segments`, `tank_hits`, `Pull.walk`, `pull_keys`
- `src/core/parse.ts`: `BASE`, `toEvent`
- `src/core/pull.ts`: `aliveSegments`
- `src/core/lives.ts`
- `src/core/damage.ts`: `PLAYER_DAMAGE` and where it is read
- `src/core/line.test.ts`: how it builds lines
- `scripts/testlog.ts`: `died`
- `oracle/specs/test_enhancement.py`: its shape, for the new Python test

## Changes

- Python first (roadmap D3). A `UNIT_DIED` whose last field is exactly `1` gets the kind `UNIT_FEIGNED` when the log is
  read, in both languages. Real deaths end in `0`; a line without the field stays a death.
- `alive_segments` / `aliveSegments`: a feign closes the open segment as a death does, and the player's next cast opens a
  new one (D2). Everything else ignores feigns: deaths, `died_at_s`, recaps, tank deaths, boss deaths, combo points.
- A real death while feigned is still reported as a death.
- The player's boss damage (`boss_dps_alive`, `damage_share`) also counts `RANGE_DAMAGE`. It stays the player's own damage:
  the pet comes in T03. Raid rank already counts both.
- `died` in `testlog.ts` takes an optional feigned flag.
- `docs/HANDOFF.md`: one line each, in §5, for the feign rule and for ranged damage.

## Verify (agent)

1. Feigns are handled in Python: `python -I oracle/test_shared.py` (new) — exits 0, with asserts for a feign then a cast
   (no death, two segments), a feign until the pull's end, a real death while feigned (one death), a feigning tank that
   is not dead, and Auto Shot in `boss_dps_alive`.
2. Feigns are handled in TypeScript: `npx vitest run --root . src/core` — passes, with the same five cases.
3. No reviewed spec's number moved: `npm run oracle -- --strict` — exits 0, and `git status --short test-logs` lists no
   changed `.oracle.json` or golden file.
4. Enhancement on the raid log still agrees: the same command with `SPEC=enhancement` and `PLAYER` set to Gebe's full name
   (it is in the file names in `fixtures/`) — exits 0.
5. Nothing else broke: `npm test`, `npm run typecheck` and `npm run lint` — all exit 0.

## Verify (human)

- None.

## As built

## Verification log

- 2026-12-24 PASS (opus), 1 gap fixed
