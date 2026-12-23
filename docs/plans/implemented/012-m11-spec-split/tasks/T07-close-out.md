---
id: T07
title: Close-out
status: done
size: S
depends_on: [T02, T06]
verifier: default
---

# T07 — Close-out

## Outcome

The docs describe the split, and M12 can be planned from them.

## Context files

- `CLAUDE.md`: Layout and Rules
- `docs/HANDOFF.md`: §5 item 12, which names `src/specs/deep-sub/score.ts`
- `docs/plans/ROADMAP.md`: Milestones table, M11 and M12 outlines
- `docs/plans/LESSONS.md`; this plan's `log.md`

## Changes

- `CLAUDE.md` Layout: `src/core/` holds the shared metrics; `src/specs/spec.ts`, `index.ts` and the shared findings; what a
  spec folder contains; `oracle/shared.py` and `oracle/specs/`; the golden files, and that they are updated only for an
  intended visible change.
- `CLAUDE.md` Rules: shared code receives a `Spec` and never names a spec's spells.
- `docs/HANDOFF.md`: fix paths that moved.
- `ROADMAP.md`: M11 `done`, its outline deleted; anything M12 must know from the build goes in M12's outline,
  starting with `isTimeline` in `history.ts`, which checks imported timelines for Deep Sub's keys.
- `LESSONS.md`: add what would change the next plan.
- Move the folder to `docs/plans/implemented/`. If `git mv` of the folder fails on Windows, move its files one by one.

## Verify (agent)

1. All gates pass together: `npm run typecheck && npm run lint && npm test && npm run build` — exits 0.
2. The oracle gate passes: `npm run oracle -- --strict` — exits 0, every line `mismatches 0`.
3. Goldens are as T01 wrote them:
   `git log --oneline --diff-filter=M 747e4c7..HEAD -- test-logs/golden` — prints nothing.
4. Paths named in the docs exist: every `src/`, `oracle/` and `scripts/` path in the Layout section of `CLAUDE.md` is a file or
   folder in the repo.
5. The roadmap shows M11 as done and links the moved folder: `grep -n "| M11 |" docs/plans/ROADMAP.md` — `done`, with a link
   to `implemented/012-m11-spec-split/`.

## Verify (live)

1. After the push to `main` and the Pages deploy, the site shows the new commit and a dropped log is reviewed as before.

## Verify (human)

none

## As built

## Verification log

- 2026-12-23 PASS (session model), 1 gap fixed
- 2026-12-23 live check PASS (Arnau)
