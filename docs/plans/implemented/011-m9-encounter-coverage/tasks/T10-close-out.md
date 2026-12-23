---
id: T10
title: Close-out: HANDOFF, roadmap
status: done
size: S
depends_on: [T04, T05, T06, T08]
---

# T10 — Close-out: HANDOFF, roadmap

## Outcome

The domain reference and the roadmap describe the metrics as built, and the plan folder is archived.

## Context files

- `docs/HANDOFF.md` §5 (metrics 2–5 and 8–12) and §7.
- `docs/plans/ROADMAP.md`: D7, D8, D9, the Milestones table, Open questions, Changes.
- `CLAUDE.md`: the Layout section.

## Changes

- HANDOFF §5: boss units and the fallback (D1, D2), add time and boss time (D3, D4), the new keys, the
  hostile-source rule (D9), `guide` matching (D7), frontals as `tank` (D11), and `crippling_only` in the
  score (D6). Metric 10 today says a frontal is `avoidable` and that matching is by spell ID only;
  replace both.
- HANDOFF §7: a caveat that add time starts and ends at a hit, so running between targets counts to the
  one just left.
- ROADMAP: D7 gains `avoidable-hits` (WATCH) and `add-time` (INFO); D8 names history schema 5; D9 names
  `guide`, `bosses` and `adds`; M9 is `done`, linked under `implemented/`; the Changes entry quotes the
  old D7–D9 wording.
- If T09 is not `done`, set it to `dropped` with the reason, and add "Confirm the last two Barrow Deeps
  bosses from a log" to ROADMAP Open questions.
- Move the folder to `docs/plans/implemented/` and fix its relative links.

## Verify (agent)

1. `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`: all exit 0.
2. `grep -nE "boss_s|add_segments|casts_on_boss|crippling_only" docs/HANDOFF.md`: each key has a hit.
3. `grep -n "matching is by spell ID only" docs/HANDOFF.md`: no hits.
4. `docs/plans/011-m9-encounter-coverage` does not exist, and
   `docs/plans/implemented/011-m9-encounter-coverage/plan.md` does.
5. `grep -rnoE "\]\([^)h][^)]*\)" docs/plans/implemented/011-m9-encounter-coverage`: every path listed
   exists, relative to its file.

## Verify (human)

None.

## As built

- Done in two parts, because the log for T09 was expected first: HANDOFF, ROADMAP D7–D9 and `CLAUDE.md` on
  2026-12-22, the rest on 2026-12-23.
- ROADMAP D7's energy-capped rule now says boss time, and HANDOFF §7 also warns that `guide` tags are
  unconfirmed.

## Verification log

- 2026-12-23 task-verifier: PASS against 16a0e66, all 5 agent criteria. It found old folder paths in T08 and
  T09 and a stale T09 note in plan.md; both fixed.
