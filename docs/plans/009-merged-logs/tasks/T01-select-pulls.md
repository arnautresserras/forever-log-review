---
id: T01
title: Oracle and core leave out non-raid pulls
status: done
size: M
depends_on: []
---

# T01 — Oracle and core leave out non-raid pulls

## Outcome

The oracle and `buildReport` review only raid pulls the player is in, and both report the other
pulls in `left_out` with a reason. A synthetic merged log covering every reason and two nights is
compared in CI.

## Context files

- `oracle/reference_metrics.py` — encounter slicing (`encs`), the `no COMBATANT_INFO` exit, the
  report loop and the final `json.dump`.
- `src/core/parse.ts` — `Encounter`, `createParser`, `LogErrorCode`, `detectRogues`.
- `src/core/pull.ts` — `pullEvents`, `raidMembers`; `selectPulls` goes here.
- `src/specs/deep-sub/report.ts` — `buildPull`, `buildReport`, `Report`.
- `src/specs/deep-sub/timeline.ts` — `buildTimelines`.
- `src/core/unclassified.ts` — `unclassifiedAbilities`.
- `src/specs/deep-sub/rules.json`, `src/specs/deep-sub/rules.ts`, `scripts/rules.ts` — rules
  shape and loading.
- `scripts/testlog.ts`, `scripts/make-test-logs.ts` — synthetic line builders, `clock`, `errors`.
- `scripts/test-logs.test.ts`, `scripts/unclassified.test.ts`, `scripts/timeline.test.ts` — tests.

## Changes

- `rules.json` gains `"pulls": {"min_raid_size": 6}`, typed in `rules.ts`; the oracle reads it
  from the same file (roadmap D5).
- Oracle first (roadmap D3): parse `size = int(r[4])` from `ENCOUNTER_START` and keep the
  encounter's 1-based `index`. Each encounter is reviewed or left out with one reason, in this
  order: `not-raid` (size below `min_raid_size`), `no-roster` (no `COMBATANT_INFO`),
  `not-in-roster` (`ME` not among them) (D1). Remove the `sys.exit`. Number reviewed pulls 1…k.
  Output `{player, guid, pulls, left_out: [{index, encounter, encounter_id, reason}]}` (D2).
- `Encounter` gains `index`, `size` (number) and `instance` (string) (D3).
- `selectPulls(facts, guid, minRaidSize)` in `src/core/pull.ts` returns
  `{pulls: Encounter[], left_out: LeftOut[]}`, with the same reasons and order as the oracle.
- `buildReport` builds pulls from `selectPulls` and returns `left_out`; `buildPull` no longer
  throws. Remove `no-combatant-info` and `player-not-in-pull` from `LogErrorCode`; delete both
  `test-logs/errors/` files and their `errors` entries. `app.tsx`'s `messages` record loses their
  two screens so typecheck passes (T03 adds the new states).
- `buildTimelines(facts, guid, rules)` and `unclassifiedAbilities` take the selected pulls: their
  outputs line up with `report.pulls` and never include a left-out pull. `unclassifiedAbilities`
  takes an encounter list instead of reading `facts.encounters`.
- `detectRogues` lists only players in the roster of at least one pull of size ≥ `min_raid_size`.
- `encounterStart` in `scripts/testlog.ts` takes a size (default 10). New scenario
  `test-logs/merged.txt` (player `Testrogue-Realm-EU`), in order: a size-5 pull without the
  player; a size-5 pull with the player; a raid pull with the player (night A); a raid pull with
  no `COMBATANT_INFO`; a raid pull whose roster lacks the player; a raid pull with the player on
  the next day (night B, via `clock`). Use a made-up dungeon encounter ID absent from
  `rules/encounters`.
- Regenerate every `test-logs/*.oracle.json` (each gains `left_out`), with `npm run oracle` or the
  direct Python command in plan.md Constraints.

## Verify (agent)

1. `npm run typecheck` — exits 0.
2. `npm run lint` — exits 0.
3. `npm test` — passes, including `test-logs.test.ts` for `merged.txt`.
4. `node -e "const o=require('./test-logs/merged.oracle.json');console.log(o.pulls.map(p=>p.pull).join(','),o.left_out.map(l=>l.index+':'+l.reason).join(','))"`
   — prints `1,2` then `1:not-raid,2:not-raid,4:no-roster,5:not-in-roster`.
5. `python3 -I oracle/reference_metrics.py test-logs/merged.txt Testrogue-Realm-EU | diff - test-logs/merged.oracle.json`
   — no output.
6. `ls test-logs/errors` — lists only `advanced-logging-off.txt`.
7. `grep -rn "player-not-in-pull\|no-combatant-info" src scripts oracle` — no hits.
8. `grep -n "min_raid_size" src/specs/deep-sub/rules.json oracle/reference_metrics.py src/core/pull.ts`
   — hits in `rules.json` and the oracle; `pull.ts` has none (it takes the size as a parameter).
9. `npx vitest run --root . -t "merged"` — includes a test that `buildTimelines` and
   `unclassifiedAbilities` on `merged.txt` cover 2 pulls, and that `detectRogues` on `merged.txt`
   lists `Testrogue-Realm-EU` but not a rogue present only in a size-5 pull.

## Verify (human)

none

## As built

- `buildTimelines` keeps its signature and calls `selectPulls` itself; `unclassifiedAbilities` takes
  the pulls. The worker's `starts` already come from `selectPulls` (D4), ahead of T02.
- The merged log adds Rime Shard (unlisted) on the mage in pulls 3, 5 and 6, so the unclassified
  test proves a left-out raid pull stays out (`pulls: 2`).

## Verification log

- 2026-12-20 — FAIL — criterion 9: no test showed a left-out raid pull kept out of the unclassified panel.
- 2026-12-20 — PASS — all 9 agent criteria met.
