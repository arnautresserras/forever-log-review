---
id: T02
title: Build from talents, per pull
status: done
size: M
depends_on: [T01]
verifier: default
---

# T02 — Build from talents, per pull

## Outcome

The oracle and the TS core both name the class and talent tree a player used in each pull, from the same rules files.

## Context files

- `src/core/parse.ts`: `Ev`, `toEvent`
- `src/core/pull.ts`: `raidMembers`
- `oracle/shared.py`: `RULES`, `raid_members`
- `oracle/reference_metrics.py`
- `scripts/testlog.ts`: `combatant`
- `scripts/make-test-logs.ts`: `ROGUE` and its `combatant` calls
- `scripts/convert-sim.ts`: the `combatant` call

## Changes

- New `rules/classes/rogue.json` and `rules/classes/shaman.json`: `{ "class": "Shaman", "trees": { "<name>": [first, last] } }`,
  talent node IDs, ends included.
  - Shaman, from Gebe's two builds: Restoration 104724–104739, Enhancement 104740–104756, Elemental 104757–104772.
  - Rogue: Subtlety 105737–105756, from Arnau's build. Assassination 105709–105736 and Combat 105757–105777 are inferred;
    mages use 105778 on.
  - A few nodes sit outside their tree's range (104729, 105708, 110866). Ignore a node no range holds; the main tree is
    clear without them.
- `COMBATANT_INFO` lists talents as the first `[(node,entry,rank),…]` group. The parser keeps node and rank for each
  roster line.
- `buildOf(talents)` in a new `src/core/build.ts`, and `build_of` in `oracle/shared.py`: `{ class, tree }` of the tree with
  the most points (D2). A tie goes to the first tree in the file. No talents, or none in any range: no build, never a
  guess from spells.
- The oracle's output gains a top-level `builds` list, one entry per pull: `{"class", "tree"}` or `null`. Pull objects do
  not change. `scripts/oracle.ts` compares `builds` too.
- `combatant` in `testlog.ts` takes optional talents. The test rogue gets a Subtlety build and the test shaman an
  Enhancement build. Regenerate the logs and their `.oracle.json`.
- Nothing uses the build to choose pulls yet.

## Verify (agent)

1. Builds are read right: `npx vitest run --root . src/core/build.test.ts` — passes, with cases for Enhancement,
   Restoration, Subtlety, a tie, a node in no range, an empty talent list and a roster line without a talent group.
2. Python and TS agree: `npm run oracle -- --strict` — exits 0 with 0 mismatches.
3. Real logs classify as known: for Gebe on `fixtures/WoWCombatLog-121426_211114.txt`, the oracle's `builds` are
   Restoration for pulls 9–12 and Enhancement for the other ten. The name is in the log; don't write it to a tracked file.
4. No page or stored record moved: `npm test`, then `git status --short test-logs/golden` — tests pass, nothing listed.
5. In each `test-logs/*.oracle.json`, only `builds` is new: `git diff -U0 <base> -- 'test-logs/*.oracle.json'` — every
   changed line belongs to `builds` or is a comma before it.
6. `npm run typecheck` and `npm run lint` — both exit 0.

## Verify (human)

- None.

## As built

- Started from `6aac7a3`, all checks green.
- Combat ends at 105777, not 105780: both mages in the fixture have 105778, and would have been Combat rogues.
- `builds` is not in `Report`, so no page or record sees it: `pullBuilds` in `build.ts` gives it to the oracle runner and
  `scripts/test-logs.test.ts`.

## Verification log

- 2026-12-23 PASS (session model), 0 gaps fixed
