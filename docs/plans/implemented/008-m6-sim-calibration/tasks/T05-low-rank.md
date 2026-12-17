---
id: T05
title: Cast-below-top-rank finding
status: done
size: S
depends_on: [T01, T02]
---

# T05 — Cast-below-top-rank finding

## Outcome

`buildFindings` raises a FIX `low-rank` finding on every pull where a spell the sim casts was cast
at another spell ID. The finding shows in the summary and on the pull card through the existing
finding paths. A schema-3 pull with `cast_ids: null` raises nothing.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D7, D8, open question on schema-2 nights.
- `src/specs/deep-sub/findings.ts`, `src/specs/deep-sub/rules.ts`, `src/specs/deep-sub/rules.json`.
- `test-logs/sim-deep-sub.oracle.json`: `cast_ids` of the sim pull.
- `src/summary.ts`, `src/card.ts`: where each finding kind gets its row and card text.
- `scripts/findings.test.ts`.

## Changes

- `rules.json`:
  - top-level `top_rank: {name: [id, …]}` lists every `cast` spell in the sim log with the ID the
    sim casts (Death Mark `[1325758]`, Rupture `[11275]`, and so on);
  - `findings` gains `"low-rank": {"tier": "FIX", "label": "Cast below top rank"}`, placed after
    `casts-vs-possible`.
- `rules.ts` types both.
- `findings.ts`: the `low-rank` check counts casts in `cast_ids` whose ID is not in
  `top_rank[name]`, for names listed in `top_rank`. Names not listed are ignored. A `null`
  `cast_ids` gives no finding.
- `summary.ts` and `card.ts` give the kind its text in the existing style. The card names each spell
  and its cast and top-rank IDs. T08 adjusts the copy to the approved mock.
- `scripts/findings.test.ts`:
  - a pull with Death Mark `{"1316709": 5}` raises one FIX with count 5;
  - the sim pull raises none;
  - a `null` `cast_ids` raises none.
- A drift test checks that `top_rank` equals the names and IDs of `cast` spells in the sim pull's
  `cast_ids`.

## Verify (agent)

1. `npx vitest run --root . --reporter=verbose scripts/findings.test.ts` passes, listing the three
   `low-rank` cases.
2. `npx vitest run --root .` passes, including the `top_rank` drift case.
3. `node -e "const r=require('./src/specs/deep-sub/rules.json');console.log(r.findings['low-rank'].tier,JSON.stringify(r.top_rank['Death Mark']))"`
   prints `FIX [1325758]`.
4. `grep -rn --include=*.ts --include=*.tsx "1325758\|1316709" src` prints nothing: IDs live only
   in rules (roadmap D5).
5. `npm run typecheck && npm run lint && npm test` exits 0.

## Verify (human)

None.

## As built

- The synthetic `test-logs/` cast placeholder or rank-1 IDs, so `low-rank` now fires on every one with casts; the
  expected table in `scripts/findings.test.ts` gained those rows.
- A pull with `cast_ids: null` leaves "Cast below top rank" out of the card's passed list, and the summary row reads
  "spell IDs not stored" until T06 settles that copy.

## Verification log

- 2026-12-17 task-verifier vs HEAD (uncommitted tree): PASS, criteria 1–5. Noted: no test covers the card or summary
  text for `low-rank` (T08 revises it).
