---
id: T12
title: Privacy page, docs, live check and close-out
status: done
size: S
depends_on: [T05, T10, T11]
verifier: opus
---

# T12 — Privacy page, docs, live check and close-out

## Outcome

The comparison is live on the site, says what it sends, and the milestone is closed.

## Context files

- `src/app.tsx`: the routes and `footer`; the "Nothing is uploaded" lines
- `docs/plans/ROADMAP.md`: D8, D12, and M8's row and outline; `CLAUDE.md`; `docs/BRIEF.md`: where it speaks of network calls
- `docs/plans/015-m8-player-comparison/log.md`

## Changes

- A short page at `#privacy`, linked from the footer and from the comparison card. It says:
  - the log is read in the browser and never sent; History stays in this browser
  - nothing goes to Warcraft Logs until you press Compare; then it gets your login, the boss, the spec and which public kills to read
  - the login is kept in this browser until you log out; comparisons are gone when the tab closes
  - the app has no analytics, and the site is hosted on GitHub Pages
- The "Nothing is uploaded" lines stay: they are about the log.
- Roadmap D12's wording: the query is an encounter and a spec, or a public report's code, fight and player. Nothing WCL answers is stored.
- `CLAUDE.md`: `src/wcl/` and `src/similar.tsx` in Layout, the `wcl` scripts in Commands, `VITE_WCL_CLIENT_ID`, and the memory-only rule.
- If RPGLogs has answered, record it in `reference/wcl-api-terms.md` and tell Arnau what it changes. Do not add storage in this task.
- Close out: LESSONS.md, the roadmap, and move this folder to `implemented/`, after the live checks.

## Verify (agent)

1. The page draws and is linked: `npx vitest run --root . scripts/similar.test.tsx --reporter=verbose` — passes, with a case for the privacy page and
   both links.
2. The page is true: a read of `src/wcl/` — every request goes to `WCL_HOST` with only the fields the page names, and only after a click.
3. `npm run typecheck`, `npm run lint` and `npm test` — all pass, and `npm run build` passes.
4. No WCL data is tracked (skip if `fixtures/wcl/gaps-*.json` no longer exist): search the tracked files for each `picks[].name` and `picks[].code` in them — no hits.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (live)

After Arnau has set the repository variable `WCL_CLIENT_ID`, registered the Pages redirect URL and pushed `main`:

1. On the live site: log in, compare the Chillhowl kill, reload, and find the login kept and the comparison gone.
2. The browser's network list has requests only to the site, Google Fonts and `forever.warcraftlogs.com`.

## Verify (human)

- Arnau reads the privacy page. Pass: he agrees with every sentence.

## As built

- The page also names Google Fonts, the login on Warcraft Logs' own page, and that a reload clears comparisons.

## Verification log

- 2026-12-25 PASS (opus), 3 gaps fixed
- 2026-12-25 live checks pass (Arnau), and Arnau closed the task
