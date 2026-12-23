---
id: T05
title: Generic card and timeline
status: done
size: M
depends_on: [T04]
verifier: default
---

# T05 — Generic card and timeline

## Outcome

The pull card draws whatever tables, lanes and charts the spec hands it, and Deep Sub's cards look the same.

## Context files

- `src/card.ts`, `src/timeline.ts`: all
- `src/pull.tsx`: `TimelineChart`, `Legend`, `Waits`, `Finding`, `Side`
- `src/specs/deep-sub/timeline.ts`: `Timeline`, `readyWindows`
- `src/specs/spec.ts`

## Changes

- `Spec` gains the card part (KPIs, article builders, uptime threshold, score value formats, the text for a skipped score
  item) and the timeline part (a function from pull and stored timeline to the view below).
- `TimelineView` becomes generic, all of it data:
  - lanes, one of which may be the tall one that carries windows;
  - windows, each with its tier, held spans and title;
  - `charts`: a list of step charts, each with label, icon, scale marks, points, top-edge spans and CSS class. Deep Sub
    hands over combo points and energy;
  - aura rows, with a maximum for stacked ones;
  - legend entries.
- Alive, dead, add and marker handling stays shared.
- `Article.waits` becomes a generic table: columns, and rows of cells with text, spells or a tier chip. The Death Mark
  waits table is built in `src/specs/deep-sub/`.
- `buildCard` takes a `Spec`, and the casts to Deep Sub's `Report` and `Timeline` that T04 left in it go.
- `Card` loses `readyCp`, `waitFix` and `waitNear`.
- Deep Sub's builders move to `src/specs/deep-sub/card.ts` and `timeline-view.ts`. Builders of the shared kinds go
  beside the shared findings.
- CSS class names stay, so `src/*.css` is untouched.
- The stored `Timeline` shape doesn't change.

## Verify (agent)

1. Pages, records and tests are unchanged: `npm test` — exits 0.
2. No golden file was edited: `git status --short test-logs` — prints nothing.
3. The shared card code words nothing about Deep Sub:
   `grep -niE "death.?mark|rupture|garrote|shank|deadly|crippling|combo|energy|readyCp" src/card.ts src/timeline.ts src/pull.tsx`
   — no hits.
4. Another resource can be drawn: `scripts/spec.test.ts` builds a card for the stub spec with one chart named `Mana`, no
   windows and no stored combo points — passes in `npm test`.
5. A pull without a stored timeline still has a card: a case in the same test passes `timelines: [undefined]` and gets
   `missing: true`.
6. Styles are untouched: `git status --short -- 'src/*.css'` — prints nothing.
7. Types and lint hold: `npm run typecheck && npm run lint` — exits 0.

## Verify (human)

- `npm run dev`, drop the fixture log, open a pull card with a Death Mark wait. Pass: the timeline, its legend, the
  tooltips and the score's hover panel look and behave as on the live site.

## As built

- Every spec's stored timeline extends `SharedTimeline` (`alive`, `adds`) in `src/specs/spec.ts`, which the shared part reads.
- Shared article builders are in `src/specs/shared-articles.ts`. `addTimeArticle` takes the list of what the spec leaves out.
- An article builder returns undefined when another kind's article covers the finding; `unchecked` names kinds a pull can't pass.
- `Card.pull` went too: only the waits table read it.
- Existing tests pass a `Spec` and read the Energy chart where they read `energy` and `capped`; what they assert is the same.

## Verification log

- 2026-12-23 PASS (session model), 2 gaps fixed
- 2026-12-23 human check PASS (Arnau)
