---
id: T04
title: Header nav and History date links
status: done
size: S
depends_on: []
---

# T04 — Header nav and History date links

## Outcome

From History or a stored night, the header's "Review" link or the brand leads back. On History,
each night's date opens that stored night.

## Context files

- `src/app.tsx`: the header (`.bar`, `.bar-left`, `.bar-right`), the `route` and `stored` memos,
  and `historyGuid`.
- `src/history-view.tsx`: the grid's night column headers.
- `src/styles.css`: the `.bar` rules.

## Changes

- `app.tsx` header (D8):
  - The brand becomes `<a class="brand" href="#">`.
  - A `<nav>` in `.bar-right` holds "Review" (`href="#"`) and "History" (`href="#history"`), and
    replaces today's lone History link. `aria-current="page"` goes on History when
    `hash === '#history'` and on Review otherwise.
  - The nav shows under today's condition for the History link: a log is open or `records` is
    non-empty.
- `history-view.tsx` (D9): each night column header's date is `<a href={`#night-${n}`}>`.
- `styles.css`:
  - The brand link keeps today's brand look.
  - The nav links sit with the bar's buttons.
  - The current link is marked by colour and an underline, not only by colour.

## Verify (agent)

1. `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`: all exit 0.
2. `grep -n 'aria-current' src/app.tsx`: at least one hit.
3. `grep -n 'href="#"' src/app.tsx`: hits for the brand and the Review link.
4. `grep -n '#night-' src/history-view.tsx`: one hit.

## Verify (human)

Run `npm run dev` with history stored and no log open.

- Open History. Pass: History is marked, and clicking Review or the brand shows the drop page
  with the Nights list.
- On History, click a night's date. Pass: that stored night's summary opens, and Review or the
  brand leads back to the drop page.
- Drop a log, then open History and click Review. Pass: the log's night summary shows again.

## As built

## Verification log

- 2026-12-21 task-verifier: PASS, all 4 agent criteria. Human checks pending.
- 2026-12-21 Arnau: human checks pass.
