---
id: T01
title: Golden pages and records
status: done
size: S
depends_on: []
verifier: default
---

# T01 — Golden pages and records

## Outcome

`npm test` fails if any rendered page or stored record of a test log changes by one byte.

## Context files

- `scripts/score-view.test.ts`: lines 1–40, how a report, summary and card are built in a test
- `src/review.ts`: `buildReview`, `reviewNights`, `nightReview`
- `src/history.ts`: `toRecords`, `historyGrid`
- `src/night.tsx`: `Folds`, `Night` props; `src/history-view.tsx`: `HistoryView`; `src/pull.tsx`: `PullCard`
- `src/rules.ts`; `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`

## Changes

- Dev dependency `preact-render-to-string` (^6.8.4; its peer range covers Preact 11). Approved by Arnau
  on 2026-12-23.
- New `scripts/golden.test.tsx`. For every `test-logs/*.txt`, player `Testrogue-Realm-EU`, compare with
  `toMatchFileSnapshot`:
  - `test-logs/golden/<name>.html`: `Night` for each night with every boss unfolded, `PullCard` for each pull, then
    `HistoryView` over the log's records.
  - `test-logs/golden/<name>.records.json`: `toRecords` with fixed `savedAt` and `commit`, object keys sorted.
- HTML gets a newline between `><`, so a diff is readable. An inlined `data:` URI is replaced by a short hash of itself.
- The same for the fixture (`fixtures/WoWCombatLog-121426_211114.txt`, player read from
  `fixtures/oracle.json`), into `fixtures/golden/`. Skipped when either file is missing.
- New `tsconfig.golden.json`, referenced from `tsconfig.json`: the app config's JSX and DOM settings plus `node` types,
  including only this test. `tsconfig.node.json` excludes it, so scripts still can't use the DOM.
- Copy `fixtures/oracle.json` to `fixtures/oracle.before-m11.json`, after `npm run oracle` on unchanged code.
- No file under `src/` changes.

## Verify (agent)

1. The goldens match: `npm test` — exits 0.
2. Every test log has both files:
   `ls test-logs/*.txt | wc -l; ls test-logs/golden/*.html | wc -l; ls test-logs/golden/*.records.json | wc -l` — three equal numbers.
3. The pages are really rendered: `grep -lE 'class="tl"' test-logs/golden/*.html | wc -l` — the same number as in 2.
4. The fixture is covered on this PC: `ls fixtures/golden fixtures/oracle.before-m11.json` — an `.html`, a `.records.json`
   and the oracle copy.
5. Types and lint hold: `npm run typecheck && npm run lint` — exits 0.
6. Product code is untouched: `git status --short src` — prints nothing.
7. No private file is tracked: `git ls-files fixtures` — prints nothing.

## Verify (human)

none

## As built

- `.gitattributes` keeps `test-logs/golden/` in LF, or a Windows checkout would break the comparison.
- Extra goldens in `test-logs/golden/compared/`: a night with last night's comparison, and folded bosses with cards
  that have no stored timeline.

## Verification log

- 2026-12-23 PASS (session model), 3 gaps fixed
