---
id: T06
title: App, worker and scripts through the registry
status: todo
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

- `src/rules.ts` keeps loading the encounter files and pairs them with a spec's rules by spec ID.
- `app.tsx` and `worker.ts` take the spec from the registry, `deep-sub` for now. Class and tree icons come from it.
- `Tier` and `Band` are imported from shared files, not from Deep Sub.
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

## Verification log
