---
id: T05
title: Hunter metrics in TS
status: done
size: M
depends_on: [T03, T04]
verifier: default
---

# T05 — Hunter metrics in TS

## Outcome

The TS core reports every Beast Mastery metric, equal to the oracle's, and a pet death names the hit that killed it.

## Context files

- `oracle/specs/beast_mastery.py`: whole file, the definition to port; `oracle/specs/test_beast_mastery.py`: `pet_dies_*`
- `oracle/beast_mastery_table.py`: `last_hit`
- `docs/HANDOFF.md`: §5, "Beast Mastery metrics"
- `src/specs/enhancement/report.ts`, `mana.ts`, `auras.ts`, `rules.ts`: the pattern
- `src/core/build.ts`: `CLASSES`; `src/core/pull.ts`: `overlap`, `without`, `clip`; `src/core/num.ts`
- `src/specs/beast-mastery/rules.json`
- `scripts/oracle.ts`, `scripts/rules.ts`, `scripts/test-logs.test.ts`
- `scripts/make-test-logs.ts`: `enhancementScenarios` and the end of the file; `scripts/testlog.ts`

## Changes

- Oracle first (roadmap D3): each `pet.deaths` entry gains `killing_blow: {source, ability, amount}`, the last hit the pet took
  at or before its death, or null with none. `ability` is "Melee" for a swing. `source` is a creature's name, and null for a
  player or a pet, so no player name is ever stored (D13).
- `rules.json` `cooldowns_s`: add Blackhand's Breadth, 300.
- `CLASSES` gains `rules/classes/hunter.json`, first, in file name order.
- `manaSamples`, `pctAfter` and `auraSpans` move from `src/specs/enhancement/` to `src/core/`, unchanged, as the oracle did.
- New `src/specs/beast-mastery/report.ts` and `rules.ts` (types), plus metric modules, giving `auto_shot_gaps`, `sting`,
  `cooldown_holds`, `hawk_idle_s`, `aimed_idle_s`, `aimed`, `pet`, `support`, `mana` and `mana_items`. Another build gets
  the shared keys only. Not in `src/specs/index.ts` yet: T09 does that.
- New synthetic logs in `test-logs/beast-mastery/` for `Testhunter-Realm-EU` (`BEAST_MASTERY.player`):
  - `edges.txt`: a feign mid-pull and one until the end after a real death and res, a pet killed by a creature that comes
    back, a dismissed pet, an Auto Shot gap over 4 s, Bestial Wrath cast before the pull, a hold without the mana for it,
    both Aimed Shot ranks, an Arcane Shot in the hawk slot, Hunter's Mark from another member, Trueshot Aura up since the
    log began.
  - `other-build.txt`: one Beast Mastery and one Marksmanship pull on the same boss, with an avoidable hit.
- `npm run oracle` and `test-logs.test.ts` also compare `test-logs/beast-mastery/*.txt`, and `SPEC` takes `beast-mastery`. The
  timeline check is skipped for it until T08. Commit the three `.oracle.json`.
- `HANDOFF.md` §5: add `killing_blow` to the Pet line.

## Verify (agent)

1. The sim and synthetic logs match: `npm run oracle -- --strict` — exits 0 and lists the three Beast Mastery logs with 0
   mismatches and 0 not implemented.
2. The real logs match: the same command with `SPEC=beast-mastery`, `PLAYER` set to the player who casts "Bestial Wrath" and
   `FIXTURE` set to `fixtures/WoWCombatLog-121426_211114.txt`, then `fixtures/split-raid.txt` — exits 0 for both. Keep the
   name out of the report.
3. The three real pet deaths name their hit: in those outputs, `killing_blow` is Melee from Chillhowl (pull 12 of the first
   log), Melee from Raging Rumbler (pull 2 of the second) and Dreadful Pierce from Broodweaver Arrax (pull 4 of the second).
4. No player is named in a stored key: a Python test where another player's hit kills the pet — `source` is null.
   `python -I oracle/specs/test_beast_mastery.py` exits 0.
5. CI covers it without fixtures: `npx vitest run --root . --reporter=verbose scripts/test-logs.test.ts` — lists the three
   Beast Mastery logs, all passing.
6. Another build has no spec keys: `test-logs/beast-mastery/other-build.oracle.json` has `cooldown_holds` on the first pull only.
7. The other specs did not move: `git status --short test-logs` — nothing outside `test-logs/beast-mastery`.
8. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- None.

## As built

- `src/core/parse.ts` keeps `SPELL_AURA_REFRESH`: a first refresh is how the oracle sees an aura up since the log began.
- `src/core/auras.ts` also gains `bossAuraSpans`, taken out of `uptimeMetrics`: the sting's downtime needs the spans.

## Verification log

2026-12-24 PASS (default model), 0 gaps
