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

- At `8c2b3fe`: 437 tests, typecheck, lint and `npm run oracle -- --strict` pass.
- The oracle reports every hunter metric. The TS core has none of them, and does not know the hunter's talents.
- The shared views read a feign as a death followed by a battle-rez.
- Guides are thin: Method gives an opener and "press what is off cooldown, mind your mana". The sim and Arnau's rulings
  set the rules.

## Constraints

- `fixtures/` exists only on Arnau's PC: every task runs there. Never commit the hunter's name or a real log line.
- `src/icons.json` shows as modified but equals the committed file. Only T09 commits it.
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
| D11 | Limits (Arnau, T04 gate). Auto Shot gaps: 15 s per minute or more, summing gaps of 4 s or more. Serpent Sting: under 80%, time down without the mana for it left out of the pull's time. Bestial Wrath or Rapid Fire: longest affordable hold 20 s or more. Hawk slot idle: 30 s per minute or more. Aimed Shot idle at 310 mana: 30 s per minute or more. Pet deaths: 1 or more. Longest pet gap: 10 s or more | None fires on the sim. Not the lower candidates: they flag brief waits and one-off moves | Yes |
| D12 | DPS on the card and in the night table, and the damage share bars, include the pet and the hawks (Arnau) | They are 39–53% of the hunter's boss damage, and raid rank counts them; not the hunter alone | Yes |
| D13 | A pet death is always a FIX, and it shows the killing hit (Arnau) | Not judging which hits were avoidable: the hunter can | Yes |
| D14 | Bestial Wrath held to the pull's end is flagged like any other hold (Arnau) | Not excusing a save for the end | Yes |
| D15 | The Aimed Shot INFO suggests rank 1 only when mana is short (Arnau) | Not as a replacement for the top rank, which the sim casts 8 times | Yes |
| D16 | No "Not judged" table; mana, mana items, Hunter's Mark, Trueshot Aura and aspects show on the timeline only (Arnau) | Too much on screen; not Enhancement's table | Yes |
| D17 | The views work out feigns from the stored deaths and alive segments | Not a new shared key, which needs a migration | Yes |
| D18 | Serpent Sting shows its real %, red only when its finding fires (Arnau) | The limit applies to the judged %, so no 80% line; not showing the judged % | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [Convert the hunter's sim log](tasks/T01-convert-sim.md) | M | done | — | no |
| T02 | [Feign Death and Auto Shot damage in the shared metrics](tasks/T02-feign-and-range.md) | S | done | — | no |
| T03 | [Hunter metrics in the oracle](tasks/T03-oracle-metrics.md) | M | done | T01, T02 | no |
| T04 | [Threshold table and gate](tasks/T04-threshold-gate.md) | S | done | T03 | human (gate): Arnau |
| T05 | [Hunter metrics in TS](tasks/T05-core-metrics.md) | M | done | T03, T04 | no |
| T06 | [Findings and score](tasks/T06-findings-score.md) | M | done | T05 | no |
| T07 | [Feigns in the shared views](tasks/T07-feign-views.md) | S | done | T02 | no |
| T08 | [Hunter timeline](tasks/T08-timeline.md) | M | done | T06, T07 | no |
| T09 | [Pull card and registration](tasks/T09-card.md) | M | agent-verified | T08 | human: Arnau, before any push |
| T10 | [Night summary and History](tasks/T10-night.md) | S | agent-verified | T09 | human: Arnau |
| T11 | [Start page, docs and close-out](tasks/T11-close-out.md) | S | agent-verified | T10 | live: the hunter, on the site |

## Risks to watch

- Another build's name looks wrong on a hunter: the edges of the talent ranges are inferred. Fix
  `rules/classes/hunter.json`.

## Open questions

None.
