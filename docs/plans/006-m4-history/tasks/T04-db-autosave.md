---
id: T04
title: IndexedDB wrapper and auto-save
status: done
size: S
depends_on: [T02]
---

# T04 — IndexedDB wrapper and auto-save

## Outcome

Every review is saved to IndexedDB, one record per pull, with no button. Dropping the same log
again replaces records instead of adding them. The app holds the stored records in state for
T05 and T06.

## Context files

- `docs/plans/006-m4-history/plan.md`: D1, D2, D4, D8 and the incidental list.
- `src/history.ts`: `PullRecord`, `toRecords`.
- `src/worker.ts`: the `review` message.
- `src/app.tsx`: `receive`, state, the header bar.
- `src/env.d.ts`: `__COMMIT__`.

## Changes

- `src/db.ts` (new). The thin wrapper, with no logic beyond IndexedDB calls (D8):
  - opens database `forever-log-review`, version 1, creating store `pulls` (keyPath `key`) in
    `onupgradeneeded`;
  - `allRecords(): Promise<PullRecord[]>`, `putRecords(records)` (one transaction, `put`
    overwrites the same key, D1), `deleteRecords(keys)`.
- `src/worker.ts`: the `review` message gains `starts: number[]`, from
  `facts.encounters.map((e) => e.start)`, in pull order.
- `src/app.tsx`:
  - On `review`, build `toRecords(msg.report, msg.starts, { savedAt: new Date().toISOString(), commit: __COMMIT__ })`,
    `putRecords` them, then load `allRecords()` into a `records` state.
  - The first save of a page load calls `navigator.storage.persist()`. The result is not
    acted on.
  - Load `allRecords()` into `records` on start too.
  - If a save fails, the header bar shows `not saved: <error message>`. The review still shows.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.
2. `grep -rln "indexedDB" src` prints only `src/db.ts`.
3. `grep -n "starts" src/worker.ts` shows the field in `FromWorker` and in the posted message.
4. `grep -rn "db.ts\|history.ts" src/core src/specs` prints nothing (roadmap D4).
5. `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints nothing (roadmap D12).

## Verify (human)

- `npm run dev`, drop the fixture and pick Karg. In DevTools → Application → IndexedDB →
  `forever-log-review` → `pulls`. Pass: the record count equals the night's pull count, and a
  record's `key` reads `<Karg's GUID>@<ISO time>`.
- Drop the fixture again. Pass: the count is unchanged and `savedAt` is newer.
- Drop `test-logs/night-a.txt` and `night-b.txt`, picking Testrogue. Pass: the count grows by 6.

## As built

- `records` is bound as `const [, setRecords]`: `noUnusedLocals` rejects an unread binding.
  T05 names it when it first reads it.
- `open()` also clears the save error, so a failure from one log doesn't stay in the header
  after the next drop.

## Verification log

- 2026-12-16 task-verifier vs 34378dc (uncommitted tree): PASS, criteria 1–5. Human checks pending.
- 2026-12-16 Arnau: human checks pass.
