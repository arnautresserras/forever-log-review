---
id: T03
title: Overview table and folded bosses
status: done
size: M
depends_on: [T02]
---

# T03 — Overview table and folded bosses

## Outcome

Every night summary shows an overview table with one row per boss. Below it, each boss's section
starts folded. Several can be open at once, and returning from a pull card reopens that pull's
boss and scrolls to it.

## Context files

- `src/summary.ts`: `Summary`, `BossSection`, `section`, `buildSummary`, `ScoreRow`.
- `src/history.ts`: `ScoreValue` only.
- `src/night.tsx`: `Night` and the section blocks it renders.
- `src/app.tsx`: the `shown`, `card`, `stored` and `storedCard` memos, the `hashchange` effect,
  and where `Night` and `PullCard` render.
- `src/styles.css`: the night summary rules (`.boss`, `.head`, `.left-out`, `.t`).
- `scripts/score-view.test.ts`: how a summary is built from `Pull`s in tests (`asReport`, `sim()`).

## Changes

- `summary.ts`: `Summary` gains `overview: OverviewRow[]`, one per section in section order (D4,
  D7):
  `{ encounterId, encounter, pulls: number, kills: number, score: ScoreValue, delta: ScoreRow['delta'], tiers: { tier: Tier; fired: number; of: number }[] }`.
  - `score` and `delta` are the section's `score.night` and `score.delta`.
  - `tiers` are the section's `tables`, as `fired` and `rows.length`.
  - `kills` counts the boss's pulls with `kill` true.
- `night.tsx`: `Night` takes `open: ReadonlySet<string>`, `onToggle(id: string)`,
  `onOpen(id: string)` and `focus: string | undefined`.
  - After the left-out note, an `Overview` table has the columns Boss · Pulls · Kills · Score ·
    FIX · WATCH · INFO. Score is coloured by band, with the delta as `Delta` renders it. Tier
    cells read `fired/of` in the tier's text colour.
  - Each row's boss name is a button that calls `onOpen(id)`.
  - Each boss section has `id="boss-<encounterId>"` and a header button (`aria-expanded`) with
    the boss name and its note (outcome). The button calls `onToggle(id)`. The section's body,
    from the KPIs to Unclassified, renders only when `open` has the id.
  - When `focus` names a boss, an effect scrolls its section into view after render.
  - The `many` switch goes away: a single-boss night gets the same table and fold (D4).
- `app.tsx` (D5, D6):
  - State `openBosses: Set<string>` and `focusBoss: string | undefined`. Both reset when the
    shown night changes: another picked night, a new review, or another stored night. A records
    refresh after saving does not count as a change.
  - `onOpen` adds the id and sets focus. `onToggle` flips the id.
  - When a pull card (dropped or stored) is shown, that pull's `encounter_id` is added to
    `openBosses` and becomes `focusBoss`, so "← Night summary" lands on it.
  - `focus` is cleared once it has scrolled, so later renders don't scroll again.
- `styles.css`:
  - A boss section is a framed box (border, radius, padding) with its header button as a full-width
    row that shows a ▸/▾ marker.
  - The overview table's boss buttons look like links (D10).
- Tests: new `scripts/overview.test.ts` builds a summary from two encounter ids, giving the sim
  pull a second `encounter_id`, with kills on some pulls. It checks:
  - one row per boss, in section order;
  - `pulls` and `kills` counts;
  - `score` and `delta` equal to the section's;
  - `tiers` equal to the section tables' fired and row counts.

## Verify (agent)

1. `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`: all exit 0.
2. `npx vitest run --root . scripts/overview.test.ts`: passes, covering the four checks listed
   under Changes.
3. `grep -n "aria-expanded" src/night.tsx`: at least one hit. `grep -n "boss-" src/night.tsx`:
   the section id is set.
4. `grep -n "many" src/night.tsx`: no hits.

## Verify (human)

Run `npm run dev`, drop `fixtures/merged-raid.txt` and pick the raid rogue.

- The overview table lists the 4 bosses with pulls, kills, score + Δ and FIX/WATCH/INFO fired
  counts, and every section below is folded. Pass: the whole night is visible without scrolling
  past any boss's details.
- Click Khalith's row. Pass: Khalith unfolds and scrolls into view, in a frame that makes its
  start and end obvious.
- Unfold a second boss. Pass: both stay open.
- Open a Khalith pull, then click "← Night summary". Pass: Khalith is open and in view, not the top
  of the page.
- Open a stored single-boss night from the Nights list. Pass: a one-row table and one folded
  section.

## As built

- `Night` takes a fifth fold prop, `onFocused()`, which `App` uses to clear `focus` after the
  scroll; without it a second click on the same row would not scroll.
- The header button sits inside the `h2` (button-in-heading accordion), since a heading inside a
  button is invalid HTML.

## Verification log

- 2026-12-21 task-verifier against 159d8b2: PASS (criteria 1–4). Its note that tier cells coloured
  only `fired` was fixed afterwards: the whole `fired/of` is now in the tier colour.
- 2026-12-21 Arnau: human checks pass.
