---
id: T12
title: Start page, wording and close-out
status: done
size: S
depends_on: [T11]
verifier: default
---

# T12 — Start page, wording and close-out

## Outcome

The app speaks to any reviewed spec, the docs match it, and Gebe has reviewed a log on the live site.

## Context files

- `src/app.tsx`: `messages` and the markup from `<header`; `index.html`: the favicon
- `src/worker.ts`: the `players` message
- `CLAUDE.md`: the intro, Commands and Layout; `docs/HANDOFF.md`: §5, "Enhancement metrics"
- `docs/plans/ROADMAP.md`: the M12 row and outline

## Changes

- Start page (Arnau): eyebrow "Raid log review", a generic icon, no spec named. The favicon is generic too.
- One picker, each player with their class icon and spec name: "Pick a player", "Players found in this log. The choice is
  remembered for the next log." With none: "No Deep Sub Rogue or Enhancement Shaman raid pull was found in this log."
- Other shared text loses "rogue", and the Advanced Combat Logging message says "Resources such as energy and mana exist
  only in the advanced fields".
- `CLAUDE.md`: two specs, the Enhancement folder, `SPEC` for `npm run oracle`, and the test logs in subfolders.
- HANDOFF §5: the Enhancement score and findings, in one short paragraph.
- ROADMAP: M12 `in-progress` until the live check, then `done` with its outline removed, as `roadmap-log.md` records.

## Verify (agent)

1. No spec wording in shared screens: `command grep -niE 'rogue|deep sub|combo point' src/app.tsx src/night.tsx src/pull.tsx src/history-view.tsx index.html`
   — only the "No Deep Sub Rogue or Enhancement Shaman" sentence and CSS class names.
2. An empty log still explains itself: the three picker states (players, none in a reviewed spec, no raid pull) are each
   reachable in the code, the last still listing the pulls.
3. `CLAUDE.md` names only commands and paths that exist.
4. `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run oracle -- --strict` — each exits 0;
   `git ls-files fixtures` prints nothing.

## Verify (live)

1. After Arnau pushes and Pages deploys, history survives: Arnau's stored nights open on the live site as before.
2. Gebe drops a log on the live site. Pass: the Enhancement pulls are scored, and an export imports back with 0 replaced.

## Verify (human)

- In `npm run dev`, Arnau looks at the start page and the picker with `fixtures/merged-raid.txt`. Pass: both players show
  with the right icon and spec name.

## As built

- The generic icon is the book already bundled for "Spell rank", named "Combat log" in `icons.json`; the favicon is the same file.

## Verification log

- 2026-12-23 PASS (default model), 1 gap fixed
- 2026-12-23 human check PASS (Arnau), start page and picker
- 2026-12-23 live check PASS, reported by Arnau
