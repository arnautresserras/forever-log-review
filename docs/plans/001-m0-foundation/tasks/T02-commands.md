---
id: T02
title: Test, typecheck and lint commands with a real core test
status: done
size: S
depends_on: [T01]
---

# T02 — Test, typecheck and lint commands with a real core test

## Outcome

`npm test`, `npm run typecheck` and `npm run lint` exist and exit 0, and the test suite holds
a real test of the first core function: splitting a combat-log line into timestamp and fields.

## Context files

- `package.json`, `tsconfig*.json`, `vite.config.ts` — from T01.
- `docs/HANDOFF.md` §4 — line format (two spaces before the event, quoted names, non-ASCII).
- `oracle/reference_metrics.py` lines 19–25 — how the oracle splits a line and parses time.

## Changes

- Dev dependencies: `vitest`, `eslint`, `@eslint/js`, `typescript-eslint`, `globals`.
- Scripts: `"test": "vitest run"`, `"typecheck": "tsc -b --noEmit"` (or the equivalent that
  checks every tsconfig project in the scaffold), `"lint": "eslint ."`.
- `eslint.config.js` (flat): `@eslint/js` recommended + `typescript-eslint` recommended;
  ignore `dist/`, `fixtures/`, `oracle/`.
- `src/core/line.ts`: `splitLine(line: string): { t: number; fields: string[] }`.
  - `t` = milliseconds from the `MM/DD/YYYY HH:MM:SS.ffff` prefix, computed with `Date.UTC`
    (only differences matter; avoids local-time/DST surprises). Four fractional digits →
    fractional ms.
  - Split on the first two-space gap; parse the rest as CSV: commas separate, double quotes
    wrap a field and are removed, `nil` stays the string `"nil"`.
  - No DOM, no imports outside `src/core/` (roadmap D4). Erasable syntax only.
- `src/core/line.test.ts`, synthetic lines only (no real player names — they would be
  committed to a public repo):
  - header line `COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,...` → fields[0] is
    `COMBAT_LOG_VERSION`;
  - a SPELL_CAST_SUCCESS with `"Testrogue-Realm-EU"` → quotes stripped;
  - a name with non-ASCII, e.g. `"Kéth-Naköa-EU"` → preserved byte for byte;
  - two lines 1.5 s apart → `t` differs by 1500;
  - pipe-joined power fields like `3|4` stay one field.

## Verify (agent)

1. `npm test` — exits 0; output lists `src/core/line.test.ts` with at least 5 passing tests.
2. `npm run typecheck` — exits 0.
3. `npm run lint` — exits 0.
4. `grep -rE "from '(preact|react)|document\.|window\." src/core` — no hits.
5. `grep -rn "Karg\|Threepeaks" src` — no hits.

## Verify (human)

none

## As built

- `typescript` pinned to `~6.0.3` (was `~7.0.2` from the scaffold): typescript-eslint 8.76 peers on `<6.1.0`. Chosen by Arnau 2026-12-15.
- `"test": "vitest run --root ."`: when the cwd has a lowercase drive letter (`c:\`, e.g. Git Bash or VS Code terminals), plain `vitest run` loads two runner copies and every suite fails with `reading 'config'`.
- `"typecheck": "tsc -b"`: every tsconfig already sets `noEmit`.

## Verification log
- 2026-12-15 task-verifier vs main (uncommitted tree): PASS, criteria 1-5 pass.
