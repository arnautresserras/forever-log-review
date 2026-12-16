---
id: T01
title: Two synthetic nights
status: done
size: M
depends_on: []
---

# T01 — Two synthetic nights

## Outcome

`test-logs/` holds two three-pull nights of `Testrogue-Realm-EU`, a week apart, with committed
oracle output. Night A runs past midnight and has the `dm-wait` FIX in every pull; night B has
it in one pull. Later tasks test history and comparison on them, and Arnau drops them in the
browser to check the comparison views.

## Context files

- `docs/plans/006-m4-history/plan.md`: the night rule (incidental list) and D5.
- `scripts/testlog.ts`: line builders; `stamp` fixes the date at 12/14/2026.
- `scripts/make-test-logs.ts`: the scenarios, especially `dm-ready-cp` (a Death Mark wait at
  ≥4 CP) and `basic`.
- `scripts/test-logs.test.ts`: compares every `test-logs/*.txt` with its `.oracle.json`.
- `src/specs/deep-sub/rules.json`: the `dm-wait` threshold (`min_s`) and the Death Mark
  cooldown the waits depend on.
- `src/specs/deep-sub/findings.ts`: `buildFindings`.

## Changes

- `scripts/testlog.ts`: `stamp` rolls over the date, so a time before or after the 12/14/2026
  base day gets the right `MM/DD/YYYY`. Lines of the existing scenarios must come out
  byte-identical.
- `scripts/make-test-logs.ts`: add scenarios `night-a` and `night-b`:
  - Night A: header once, then three Chillhowl pulls, starting 12/07/2026 23:40, 12/07/2026
    23:52 and 12/08/2026 00:05. Under the plan's 6 h rule they are one night, `2026-12-07`.
  - Night B: three Chillhowl pulls starting 12/14/2026 21:00, 21:10 and 21:20.
  - Every pull has its own `ENCOUNTER_START`/`ENCOUNTER_END` and a `COMBATANT_INFO` for every
    raid member. The rogue is `ROGUE` in both nights, so the GUID is the same.
  - In night A every pull holds a Death Mark wait with `ready_4cp_s` ≥ the `dm-wait` `min_s`.
    In night B only pull 2 does, and the other two pulls cast Death Mark on time.
- `scripts/nights.test.ts` (new): parses both nights with `buildReport` and `buildFindings`
  (rules from `scripts/rules.ts`) and asserts:
  - the `dm-wait` finding fires in pulls 1, 2 and 3 of night A and only in pull 2 of night B;
  - both reports have the same `guid`.
- Run `npm run test-logs`, then `npm run oracle` to write the two `.oracle.json` files.

## Verify (agent)

1. `npm run test-logs && git status --porcelain test-logs` lists only new files
   (`?? test-logs/night-a.txt`, `?? test-logs/night-b.txt` and their `.oracle.json`). No existing
   file shows as modified.
2. `npm run oracle` exits 0 (needs the fixture, local only).
3. `grep -c ENCOUNTER_START test-logs/night-a.txt test-logs/night-b.txt` prints 3 for each.
4. `grep ENCOUNTER_START test-logs/night-a.txt` shows two lines dated `12/07/2026 23:` and one
   dated `12/08/2026 00:`.
5. `npm test` passes, including `scripts/test-logs.test.ts` on `night-a.txt` and `night-b.txt`
   and `scripts/nights.test.ts`.
6. `grep -rn "Karg\|Threepeaks" test-logs scripts --exclude=bench.ts --exclude=oracle.ts` prints
   nothing. Those two run on the private fixture and default `PLAYER` to it (001 T03).

## Verify (human)

None.

## As built

## Verification log

- 2026-12-16 FAIL (task-verifier, base HEAD b4e06b3): criteria 1–5 pass; 6 fails on the default
  `PLAYER` in `scripts/bench.ts:10` and `scripts/oracle.ts:9`, both already on `main` and
  untouched by this task. Planning gap, waiting on Arnau's call.
- 2026-12-16 PASS (task-verifier, base HEAD b4e06b3): criteria 1–6 pass, 6 on the narrowed
  wording. `npm test` 71 passed; oracle 0 mismatches on the fixture and both nights.
