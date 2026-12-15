---
id: T07
title: Boss damage, raid rank and avoidable hits
status: done
size: M
depends_on: [T04]
---

# T07 — Boss damage, raid rank and avoidable hits

## Outcome

The report matches the oracle on `boss_dps_alive`, `damage_share`, `raid_rank` and
`avoidable_hits`, on the fixture and on a synthetic log where a pet changes the rank and
avoidable hits differ across the raid.

## Context files

- `oracle/reference_metrics.py`: `BOSS_DAMAGE_AT`, `raid_members`, `avoidable`, the
  `dmg_boss` / `by_ability` / `avoid` lines in the main loop, the `pet_owner` / `boss_by_src`
  loop, `raid_dmg`, and the report lines for these keys.
- `src/core/pull.ts`, `src/core/parse.ts`, `src/specs/deep-sub/report.ts`, `scripts/rules.ts`.
- `rules/encounters/barrow-deeps.json`.
- `scripts/make-test-logs.ts`.
- `docs/HANDOFF.md` §5 metrics 2, 10, 11.

## Changes

- `src/core/pull.ts`: `raidMembers(events)` = source GUIDs of the pull's `COMBATANT_INFO`
  lines, first-seen order; `petOwners(events, raid)` = for non-`Player-` sources of
  `SWING_DAMAGE` or `SPELL_CAST_SUCCESS` whose advanced `ownerGUID` is a raid member.
- New `src/specs/deep-sub/damage.ts`:
  - `boss_dps_alive`: the player's `SPELL_DAMAGE`, `SPELL_PERIODIC_DAMAGE` and `SWING_DAMAGE`
    on the boss, divided by alive seconds, 1 decimal. `damage_share`: the same damage by ability
    name (`Melee` for swings), % of total, 1 decimal.
  - `raid_rank: {rank, of}` (roadmap HANDOFF §5 metric 11): boss damage from `SPELL_DAMAGE`,
    `SPELL_PERIODIC_DAMAGE`, `RANGE_DAMAGE`, `DAMAGE_SHIELD` and `SWING_DAMAGE` by source, pets
    folded into owners, summed per raid member (zero for members who did none);
    `rank = 1 + count of members with strictly more`, `of` = member count.
  - `avoidable_hits` (metric 10): spells tagged `avoidable` for this encounter ID in the
    encounter rules passed in (plan D7), matched by spell ID; count creature `SPELL_DAMAGE` and
    `SPELL_PERIODIC_DAMAGE` events on raid members, merged by ability name; per name
    `{me, raid_median (float), raid_max}` over all members including zeros; a name appears only
    if someone was hit.
- `scripts/make-test-logs.ts`: add `pet-and-avoidable`: three members (rogue, a hunter with a
  pet, a mage). The hunter outranks the rogue only once the pet's damage is folded in. The rogue
  takes 2 Snowdrift hits, the hunter 1 and the mage 0, plus Rime Slam (`tank`) hits that must not
  count. Regenerate and commit `test-logs/`.

## Verify (agent)

1. `npm run test-logs && npm run oracle`: exits 0; afterwards `git status --short test-logs`
   prints nothing.
2. `npm run oracle -- --strict 2>&1 | grep -E "not implemented .*\.(boss_dps_alive|damage_share|raid_rank|avoidable_hits)\b"`
   prints no hits.
3. `python -I -c "import json; p=json.load(open('test-logs/pet-and-avoidable.oracle.json'))['pulls'][0]; print(p['raid_rank'], sorted(p['avoidable_hits']), p['avoidable_hits']['Snowdrift'])"`
   prints `{'rank': 2, 'of': 3} ['Snowdrift'] {'me': 2, 'raid_median': 1.0, 'raid_max': 2}`.
4. `grep -rn "Snowdrift\|1305338" src` prints no hits (abilities come from the rules file).
5. `npm run typecheck && npm run lint && npm test` exits 0. `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

## Verification log

- 2026-12-15 task-verifier: PASS (5/5).
