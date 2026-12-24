---
id: T08
title: Hunter timeline
status: done
size: M
depends_on: [T06, T07]
verifier: opus
---

# T08 — Hunter timeline

## Outcome

A Beast Mastery pull has a stored timeline and the view the pull card draws from it.

## Context files

- `src/specs/enhancement/timeline.ts` and `timeline-view.ts`: whole files, the pattern
- `src/timeline.ts`: the view types
- `src/pull.tsx`: `TimelineChart`, how the tall lane, windows, event lane and charts are drawn
- `src/specs/beast-mastery/`: the metric modules
- `scripts/timeline-check.ts`: `checkAll`, `checkEnhancementTimelines`; `scripts/oracle.ts`: `timelinesOk`

## Changes

- `beast-mastery/timeline.ts` stores rule-free primitives, seconds from pull start to 0.0001. The shape is **not reversible** once
  pushed: hunters' stored pulls keep it. It is the spec's own, so `HISTORY_SCHEMA` stays 6 (D9).
  - `alive`, `adds`, `casts` {t, spell}
  - `auras` {aura, from, to}: Serpent Sting, and Hunter's Mark from any raid member, on a boss unit
  - `buffs` {aura, from, to}: Rapid Fire, Blood Fury, Trueshot Aura and each Aspect on the hunter; Bestial Wrath, **which the log
    puts on the pet**, never on the hunter
  - `mana` {t, mana, max, cost}: also the last sample before the pull, at a negative `t`, since it decides what was affordable
    at the start
  - `pet_lives` {from, to, died}, `pet_acts` (times of the pet's swings and casts), `hawks` (times the hawks arrive)
- Holds, gaps and affordable time are recomputed from these with the current rules, as Enhancement's `Hold`s are. When a cooldown
  cast before the pull was ready comes from the report's `ready_s`.
- `beast-mastery/timeline-view.ts` (layout by Arnau):
  - Lanes: Auto Shot (tall), Aimed Shot, Serpent Sting, Hawk / Arcane (marks of both spells as icons), Bestial Wrath, Rapid Fire,
    Other. Mana items are on the mana chart, not in Other.
  - Auto Shot gaps of 4 s or more shaded in the tall lane, tier WATCH when the pull has the `auto-shot-gaps` finding.
  - Bestial Wrath and Rapid Fire holds shaded in their own lanes, tier FIX at the `cooldown-held` limit; the tooltip gives held
    and affordable seconds.
  - Pet lane: a hawk icon per arrival, a mark per pet death with its killing hit in the tooltip, and each pet gap at or over
    the `pet-idle` limit shaded.
  - Mana %: never below 0, with a titled point per potion and rune.
  - Rows: Serpent Sting and Hunter's Mark under "On boss"; Bestial Wrath (its tooltip says it is on the pet), Rapid Fire, Blood
    Fury, Trueshot Aura and each Aspect that was up under "On you".
- Extend the shared view types only with optional fields, so the other specs' SVG stays byte-identical.
- `timeline-check.ts`: a Beast Mastery check, run by `npm run oracle` — cast counts, alive and add segments, Auto Shot gaps, holds
  with their affordable time, Serpent Sting time down, Hunter's Mark, Trueshot and Aspect %, pet deaths and gaps, lowest and
  final mana agree with the report.

## Verify (agent)

1. The primitives agree with the checked report: `npm run oracle -- --strict`, then with `SPEC=beast-mastery`, `PLAYER` set to the
   player who casts "Bestial Wrath" and `FIXTURE` set to each of `fixtures/WoWCombatLog-121426_211114.txt` and
   `fixtures/split-raid.txt` — each exits 0 with 0 timeline failures. Keep the name out of the report.
2. Bestial Wrath is found: on `sim-beast-mastery.txt`, `buffs` holds 2 Bestial Wrath spans.
3. The view is right on `sim-beast-mastery.txt` and `edges.txt`: tests for the lane names, an Arcane Shot in the Hawk / Arcane
   lane, a hold's tier at and under the limit, a pet death's killing hit, a gap shaded only at or over its limit, one mana point
   per item, and mana never below 0.
4. Sparse pulls draw: a test that a pull with no mana sample, no pet, no hawk and no Auto Shot renders with no `NaN` or `undefined`.
5. No player name is stored: the timeline type has no name or GUID field.
6. The other specs did not move: `git status --short test-logs/golden` — nothing; `HISTORY_SCHEMA` is still 6.
7. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- None. Arnau sees it in T09.

## As built

- Gaps and holds use a new optional `Lane.shaded`, drawn in their own lane; `windows` is empty, as it bands every lane.
- A FIX hold is filled only where the mana covered the spell.
- A pet death is a "Death" icon among the Pet lane's marks, not a tick.
- `rules.json` has a new `timeline` key with the buff rows' names.

## Verification log

- 2026-12-24 PASS (opus), 0 gaps fixed
