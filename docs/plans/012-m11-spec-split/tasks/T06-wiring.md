---
id: T06
title: App, worker and scripts through the registry
status: done
size: S
depends_on: [T05]
verifier: default
---

# T06 — App, worker and scripts through the registry

## Outcome

The app, the worker and the scripts get Deep Sub from the registry, so M12 adds a spec without editing its internals.

## Context files

- `src/app.tsx`: imports, `Rogue`, the memos that call `buildSummary`, `buildCard`, `buildFindings`, `historyGrid`,
  and the picker markup
- `src/worker.ts`, `src/rules.ts`, `src/icon.tsx` (imports), `src/night.tsx` (imports)
- `scripts/oracle.ts`, `scripts/bench.ts`, `scripts/rules.ts`, `scripts/timeline-check.ts`

## Changes

- `src/rules.ts` exports the paired `spec` only; its Deep Sub `rules` export goes.
- `app.tsx` and `worker.ts` use only that `spec`, `deep-sub` for now. Class and tree icons come from it.
- The worker's message type `rogues` becomes `players`, and the matching names in `app.tsx` follow. On-screen text and CSS
  class names stay.
- `scripts/oracle.ts` and `scripts/bench.ts` take the spec from the registry. `oracle.ts` passes its ID to the Python
  oracle and reads its rules path for the freshness list.
- `localStorage` keys don't change: the remembered player survives the update.

## Verify (agent)

1. Pages, records and tests are unchanged: `npm test` — exits 0.
2. No golden file was edited: `git status --short test-logs` — prints nothing.
3. Only the registry imports Deep Sub in product code:
   `grep -rnE "from '.*deep-sub" src --include=*.ts --include=*.tsx --exclude-dir=deep-sub` — hits only in `src/specs/index.ts`,
   plus type imports for `migrate` in `src/history.ts`.
4. The oracle gate works through the registry: `npm run oracle -- --strict` — exits 0, every line `mismatches 0`.
5. The site builds: `npm run build` — exits 0.
6. Lint and budget hold: `npm run lint && npm run bench` — exits 0.
7. On-screen text did not change: `git diff 747e4c7 -- src/app.tsx` — no changed line alters text shown to the user.

## Verify (human)

- `npm run dev` in a browser that already has history. Pass: the remembered player is still selected after dropping a log,
  stored nights open, and a new drop is saved.

## As built

- `src/history-view.tsx` read the removed `rules` export too, so it takes the class icon from `spec`.
- `scripts/timeline-check.ts` and `loadRules` stay typed to Deep Sub: the check reads its waits, energy and auras.
  `oracle.ts` casts the erased report and timelines for it, so M12 needs a check of its own there.

## Verification log

- 2026-12-23 PASS (session model), 0 gaps fixed
- 2026-12-23 human check PASS (Arnau)
