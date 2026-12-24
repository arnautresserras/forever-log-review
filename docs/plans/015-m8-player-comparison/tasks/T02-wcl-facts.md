---
id: T02
title: WCL events to Facts, checked against the 14 December log
status: done
size: M
depends_on: [T01]
verifier: opus
---

# T02 — WCL events to Facts, checked against the 14 December log

## Outcome

One player's WCL kill becomes `Facts`, and the app's Deep Sub metrics on Arnau's 14 December pulls agree between WCL and the combat
log, or each difference has a named cause.

## Context files

- `docs/plans/015-m8-player-comparison/reference/wcl-api.md`: "One kill"
- `src/core/parse.ts`: `Ev`, `Encounter`, `Facts`, `toEvent`
- `src/core/pull.ts`: `selectPulls`, `hostile`, `bossGuids`
- `src/specs/deep-sub/report.ts`, `src/specs/deep-sub/cp.ts` (`cpWalk`), `src/specs/deep-sub/resources.ts`
- `scripts/bench.ts`: how a script builds a report from the fixture

## Changes

- New `src/wcl/facts.ts`: `toFacts(kill, until?)`, pure. It returns `Facts` with one encounter, plus the player's GUID (D2).
  - `Ev.t` in seconds. GUIDs are made up from actor IDs, keeping the prefixes the core reads: `Player-…`, and `Creature-…` with the
    target instance so two units of one name stay apart.
  - Spell names lose their ` (Rank N)` ending; `spellId` stays.
  - Melee (ability 1) becomes `SWING_DAMAGE` or `SWING_MISSED`; `tick` damage `SPELL_PERIODIC_DAMAGE`; `resourcechange`
    `SPELL_ENERGIZE`; debuff and buff events their `SPELL_AURA_*` kinds.
  - A cast's powers are listed energy first, then combo points, which is present only on a finisher, as in the log. A swing
    gets its time and energy from its melee `cast` event.
  - `combatantinfo` becomes `COMBATANT_INFO` with talents from `talentTree` (`nodeID`, `rank`).
  - With `until` (seconds), events after it are dropped and the encounter ends there, not as a kill (D4).
  - An event type or shape it does not know, when a metric needs it, throws. It never guesses.
- New `scripts/wcl-check.ts`, as `npm run wcl-check`: fetches Arnau's pulls of report `WCL_REPORT` (`.env.local`) through the T01
  cache, matches them to `fixtures/WoWCombatLog-121426_211114.txt` by encounter and order, and prints one row per pull and metric
  that differs. It also prints energy capped measured from casts only on both sides, beside the app's normal value.
  - Metrics: every key that `src/specs/deep-sub/score.ts` `scoreItems` reads, `casts`, `boss_dps_alive`, `cp_check` and
    `deadly`. Tolerance: 0.5 for percentages and seconds, 1% for DPS, exact for counts.
  - Exits 1 while a difference has no cause in the script's own list of explained ones. Each entry says why in one line.
- Don't change `src/core/` or `src/specs/`. If the conversion needs it, stop and write why in `log.md`.

## Verify (agent)

1. The conversion is right on invented events: `npx vitest run --root . scripts/wcl-facts.test.ts --reporter=verbose` — passes, with
   cases for: rank endings removed; a finisher's combo points read by `cpSpent`; two units of one name kept apart; a Deadly
   Poison stack; a missed swing; `until` cutting events and the end time; an unknown shape throwing.
2. Real pulls agree (needs `fixtures/` and `WCL_REPORT`): `npm run wcl-check` — exits 0, covers all 14 Chillhowl pulls, and every
   explained difference names a cause that the data supports.
3. The core is untouched: `git diff --stat <base> -- src/core src/specs oracle` — empty.
4. Nothing else broke: `npm run typecheck`, `npm run lint` and `npm test` — all pass.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing, and the diff holds no report code or real player
   name.

## Verify (human)

none

## As built

- The T01 cache moved to `scripts/wcl-cache.ts`, which both scripts use, and `src/wcl/api.ts` gained `fights(code)`.
- The player's name comes from `fixtures/oracle.json`, so no script holds it.
- `until` was also checked once on the real pulls, cut at 30, 60 and 90 s on both sides: 978 values, none differ.
- After the verdict, `wcl-check` learned to pair pulls by length and to take `FIXTURE`, and ran on the 23 December night too.

## Verification log

2026-12-24 PASS (opus), 1 gap checked (`until` on real pulls)
