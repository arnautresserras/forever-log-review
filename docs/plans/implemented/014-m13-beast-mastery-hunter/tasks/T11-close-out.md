---
id: T11
title: Start page, docs and close-out
status: done
size: S
depends_on: [T10]
verifier: default
---

# T11 — Start page, docs and close-out

## Outcome

The app and its docs name all three specs, and the hunter has reviewed a log on the live site.

## Context files

- `src/app.tsx`: the "No Deep Sub Rogue" sentence
- `CLAUDE.md`: the intro, Commands and Layout
- `docs/HANDOFF.md`: §5, "Beast Mastery metrics", and the paragraph on Enhancement's score and findings
- `docs/plans/ROADMAP.md`: the M13 row; `docs/plans/roadmap-log.md`: the last entries, for the format

## Changes

- Picker with nobody to review (Arnau): "No Deep Sub Rogue, Enhancement Shaman or Beast Mastery Hunter raid pull was found in this
  log."
- `CLAUDE.md`: three specs, `src/specs/beast-mastery/`, `beast-mastery` as a `SPEC` value, and the subfolder of `test-logs/` and
  `test-logs/golden/`.
- HANDOFF §5: the hunter's findings and score, in one short paragraph.
- ROADMAP: M13 `in-progress` until the live check, then `done`, recorded in `roadmap-log.md`.

## Verify (agent)

1. The sentence names the three specs: `command grep -rn "Beast Mastery Hunter raid pull" src/app.tsx` — one hit.
2. No other shared screen names a hunter's spell or resource (plan 012 D3): read the diff of `src/*.ts` and `src/*.tsx` since
   `8c2b3fe` for hunter names outside `src/specs/` — none but that sentence.
3. `CLAUDE.md` names only commands and paths that exist.
4. `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run oracle -- --strict` — each exits 0;
   `git ls-files fixtures` prints nothing.
5. The hunter's name is in no tracked file: `git grep -lF "<name>"`, with the player who casts "Bestial Wrath" in
   `fixtures/split-raid.txt`, without the realm — prints nothing. Keep the name out of the report.

## Verify (live)

1. After Arnau pushes and Pages deploys, history survives: Arnau's stored nights open on the live site as before.
2. The hunter drops a log on the live site. Pass: the Beast Mastery pulls are scored, the hunter says the findings match how they
   played, and an export imports back with 0 replaced.

## Verify (human)

- None beyond the live checks.

## As built

- The "Feign Death" marker text moved from `src/timeline.ts` (T07) to the hunter's card content, `feignMarker`. No page changed.

## Verification log

- 2026-12-24 FAIL (default model): criterion 2, `src/timeline.ts` named Feign Death in shared code
- 2026-12-24 PASS (default model), 1 gap fixed
- 2026-12-25 closed by Arnau; no separate result of the open checks was given
