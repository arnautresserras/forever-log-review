---
id: T09
title: Draw the score in the app
status: done
size: M
depends_on: [T07, T08]
---

# T09 — Draw the score in the app

## Outcome

On the live app, the fixture night shows the score on each pull card, with group bars and hover
items. The summary shows the score sparkline and night score, and History shows the score row, all
matching the approved mock and using the calibrated baseline.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D9, D10.
- `docs/plans/008-m6-sim-calibration/reference/design-score.html`: the approved mock.
- `src/card.ts`, `src/summary.ts`, `src/history.ts`: the shapes from T08.
- `src/pull.tsx`, `src/night.tsx`, `src/history-view.tsx`, `src/styles.css`.

## Changes

- `pull.tsx`: the score and four bars in the card's head area, with the hover list the mock shows.
  Pulls under `min_alive_s` show "—" and the note.
- `night.tsx`: the score sparkline row, plus the night score with its delta in the last-night column.
- `history-view.tsx`: the score row.
- `styles.css`: only the classes these need, in the existing palette.
- No new dependency; any SVG is hand-rolled (roadmap D6).

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.
2. `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints nothing.
3. `git diff <base> -- package.json package-lock.json` shows no dependency change.
4. `npm run bench` reports a median under 3000 ms.

## Verify (human)

- Arnau runs `npm run dev`, drops the fixture and picks Karg. Pass:
  - each pull card shows a score and four bars matching the mock;
  - hovering a bar lists its items with both values;
  - pull cards show the Death Mark rank FIX;
  - the summary shows the sparkline and night score;
  - after saving, the History page shows the score row. Reopening the night from History shows the
    same scores without the log.

## As built

- The items panel always shows one group: the first on load, then whichever group was last hovered, focused or
  clicked, as the mock's default. A "You" value is highlighted when its item band is FIX (under 50% of its points).
- The night score also gets a "Night score" KPI tile with its delta, as the mock's summary artboard shows.
- The sparkline scales between the night's lowest and highest score; a pull too short to score breaks the line. Its
  footnote names no threshold, since `min_alive_s` is not in the summary shape.
- Also fixed plan.md's T08 item: a last-night "—" now reads `dim`.

## Verification log

- 2026-12-17 task-verifier: PASS (criteria 1–4; bench median 910 ms).
- 2026-12-17 Arnau: human checks PASS.
