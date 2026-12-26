---
id: T03
title: Beast Mastery events to Facts, checked against the log
status: todo
size: M
depends_on: [T02]
verifier: default
---

# T03 — Beast Mastery events to Facts, checked against the log

## Outcome

A Beast Mastery kill from Warcraft Logs, pet and hawks included, gives the same metrics as the combat log of the same pull, or a named cause for each
difference.

## Context files

- `src/wcl/facts.ts`
- `src/specs/beast-mastery/`: `report.ts`, `pet.ts`, `support.ts`, `cooldowns.ts`, `casts.ts`
- `src/core/pull.ts`: `petOwners`, `isCreature`
- `scripts/wcl-check.ts`, `scripts/wcl-facts.test.ts`
- `docs/plans/016-m14-comparison-other-specs/reference/wcl-shaman-hunter.md`

## Changes

- `toFacts`:
  - A real pet gets a `Pet-` GUID, and a totem or hawk a `Creature-` one. An owned actor is a real pet unless a spell other than `Call Pet` or
    `Revive Pet` summons it in the fight. One that acts before any summon is a real pet, unless a later such summon says otherwise.
  - A pet's swings and casts carry `owner`, the GUID of its `petOwner`: `units` and `petOwners` read it.
  - For the raid spells only: a debuff on an NPC whose first event is a removal, a refresh or a stack was up at the pull, so it gets a
    `SPELL_AURA_APPLIED` at the start. Not for the player's other debuffs: the log's boss auras do not count those from before the pull either.
- Beast Mastery's `rules.json` and `rules.ts` get `compare`: `wcl` is `Hunter`, `BeastMastery`, with every rank of Hunter's Mark as raid spells (1130, 14323,
  14324, 14325); the rest as T02 did for Enhancement.
- `wcl-check.ts` for Beast Mastery compares the score items, casts, the DPS and damage % shown (`damage`), `pet` (idle gaps, deaths, both damage %),
  `aimed_idle_s`, `hawk_idle_s`, `mana.end_pct` and `support.hunters_mark_pct`. A pull with no mark event in the report can't be told from one marked
  throughout: count it as explained only when the log says 0 or 100.

## Verify (agent)

1. Nothing else broke: `npm test`, `npm run typecheck`, `npm run lint` — all pass.
2. The conversion is tested: `scripts/wcl-facts.test.ts` has cases for a hawk that is not a pet, a pet out since before the pull, a pet that dies and is
   called back, a pet's swing with its owner, and a mark from before the pull that is only removed.
3. Beast Mastery matches the log on 14 December: `npm run wcl-check` with `SPEC=beast-mastery`, the hunter as `PLAYER`,
   `FIXTURE=fixtures/WoWCombatLog-121426_211114.txt` and `WCL_REPORT` that night's report — 14 pulls, `0 not explained`.
4. It also matches on other bosses: the same with `FIXTURE=fixtures/WoWCombatLog-122326_212958.txt` and the 23 December report — `0 not explained`, more than
   one boss.
5. The other two specs still match: T02's two `wcl-check` runs — `0 not explained` each.
6. No private data: `git ls-files fixtures` prints nothing, and the diff holds no real player name or report code.

## Verify (human)

- none

## As built

## Verification log
