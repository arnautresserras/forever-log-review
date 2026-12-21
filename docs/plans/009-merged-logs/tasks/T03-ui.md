---
id: T03
title: Night list, left-out note and the new empty state
status: done
size: M
depends_on: [T02]
---

# T03 — Night list, left-out note and the new empty state

## Outcome

After the rogue picker, a file with two or more nights shows a night list. The summary lists the
night's left-out pulls. A file without raid pulls says so instead of showing an error.

## Context files

- `src/app.tsx` — picker card ("Whose night is it?"), `messages`, `save`, the review and
  stored-night routes.
- `src/night.tsx`, `src/summary.ts` — the night summary and its input.
- `src/review.ts` — `reviewNights`, `nightReview` (from T02).
- `src/styles.css` — `.rogues`, `.hint`, `.lede` and the summary styles to reuse.

## Changes

- Night list (D6): when `reviewNights` has ≥2 nights, a card after the rogue picker, styled like
  `.rogues`, with one button per night: date, bosses, pull count, newest first. Picking one
  reviews it with `nightReview`. With one night, go straight to the review. When the file has ≥2
  nights, the summary offers a way back to the list.
- Left-out note (D7): when `nightReview(...).leftOut` is not empty, the summary shows a collapsible
  note, styled like the summary hints: "N pulls left out", then one row per pull with boss, local
  time (`HH:MM`) and the reason label from plan.md (`not a raid pull`, `no raid roster in the
  log`, `you weren't in this pull`). The labels live in the UI, not in `src/core/`. A night
  reopened from History has no note.
- Empty state (D7): if the file has encounters but none is a raid pull with a roster, the picker
  card says "No raid pulls in this log" and lists every pull with the same rows. Raid pulls with no
  Deep Sub rogue keep today's "No rogue casting the Deep Sub spells…" text.
- Keep the remembered-rogue auto-pick; the night list follows it when needed.

## Verify (agent)

1. `npm run typecheck` — exits 0.
2. `npm run lint` — exits 0.
3. `npm test` — passes.
4. `npm run build` — exits 0.
5. `grep -n "No raid pulls in this log" src/app.tsx` — one hit.
6. `grep -rn "left out" src/night.tsx src/app.tsx` — at least one hit.
7. `grep -rn "you weren't in this pull" src/core src/specs` — no hits.

## Verify (human)

- `npm run dev`, drop `test-logs/merged.txt`, pick Testrogue. Pass: a night list with two nights,
  newer first, one Chillhowl pull each. The older night's summary has a note listing four pulls,
  with the three reason labels. The newer one has none. Both nights appear on the drop screen and
  in History, and reopening them shows no note.
- Drop `fixtures/merged-raid.txt` (Gebe's original), pick Karg. Pass: no error and no night list
  (one night). The pull count and each pull's score equal the review of
  `fixtures/split-raid.txt`. The note lists each Scholomance pull as "not a raid pull".
- The night list and the note look like the rogue picker and the summary hints, in light and dark.

## As built

- The worker's `rogues` message carries `noRaid` from `noRaidPulls` (`src/review.ts`) for the empty
  state, which adds the hint "Only raid pulls are reviewed. The log holds:" above the rows.
- The way back is an "Other nights in this log" button above the summary, not inside it.

## Verification log

- 2026-12-20 — PASS — all 7 agent criteria met; human checks pending. A headless-Chromium smoke run
  on `test-logs/merged.txt` (dark theme) showed the night list, the four-row note and the empty state.
- 2026-12-21 — PASS — human checks: Arnau confirmed the test log, Gebe's merged log and the light
  and dark looks in the browser.
