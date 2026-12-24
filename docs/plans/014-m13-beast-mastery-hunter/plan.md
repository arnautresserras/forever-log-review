# 014 Beast Mastery Hunter — a guildmate gets a scored review of their ranged pulls

Links: [ROADMAP](../ROADMAP.md) M13 · follows the pattern of [013](../implemented/013-m12-enhancement-shaman/)

## Goal and done means

- A guildmate drops a log on the live site, gets a scored review of their Beast Mastery pulls, and says the findings match
  how they played.
- A hunter pull in another build shows as "not reviewed" and never counts in scores or trends. A hunter with no Beast
  Mastery pull is not listed.
- Deep Sub's and Enhancement's numbers and pages do not change.

## Non-goals

- Claw and Bite numbers (Arnau).
- Judging mana: shown, never judged (Arnau).

## Current state

- At `d8190c5`: 409 tests, typecheck, lint and `npm run oracle -- --strict` pass.
- `npm run test-logs` fails until T01: `test-logs/sim/bm-baseline.csv` (untracked) has no profile.
- A `UNIT_DIED` line ending in `1` is a Feign Death. The oracle and the core count it as a death.
- The player's own damage leaves out `RANGE_DAMAGE`, which is what Auto Shot logs.
- Guides are thin: Method gives an opener and "press what is off cooldown, mind your mana". The sim and Arnau's rulings
  set the rules.

## Constraints

- `fixtures/` exists only on Arnau's PC: every task runs there. Never commit the hunter's name or a real log line.
- `src/icons.json` has an uncommitted change that is not this plan's: leave it out of every commit.
- Pushing `main` deploys. Nothing is pushed until the card's human check passes.

## Decisions

| # | Decision | Why, instead of | Reversible? |
|---|---|---|---|
| D1 | Spec ID `beast-mastery`, shown as "Beast Mastery Hunter"; known by talents, or by Bestial Wrath with none in the log | As plan 013 D11 | **No** once stored in History |
| D2 | A feign closes a life but is not a death; the next own cast opens a new one | Lying feigned at a wipe is not idle play; not counting it as alive | Yes |
| D3 | Waiting counts only while the last known mana covers the spell (Arnau) | Not all idle time: that judges mana indirectly | Yes |
| D4 | Summon Hawk and Arcane Shot are one 6 s slot | They share a cooldown; not judged on which one is used | Yes |
| D5 | FIX: Serpent Sting uptime, Bestial Wrath or Rapid Fire held, pet death. WATCH: Auto Shot gaps, hawk slot unused, Aimed Shot unused, pet idle. INFO: mana spent on top-rank Aimed Shot (Arnau) | FIX for what the hunter controls | Yes |
| D6 | Ranks the sim casts are never flagged: Aimed Shot 20904 and 19434, Serpent Sting 13555 and 13551 (Arnau) | Not "top rank only" | Yes |
| D7 | Score: four groups of 25, Auto Shot, Serpent Sting, Bestial Wrath with Rapid Fire, hawk slot (Arnau) | Aimed Shot is a finding only, not a fifth group | Yes |
| D8 | Baseline: the sim export saved 2026-12-24 00:34, with 2 runes and 2 mana potions | The first export had none | Yes |
| D9 | The hunter's data is the spec's own pull and timeline keys; no history schema change | Not new shared keys, which need a migration | Yes until stored |
| D10 | Pet deaths and idle time count only while the hunter is alive | The pet dies after a wipe or a feign too | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [Convert the hunter's sim log](tasks/T01-convert-sim.md) | M | done | — | no |
| T02 | [Feign Death and Auto Shot damage in the shared metrics](tasks/T02-feign-and-range.md) | S | done | — | no |
| T03 | [Hunter metrics in the oracle](tasks/T03-oracle-metrics.md) | M | done | T01, T02 | no |
| T04 | [Threshold table and gate](tasks/T04-threshold-gate.md) | S | agent-verified | T03 | human (gate): Arnau |

## After the gate

Written once Arnau has ruled on T04's table:

- Hunter metrics in TypeScript, matching the oracle.
- Findings and score.
- Timeline: shots with Auto Shot gaps, cooldowns and buffs, pet and hawks, mana. A new life after a feign must not read
  "Battle-rez".
- Pull card and registration. Shown only: pet damage share, Arcane Shot and hawk counts, Hunter's Mark, Trueshot Aura,
  aspects, mana, mana items. The findings every spec shares stay on. Human check by Arnau before any push.
- Night summary, start page, icons, docs and close-out. Live check by the hunter on the site.

## Risks to watch

- Another build's name looks wrong on a hunter: the edges of the talent ranges are inferred. Fix
  `rules/classes/hunter.json`.

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| Does the card's DPS include the pet? It is about half of the hunter's damage; proposed: yes | Arnau | T04 |
| Is a pet death always a FIX, whatever killed it? | Arnau | T04 |
| May Bestial Wrath be saved near the end of a fight? | Arnau | T04 |
| The sim casts top-rank Aimed Shot 8 times and rank 1 14 times. Does the INFO still suggest rank 1? | Arnau | T04 |
