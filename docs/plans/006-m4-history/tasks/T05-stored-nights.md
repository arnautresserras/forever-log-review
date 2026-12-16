---
id: T05
title: Stored nights on the drop screen, export and import
status: done
size: M
depends_on: [T04]
---

# T05 — Stored nights on the drop screen, export and import

## Outcome

The drop screen lists one player's stored nights. Each one reopens as a summary and pull cards
without the log, and each can be deleted. Export downloads the history file, and import merges
one back in.

## Context files

- `docs/plans/006-m4-history/plan.md`: D4, D6, D7 and the incidental list.
- `src/history.ts`: `nightsOf`, `nightReport`, `exportFile`, `parseImport`, `mergeImport`,
  `HistoryError`.
- `src/db.ts`: `allRecords`, `putRecords`, `deleteRecords`.
- `src/app.tsx`: steps, hash routing, `records` state (T04), `PLAYER_KEY`.
- `src/night.tsx`, `src/pull.tsx`: the `#pull-<n>` links and the back link.
- `src/styles.css`: card, table and button styles to reuse.

## Changes

- `src/app.tsx`:
  - The player shown is the one in `localStorage['flr.player']`, else the player of the newest
    stored record.
  - On the `empty` step, below the drop card, a "Nights" card lists that player's
    `nightsOf(records, guid)`, newest first. Each row shows the date, the bosses and
    `N pulls, K kills`, opens `#night-<date>`, and has a Delete button. Delete asks with
    `confirm()`, then calls `deleteRecords` on that night's keys.
  - The card has Export and Import buttons, and Import also shows when no night is stored.
  - Export: `JSON.stringify(exportFile(records, now))` as a Blob, downloaded through a temporary
    `<a download="flr-history-<YYYY-MM-DD>.json">`, with the object URL revoked afterwards
    (roadmap D12: nothing leaves the browser).
  - Import: a `.json` file input. `parseImport`, then `mergeImport(records, incoming)`,
    `putRecords(put)` and a reload of `records`. One line reports
    `N added, M replaced, K kept`, or the `HistoryError` in one short sentence.
  - Routes: `#night-<date>` renders `Night` from `buildSummary` over `nightReport(night)`,
    with `buildFindings` under the current rules, `unclassified: []` and
    `startedAt = night's first start`. `#night-<date>/pull-<n>` renders that night's card. An
    unknown date shows the drop screen.
  - While a stored night is shown, the header bar reads `<player> · stored night <date>` in
    place of the file line.
- `src/night.tsx`, `src/pull.tsx`: card links and the back link take a route prefix, `''` for a
  dropped log or `night-<date>/` for a stored night. A dropped log's routes are unchanged.
- Copy follows plan 005: labels and numbers, no explanations.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.
2. `grep -n "#night-" src/app.tsx` shows the route parsing and the Nights list links, and
   `grep -n 'prefix}pull-' src/night.tsx src/pull.tsx` shows the prefixed card links.
3. `grep -n "download" src/app.tsx` shows the export link, and
   `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints nothing (roadmap D12).
4. `grep -rln "indexedDB" src` prints only `src/db.ts`.

## Verify (human)

- With T04's data, reload `npm run dev` with Karg remembered. Pass: the drop screen lists the
  fixture night. Opening it shows the same summary as dropping the log, minus the unclassified
  panel. Pull 14's card opens, and Back returns to the stored summary.
- Pick Testrogue on a night log, then reload. Pass: nights 7 Dec and 14 Dec are listed, and
  7 Dec shows 3 pulls. Delete 14 Dec. Pass: it is gone, and still gone after a reload.
- Export, then DevTools → Application → Clear site data, reload, and Import the file. Pass: the
  same nights are back and the line reads `N added, 0 replaced, 0 kept`. Import it again. Pass:
  `0 added, 0 replaced, N kept`.
- Import a `.json` that is not a history file. Pass: a one-line error, and nothing changes.

## As built

- Nights list and header show the date as `14 Dec 2026` (en-GB, UTC), as the summary does; the
  route keeps `YYYY-MM-DD`.

## Verification log

- 2026-12-16 task-verifier vs 484078c: BLOCKED. 1, 3, 4 pass. 2 cannot pass: night.tsx and
  pull.tsx build links as `#${prefix}pull-…`, so the literal `#night-` never appears there.
- 2026-12-16 task-verifier vs 484078c, after rewording criterion 2: PASS (1–4). Human checks
  pending.
- 2026-12-16 Arnau: human checks pass.
