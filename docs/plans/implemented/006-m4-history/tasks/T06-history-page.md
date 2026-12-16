---
id: T06
title: History page and last-night column
status: done
size: M
depends_on: [T03, T05]
---

# T06 — History page and last-night column

## Outcome

`#history` shows the per-boss grid of FIX/WATCH kinds by night, and the night summary's findings
table has a "last night" column whenever the boss has an earlier stored night.

## Context files

- `docs/plans/006-m4-history/plan.md`: D5.
- `src/history.ts`: `historyGrid`, `lastNight`, `nightOf`.
- `src/summary.ts`: `SummaryInput.previous`, `FindingRow.last`, `BossSection.lastNight` (T03).
- `src/app.tsx`: routes, `records` state, the summary `useMemo`, the drop screen's Nights card
  (T05).
- `src/night.tsx`: the findings table.
- `src/styles.css`: table, tier chip and `.dim` styles to reuse.

## Changes

- `src/history-view.tsx` (new): renders `historyGrid(records, guid, rules)`. Each boss gets a
  section titled with its name, and a table:
  - a header row of night dates (day and short month);
  - one row per kind, with its tier chip and label;
  - cells reading `fired/pulls`, dimmed when `fired` is 0.
  With no records it shows one line, `No stored nights.`
- `src/app.tsx`:
  - The `#history` route renders it for the shown player (D4).
  - A "History" link sits in the header bar when records exist, and in the Nights card.
  - The summary input gains
    `previous: lastNight(records, guid, nightOf(<first pull start>), rules)`. The first pull
    start is `starts[0]` for a dropped log, or the night's first record for a stored night.
- `src/night.tsx`: when `s.lastNight` is set, the findings table gets a last column headed
  `Last night · <s.lastNight>`, with cells `r.last ?? '—'`. Without it the table is unchanged.
- Copy follows plan 005: labels and numbers, no explanations.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.
2. `grep -n "lastNight" src/night.tsx` and `grep -n "#history" src/app.tsx` each print at least
   one hit.
3. `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints nothing (roadmap D12).
4. `git diff --stat <base> -- src/core src/specs oracle rules` prints nothing.

## Verify (human)

- In a fresh profile on `npm run dev`, drop `test-logs/night-a.txt` and pick Testrogue, then drop
  `night-b.txt`. Pass:
  - night B's summary has a `Last night · 7 Dec` column, and the `dm-wait` row reads `3/3`;
  - reopening night A from the drop screen shows no last-night column.
- Open History. Pass: one Chillhowl table with columns 7 Dec and 14 Dec, the `dm-wait` row reads
  `3/3` then `1/3`, and no INFO row appears.
- With Karg remembered and the fixture stored, open History. Pass: one column per boss of the
  fixture night, and no Testrogue data.

## As built

- A dropped log with no completed encounter has `starts = []`; it gets no `previous` instead of
  calling `nightOf(undefined)`, which throws (found by the verifier).
- `.btn` gained `text-decoration: none` so the Nights card's History link can be a button.

## Verification log

- 2026-12-16 task-verifier vs 78065ca: PASS, criteria 1–4. Flagged the empty-`starts` crash;
  fixed after, checks re-run green. Human checks pending.
- 2026-12-16 Arnau: human checks pass.
