---
id: T07
title: Live-site close-out
status: done
size: S
depends_on: [T06]
---

# T07 — Live-site close-out

## Outcome

M3 works on the deployed Pages site with the fixture inside the 5 s budget. The roadmap marks M3
done, and this plan moves to `implemented/`.

## Context files

- `docs/plans/004-m3-review-ui/plan.md`: goal, done means and Found while working.
- `docs/plans/ROADMAP.md`: the M3 row, open questions and Changes.
- `.github/workflows/`: the deploy jobs.
- `CLAUDE.md`: commands and layout, in case M3 added any.

## Changes

- Push to `main`. Confirm that the CI `check`, `build` and `deploy` jobs are green
  (`GH_HOST=github.com gh run list --limit 3`).
- `ROADMAP.md`:
  - M3 status → `done`, with the plan link moved to `implemented/004-m3-review-ui/`.
  - A Changes line records the browser elapsed time on the fixture and any open question this
    plan closed.
- `CLAUDE.md`: update Layout if M3 added top-level files Arnau should know about, such as
  `src/worker.ts` and `src/summary.ts`. Nothing else.
- Move `docs/plans/004-m3-review-ui/` to `docs/plans/implemented/`. Every task must be `done`
  or `dropped`.

## Verify (agent)

1. `GH_HOST=github.com gh run list --branch main --limit 1 --json conclusion -q '.[0].conclusion'`
   prints `success`.
2. `npm run oracle -- --strict && npm run bench` both exit 0.
3. `grep -n "| M3 " docs/plans/ROADMAP.md` shows status `done` and a link to
   `implemented/004-m3-review-ui/`. `test -d docs/plans/implemented/004-m3-review-ui` succeeds.
4. `git ls-files fixtures` prints nothing.

## Verify (human)

- On the live Pages URL, in a fresh browser profile, drop the fixture and pick Karg. Pass:
  - the elapsed time shown is ≤5 s;
  - the summary and pull 14 match what T05/T06 passed locally;
  - the footer shows the deployed commit.
- With DevTools' Network tab open during the drop and review, check that no request carries
  log data. Only the page, its assets and Google Fonts are requested (roadmap D12, plan D9).
- Read the FIX findings for the night once, as a user. Pass: each one tells you something you
  would act on, or the threshold to tune goes under ROADMAP open questions.

## As built

## Verification log
- 2026-12-15, task-verifier vs 2acdd99: PASS (criteria 1–4).
- 2026-12-15, human (Arnau): PASS on the live site at f1254b8. Elapsed 0.8 s, summary and pull 14 match, footer shows the commit, no log data in Network, every FIX finding actionable.
