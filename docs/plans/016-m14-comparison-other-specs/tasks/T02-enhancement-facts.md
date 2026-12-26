---
id: T02
title: Enhancement events to Facts, checked against the log
status: done
size: M
depends_on: [T01]
verifier: default
---

# T02 — Enhancement events to Facts, checked against the log

## Outcome

An Enhancement kill from Warcraft Logs gives the same metrics as the combat log of the same pull, or a named cause for each difference.

## Context files

- `src/wcl/facts.ts`
- `src/specs/enhancement/`: `report.ts`, `mana.ts`, `totems.ts`, `auras.ts`, `casts.ts`
- `src/core/mana.ts`, `src/core/auras.ts` (`auraSpans`), `src/core/pull.ts` (`raidMembers`)
- `scripts/wcl-check.ts`, `scripts/wcl-facts.test.ts`, `scripts/rules.ts`
- `docs/plans/016-m14-comparison-other-specs/reference/wcl-shaman-hunter.md`

## Changes

- `toFacts`:
  - `summon` becomes `SPELL_SUMMON`. It is in `IGNORED` today, and totems are read from it.
  - An actor of type `Pet` gets a `Creature-` GUID, unless it is a real pet: T03 settles those. A totem must not count as a pet.
  - `raidEvents` are merged with `events` in time order. Check that no raid spell comes from or lands on the player's own pets or totems: such an event
    would be in both, as `kill` leaves out only those by and on the player.
  - The fight's other `friendlyPlayers` get a `COMBATANT_INFO` with no talents or gear. `windfuryProcs` counts only procs of roster members, and today the
    roster is the player alone.
  - The player's own auras in `combatantinfo.auras` become `SPELL_AURA_APPLIED` at the pull's start, with their stacks. Check on a cached kill which field
    tells who cast it.
- Enhancement's `rules.json` and `rules.ts` get `compare`: `wcl` is `Shaman`, `Enhancement`, `[10610]`; `consumables`, `items`, `slots`, `steps`,
  `cast_at_all` and `used_at_all` start empty, but `items` has the two trinkets and `Racial`, a slot as Deep Sub's (015 D10). T05 fills the rest. `scripts/wcl.ts`
  takes Enhancement's `wcl` from these rules instead of its own table.
- `wcl-check.ts` takes `SPEC` and `PLAYER` as `npm run oracle` does, and leaves out pulls in another build. For Enhancement it compares the score items, casts,
  boss DPS, `stormstrike_holds`, `maelstrom_holds`, `self_uptime_pct`, `mana.end_pct`, `windfury` and the number of `totems`. Tolerances as today: counts exact,
  DPS 1%, else 0.5. Deep Sub's checks stay as they are.
- A difference is fixed, or gets an `EXPLAINED` entry whose `holds` tests the cause on the pull's own data. Expected cause: casts and mana from before the
  pull are not in the fight's events.

## Verify (agent)

1. Nothing else broke: `npm test`, `npm run typecheck`, `npm run lint` — all pass.
2. The conversion is tested: `scripts/wcl-facts.test.ts` has cases for a totem's summon, mana on a cast and on a swing, a proc by another raid member
   counting in `windfury.procs`, and a buff up at the pull that is never removed.
3. Enhancement matches the log: `npm run wcl-check` with `SPEC=enhancement`, the shaman as `PLAYER`, `FIXTURE=fixtures/WoWCombatLog-121426_211114.txt` and
   `WCL_REPORT` that night's report — 10 pulls, `0 not explained`. Player and code come from the environment; ask Arnau if they are not in `.env.local`.
4. Every `EXPLAINED` entry added tests its cause, and none would accept any difference: read them in the diff.
5. Deep Sub still matches: the same command with its own player and no `SPEC` — 14 pulls, `0 not explained`.
6. No private data: `git ls-files fixtures` prints nothing, and the diff holds no real player name or report code.

## Verify (human)

- none

## As built

- `combatantinfo.auras` also lists passive talents, two with the name of the buff they give: those are left out. It misses Lightning Shield: a buff whose
  first event needs it up (a refresh or a stack change) counts as up from the pull.
- The three Enhancement golden pages gained the comparison card, now that the rules have `compare`.

## Verification log

- 2026-12-26 PASS (default), 0 gaps fixed, 1 logged as won't fix
