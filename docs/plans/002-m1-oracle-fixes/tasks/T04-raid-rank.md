---
id: T04
title: Raid rank by boss damage
status: done
size: S
depends_on: [T03]
---

# T04 — Raid rank by boss damage

## Outcome

Every pull reports `raid_rank: {rank, of}`: where the player places among that pull's raid
members by total damage to the boss, with pets counted for their owners (HANDOFF §5
metric 11).

## Context files

- `oracle/reference_metrics.py` — the raid-members helper from T03, boss GUID lookup, the
  advanced-block offsets (`SPELL_ADV = 12`, `SWING_ADV = 9`, `ADV_LEN = 19`).
- `docs/HANDOFF.md` §4 (advanced block, pets) and §5 metric 11.

## Changes

- Pet → owner map, built per pull: for `SWING_DAMAGE` and `SPELL_CAST_SUCCESS` whose source is
  not a `Player-` GUID, read `ownerGUID` (advanced block index 1). If it is a raid member, map
  the source GUID to it.
- Boss damage per member (plan D6): sum the amount for `SPELL_DAMAGE`, `SPELL_PERIODIC_DAMAGE`,
  `RANGE_DAMAGE` and `DAMAGE_SHIELD` (field 31), plus `SWING_DAMAGE` (field 28), where
  dstGUID = boss and the source is a member or a mapped pet. Never count `SWING_DAMAGE_LANDED`.
  Use the whole pull, not alive time.
- `raid_rank: {rank, of}`, where rank 1 is highest and `of` is the number of members. Ties share
  the better rank.
- HANDOFF.md §5 metric 11 describes the definition above.

## Verify (agent)

1. `npm run oracle` — exits 0.
2. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); r=[p['raid_rank'] for p in d['pulls']]; print(len(r), {x['of'] for x in r}, all(1 <= x['rank'] <= x['of'] for x in r))"`
   — prints `14 {10} True`.
3. `grep -n "SWING_DAMAGE_LANDED" oracle/reference_metrics.py` — any hit is inside a comment or an
   exclusion, never in a list of counted events.
4. `python -I oracle/diff_oracle.py fixtures/oracle.baseline.json fixtures/oracle.json` — 14
   `added … .raid_rank` lines; any other line belongs to a key named in a T02, T03 or T05 task
   that has landed.
5. `git diff --stat main -- src` — empty; `git ls-files fixtures` prints nothing.

## Verify (human)

none (rank per pull is checked against WCL in T06)

## As built

- The fold also catches player-owned `Creature-` guardians (ownerGUID set), not just `Pet-` GUIDs.
  On the fixture 9–21 sources fold per pull, worth 25k–68k boss damage each pull.

## Verification log

- 2026-12-15 task-verifier: PASS, criteria 1–5 (ranks 1,5,2,1,1,1,1,1,1,1,1,2,3,1 of 10).
