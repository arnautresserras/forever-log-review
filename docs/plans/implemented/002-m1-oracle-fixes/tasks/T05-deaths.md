---
id: T05
title: Deaths with creature melee and killing blow
status: done
size: S
depends_on: [T01]
---

# T05 — Deaths with creature melee and killing blow

## Outcome

Every player death in a pull has a recap of the creature damage taken in the 6 s before it,
melee included, plus a killing blow. This replaces the first-death-only `death_recap`, which
skipped melee.

## Context files

- `oracle/reference_metrics.py` — the `taken` list, `first_death`, `killer`, `died_at_s`.
- `docs/HANDOFF.md` §4 (SWING_DAMAGE amount at index 28) and §5 metric 1.

## Changes

- `taken` also collects creature `SWING_DAMAGE` on the player, with ability `Melee`, `spell_id`
  None and the amount at field 28. Spell entries carry `spell_id = int(field 9)`.
- Output (plan D7):
  `deaths: [{at_s, killing_blow, recap: [{dt, ability, spell_id, amount}]}]`, with one entry per
  `UNIT_DIED` whose dstGUID is the player inside the pull. `at_s` is relative to pull start.
  `recap` holds the entries with death − 6 ≤ t ≤ death, in time order; `dt` = t − death, rounded
  to 1 decimal. `killing_blow` = the last recap entry without `dt`, or null if the recap is
  empty.
- Remove `death_recap`. Keep `died_at_s` as the first death.
- HANDOFF.md §5 metric 1 describes the new shape and that melee counts.

## Verify (agent)

1. `npm run oracle` — exits 0.
2. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); print([len(p['deaths']) for p in d['pulls']], any('death_recap' in p for p in d['pulls']))"`
   — prints `[1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1] False`.
3. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); ok=all(p['deaths'][0]['at_s']==p['died_at_s'] for p in d['pulls'] if p['deaths']); m=sum(e['ability']=='Melee' and e['spell_id'] is None for p in d['pulls'] for x in p['deaths'] for e in x['recap']); print(ok, m)"`
   — prints `True 0`. Zero is right for this fixture: the next command counts creature
   `SWING_DAMAGE` on the player in the whole log, then those within 6 s before one of the player's
   deaths, and prints `3 0`:
   `python -I -c "import csv,glob,json; from datetime import datetime as D; me=json.load(open('fixtures/oracle.json'))['guid']; L=[l.rstrip('\n').split('  ',1) for l in open(glob.glob('fixtures/WoWCombatLog-*.txt')[0],encoding='utf-8')]; ev=[(D.strptime(a,'%m/%d/%Y %H:%M:%S.%f').timestamp(),next(csv.reader([b]))) for a,b in L]; dd=[t for t,r in ev if r[0]=='UNIT_DIED' and r[5]==me]; sw=[t for t,r in ev if r[0]=='SWING_DAMAGE' and r[1].startswith('Creature') and r[5]==me]; print(len(sw), sum(any(d-6<=t<=d for d in dd) for t in sw))"`
   The melee branch is not exercised by this fixture; `grep -n "'Melee', None" oracle/reference_metrics.py`
   shows it appends creature `SWING_DAMAGE` on the player with the amount at `SWING_ADV + ADV_LEN` (28).
4. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); print(all(-6 <= e['dt'] <= 0 for p in d['pulls'] for x in p['deaths'] for e in x['recap']))"`
   — prints `True`.
5. `python -I oracle/diff_oracle.py fixtures/oracle.baseline.json fixtures/oracle.json` — 14
   `removed … .death_recap` and 14 `added … .deaths` lines; any other line belongs to a key named
   in a T02, T03 or T04 task that has landed.
6. `git diff --stat main -- src` — empty; `git ls-files fixtures` prints nothing.

## Verify (human)

none (killing blows are checked against WCL in T06)

## As built

- The fixture never exercises the melee branch (see plan.md Changes, 2026-12-15 T05).

## Verification log

- 2026-12-15 task-verifier: PASS. Criteria 1–6 pass against the working tree on `main`.
  Criterion 3 was run as rewritten.
