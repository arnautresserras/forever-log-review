---
id: T04
title: Lives and casts
status: done
size: M
depends_on: [T03]
---

# T04 — Lives and casts

## Outcome

The report matches the oracle on `alive_s`, `died_at_s`, `deaths`, `casts`, `possible`,
`lateness_s`, `first_death_mark_s` and `finisher_cp`, on the fixture and on new synthetic logs
for a battle-rez, a clean pull and a death right after the pull.

## Context files

- `oracle/reference_metrics.py`: `alive_segments`, `overlap`, `taken` collection, the
  `casts` list and `spent`, `same_life`, `lateness`, `deaths`, and the `report.append` lines for
  the keys above.
- `src/core/parse.ts`, `src/specs/deep-sub/report.ts`, `src/specs/deep-sub/rules.json`.
- `scripts/testlog.ts`, `scripts/make-test-logs.ts`, `scripts/test-logs.test.ts`.
- `docs/HANDOFF.md` §5 metrics 1, 4, 6, 7.

## Changes

- New `src/core/pull.ts` (generic, used by later tasks too): `pullEvents(facts, enc)` (the
  inclusive slice), `aliveSegments(events, enc, guid)` exactly as the oracle: a death closes a
  segment; a res opens one at the player's first `SPELL_CAST_SUCCESS` at or after the res, or
  at pull end; `overlap(a, b, segs)`.
- `src/specs/deep-sub/` (one file per metric group is fine, e.g. `lives.ts`, `casts.ts`), wired
  into `buildReport`:
  - `alive_s`, `died_at_s` (first death, else `null`).
  - `deaths` (roadmap HANDOFF §5 metric 1): creature (`Creature` GUID prefix) `SPELL_DAMAGE`,
    `SPELL_PERIODIC_DAMAGE` and `SWING_DAMAGE` (ability `Melee`, `spell_id` null) on the player
    within `death_recap_s` up to each death, from the pull's events only (plan D9). `spell_id`
    is a number, `amount` an integer; `killing_blow` = last entry without `dt`, or null.
  - `casts`: counts by spell name of the player's `SPELL_CAST_SUCCESS` in the pull.
  - `possible`, `lateness_s` from `cooldowns_s` (key order as in rules.json): lateness rounded
    to 2 decimals, only between casts in the same life.
  - `first_death_mark_s`: first Death Mark, or pull end.
  - `finisher_cp`: for each of `tracked_finishers`, counts of CP spent (CP element of powerCost
    when power types are `3|4`, else 0), keyed by the number as a string, as Python's JSON does.
  - Every time in seconds relative to pull start, rounded to 1 decimal as the oracle does.
- `scripts/make-test-logs.ts`: add scenarios `battle-rez` (death, res, a cast later, a second
  death, creature melee and spell hits before each), `no-death`, and `early-death` (a creature
  hit 1 s before `ENCOUNTER_START`, death 3 s after it; the recap must not include the pre-pull
  hit). Regenerate and commit `test-logs/`.

## Verify (agent)

1. `npm run test-logs && npm run oracle`: exits 0; `git status --short test-logs` lists only
   files this task adds or changes, all committed.
2. `npm run oracle -- --strict 2>&1 | grep -E "not implemented .*\.(alive_s|died_at_s|deaths|casts|possible|lateness_s|first_death_mark_s|finisher_cp)\b"`
   prints no hits.
3. `ls test-logs/battle-rez.txt test-logs/no-death.txt test-logs/early-death.txt` lists all
   three.
4. `python -I -c "import json; p=json.load(open('test-logs/battle-rez.oracle.json'))['pulls'][0]; print(len(p['deaths']), p['deaths'][0]['killing_blow'] is not None)"`
   prints `2 True`.
5. `python -I -c "import json; d=json.load(open('test-logs/early-death.oracle.json'))['pulls'][0]['deaths']; print(len(d), min(e['dt'] for e in d[0]['recap']) >= -3.0)"`
   prints `1 True`.
6. `npm run typecheck && npm run lint && npm test` exits 0. `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

- `splitLine` now gives `t` in seconds as Python computes it (whole seconds + µs / 1e6), so time
  differences equal the oracle's floats bit for bit (plan Changes, 2026-12-15).
- `aliveTime` and `sameLife` joined `src/core/pull.ts`; Python number helpers are in
  `src/specs/deep-sub/num.ts`.

## Verification log

- 2026-12-15 task-verifier: PASS (6/6).
