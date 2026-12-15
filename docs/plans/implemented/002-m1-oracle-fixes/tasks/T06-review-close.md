---
id: T06
title: Arnau's WCL review and M1 close-out
status: done
size: S
depends_on: [T02, T03, T04, T05]
---

# T06 — Arnau's WCL review and M1 close-out

## Outcome

Arnau has checked every value that M1 changed against the 14 Dec Warcraft Logs report. Values
that disagree are fixed in the oracle or explained. The docs then record M1 as done and the
riskiest assumption as closed.

## Context files

- `docs/plans/implemented/002-m1-oracle-fixes/plan.md` — decisions D1–D7 (what each new key means).
- `oracle/diff_oracle.py`, `fixtures/oracle.baseline.json`, `fixtures/oracle.json`.
- `docs/plans/ROADMAP.md` — riskiest assumption, M1 row, open questions.
- `docs/HANDOFF.md` §6.

## Changes

- Agent: run `npm run oracle`, then `python -I oracle/diff_oracle.py fixtures/oracle.baseline.json fixtures/oracle.json > fixtures/m1-review.txt`.
  Hand Arnau a review sheet in chat, grouped by pull. Each row gives the key, the old and new
  values, and the WCL view to open:
  - `raid_rank`: Damage Done, boss only;
  - `deaths[].killing_blow`: Deaths tab;
  - `avoidable_hits`: Damage Taken by ability, all players;
  - `cp_when_ready`: Events filtered to the player's casts and resources.

  The sheet stays out of git: it holds other players' data.
- Arnau marks each row OK or wrong. For each wrong row, the agent fixes the oracle first
  (roadmap D3), regenerates, and re-checks that row with Arnau.
- After sign-off:
  - HANDOFF §6: update the table only if a headline value moved; otherwise add a line saying
    §6 is unchanged after M1.
  - ROADMAP: riskiest assumption marked closed with the 197/197 result; M1 status `done`, with
    a link to `implemented/002-m1-oracle-fixes/`; a dated Changes entry.
  - Move this plan folder to `docs/plans/implemented/`.

## Verify (agent)

1. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); p=d['pulls']; c=[x['cp_check'] for x in p]; print(sum(x['matched'] for x in c), sum(x['total'] for x in c), all(k in p[0] for k in ('cp_check','avoidable_hits','raid_rank','deaths')))"`
   — prints `197 197 True`.
2. `npm run oracle && npm run typecheck && npm run lint && npm test` — all exit 0.
3. `grep -n "| M1 |" docs/plans/ROADMAP.md` — the row shows `done` and links
   `implemented/002-m1-oracle-fixes/`.
4. `test -d docs/plans/implemented/002-m1-oracle-fixes && test ! -d docs/plans/002-m1-oracle-fixes`
   — exits 0.
5. `git ls-files fixtures` — prints nothing.

## Verify (human)

- Arnau opens the 14 Dec report on Warcraft Logs and checks each review-sheet row in the view
  named for it. Pass: every row is marked OK, or a wrong row has an oracle fix that Arnau
  re-checked. A wrong row he chooses not to fix is recorded in HANDOFF §7 as a caveat.

## As built

## Verification log

- 2026-12-15 task-verifier: PASS (criteria 1–5). Human: Arnau marked every review-sheet row OK against the 14 Dec WCL report; no oracle fix needed.
