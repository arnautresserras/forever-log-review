---
id: T08
title: Docs, release, live check and close-out
status: agent-verified
size: S
depends_on: [T06, T07]
verifier: opus
---

# T08 — Docs, release, live check and close-out

## Outcome

The comparison works on the live site for Enhancement and Beast Mastery, and the milestone is closed.

## Context files

- `CLAUDE.md`: Commands, the `wcl-check` and `wcl-gaps` lines; Layout, `src/wcl/`
- `src/privacy.tsx`; `src/wcl/api.ts`: every query and its variables
- `docs/plans/ROADMAP.md`: M14's row, D12, and the RPGLogs open question
- `docs/plans/016-m14-comparison-other-specs/log.md`

## Changes

- `CLAUDE.md`: `wcl-check` and `wcl-gaps` take `SPEC` (`deep-sub` by default, `enhancement`, `beast-mastery`), and `wcl-check` takes `PLAYER`. A spec's `compare`
  rules turn its card on.
- Read the privacy page against `api.ts`: since T01 each kill of these specs costs one more request, for raid-wide events of fixed spell IDs. Change the page
  only if a sentence is no longer true.
- Before the release, ask Arnau whether RPGLogs has answered. On a "no", stop: he decides what the card keeps, for all three specs. Without an answer, he
  decides whether to release.
- Release only when Arnau says so: a push of `main` deploys, and both specs go live together (D5).
- Close out after the live checks: `LESSONS.md`, the roadmap, and this folder moves to `implemented/`.

## Verify (agent)

1. The privacy page is true: a read of `src/wcl/` — every request goes to `WCL_HOST`, only after a click, with only what the page names.
2. The docs match the scripts: a read of the `wcl-check` and `wcl-gaps` lines in `CLAUDE.md` against `scripts/wcl-check.ts` and `scripts/wcl-gaps.ts` — the
   variables and their defaults are right.
3. It builds: `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` — all pass.
4. No Warcraft Logs data is tracked: search the tracked files for each `picks[].name` and `picks[].code` in `fixtures/wcl/gaps-*.json` — no hits.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (live)

After Arnau has approved the push and GitHub Pages has deployed it:

1. On the live site, compare one Enhancement pull and one Beast Mastery pull: each lists its kills, notes and full table, and shows a kill's timeline under
   the pull's own.
2. Compare one Deep Sub pull: the card has the same groups and rows as before.
3. The browser's network list has requests only to the site, Google Fonts and `forever.warcraftlogs.com`.

## Verify (human)

- Arnau looks at the card on one pull of each of the two specs. Pass: the rows, notes and labels read as he ruled.

## As built

- `src/privacy.tsx` is unchanged: the extra request names only a public kill and spell IDs fixed by the spec.
- RPGLogs had not replied by 2026-12-27. Arnau approved the release without it, once the checks pass.

## Verification log

- 2026-12-27 BLOCKED (opus): criterion 4 needs `fixtures/wcl/`, only on Arnau's PC. The other four pass, 1 gap fixed
- 2026-12-27 criterion 4 passed: Arnau ran it on his PC, and approved the push of `main`. Live and human checks pending
