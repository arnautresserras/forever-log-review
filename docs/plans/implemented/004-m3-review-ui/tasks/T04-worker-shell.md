---
id: T04
title: Worker, drop zone, picker and errors
status: done
size: M
depends_on: [T02, T03]
---

# T04 — Worker, drop zone, picker and errors

## Outcome

On the site, the reviewer drops or chooses a log. A progress bar fills while a Worker parses it,
the reviewer picks a rogue (the last choice is remembered), and the app holds
`{report, findings, unclassified}` plus the elapsed time. A refused log shows a clear message
instead.

## Context files

- `src/app.tsx`, `src/main.tsx`, `index.html`, `vite.config.ts`.
- `src/core/parse.ts`: `createParser`, `detectRogues`, `findPlayer`, `LogError` and its codes.
- `src/specs/deep-sub/report.ts`, `src/specs/deep-sub/findings.ts` (T02),
  `src/core/unclassified.ts` (T03).
- `scripts/rules.ts`: how Node loads the rules; the Worker does the same with Vite imports.
- `test-logs/errors/*.txt`: one log per refusal, for checking the error screens.
- `docs/plans/implemented/004-m3-review-ui/reference/design-night-summary.html`: the header bar (file
  name, size, "read locally, nothing uploaded", player button, "Open another log") and the visual
  language: colours, chips, cards and the Google Fonts link.

## Changes

- New `src/worker.ts`, a module Worker started with
  `new Worker(new URL('./worker.ts', import.meta.url), {type: 'module'})`.
  - **Rules:** import `src/specs/deep-sub/rules.json`, plus
    `import.meta.glob('../rules/encounters/*.json', {eager: true, import: 'default'})` merged in
    sorted path order, as `scripts/rules.ts` does (plan 003 D7).
  - **Reading:** `{type: 'open', file}` reads `file.stream().pipeThrough(new TextDecoderStream())`
    into `createParser().push`.
  - **Messages it posts** (plan D4):
    - `{type: 'progress', bytes, total}` while reading;
    - `{type: 'rogues', rogues, startedAt}`, where `startedAt` is the first encounter's start
      time, for the page title;
    - or `{type: 'error', code, line?, pull?, message}`.
  - **Picking:** `{type: 'review', guid}` builds the report, findings and unclassified list from
    the Facts it kept, and posts `{type: 'review', report, findings, unclassified, ms}`. It
    never posts Facts. A `LogError` from `buildReport` (for example `player-not-in-pull`) is
    posted as an error.
- **App states** in `src/app.tsx`: `empty → reading → picking → reviewed | error`.
  - **Empty:** a drop zone over the whole page plus a file button (`<input type="file"
    accept=".txt">` with a label). It reassures that the log stays in the browser.
  - **Reading:** a progress bar from `bytes/total`.
  - **Picking:** one button per detected rogue. If the name in `localStorage` key `flr.player`
    is among the rogues, it is reviewed at once (P3). The header's player button reopens the
    picker without re-reading the file.
  - **Reviewed:** for this task, a plain placeholder listing pull numbers with their tally
    (`FIX·WATCH·INFO` kinds). T05 replaces it.
  - The header shows file name, size and elapsed seconds ("read and reviewed in 2.1 s"). The
    time runs from the drop until the review message arrives (roadmap D10 budget ≤5 s).
- **Error messages,** one per `LogError` code plus an unexpected-error fallback:
  - `advanced-logging-off` names the header line and gives the steps to turn on Advanced
    Combat Logging in-game, then says to log again next raid (plan D11).
  - The others say what was wrong and which pull or line.
- **Fonts:** add the Google Fonts `<link>` to `index.html` (plan D9). Create one stylesheet
  for the canvas's tokens (colours, chips, cards, `.num`), imported by `main.tsx`. T05 and T06
  extend it.
- Keep the version · commit footer from M0.

## Verify (agent)

1. `npm run build` exits 0, and `dist/assets/` contains a separate worker chunk:
   `ls dist/assets | grep -i worker` prints at least one file.
2. `grep -rnE "fetch\(|XMLHttpRequest|sendBeacon" src` prints no hits (roadmap D12).
3. `grep -rn "readAsText\|\.text()" src` prints no hits: the file is streamed, never read as one
   string (roadmap D10).
4. `grep -rnE "advanced-logging-off|player-not-found|no-combatant-info|player-not-in-pull|bad-line" src/app.tsx src/*.tsx`
   finds a message for every `LogErrorCode`.
5. `npm run typecheck && npm run lint && npm test` exits 0, and `git ls-files fixtures` prints
   nothing.

## Verify (human)

- Run `npm run dev` and drop `fixtures/WoWCombatLog-121426_211114.txt`. Pass:
  - the progress bar moves;
  - Karg is listed among the rogues;
  - after picking, 14 pulls show tallies;
  - the elapsed time shown is ≤5 s.
- Reload and drop the fixture again. Pass: Karg is reviewed without the picker.
- Drop each file in `test-logs/errors/`. Pass: each shows its own message, and the
  advanced-logging one shows the how-to steps.
- Look at the empty, reading and picker screens next to the canvas header. Pass: same colours,
  type and button styles.

## As built

- Elapsed time is (drop to rogues message) + (pick to review message), so the time spent on the
  picker is not counted. On the remembered-player path it equals drop to review.
- The worker's `ms` (review build time) shows as the elapsed time's tooltip, to tell compute from
  structured-clone cost.
- The `player-not-found` message cannot show: the Worker picks by GUID and never calls `findPlayer`.
- The Advanced Combat Logging steps (Esc, Options, System, Network, then `/combatlog`) are not
  sourced from HANDOFF or BRIEF; check them in the WoW Forever client.

## Verification log

- 2026-12-15, task-verifier vs b52c0af: PASS (criteria 1–5). Criterion 2's grep as written fails
  in Git Bash (GNU grep 3.0, `Unmatched ( or \(`); with `LC_ALL=C` or `'fetch[(]|…'` it finds nothing.
- 2026-12-15, Arnau: human checks PASS; the review is fast.
