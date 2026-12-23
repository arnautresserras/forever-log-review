# 011 Encounter coverage — every boss of the current tier is measured and tagged

Links: [CLAUDE.md](../../../../CLAUDE.md) · [ROADMAP.md](../../ROADMAP.md) (M9) · [guide tags](reference/guide-tags.md) · [oracle spike](reference/oracle-spike.diff) · [encounter survey](../../../research/encounter-survey.md)

## Goal and done means

Every Barrow Deeps, Hyjal Summit and Onyxia's Lair pull is measured against its real boss units, and
abilities are tagged from logs or, until a log confirms them, from guides. On the 17 December log:

- the Amethrax kill shows a WATCH for 13 Unstable Amethyst hits against a raid median of 1;
- the Elder Tangleclaw kill reads Rupture 58.2% instead of 50.6%, scores 71 instead of 60, and has an
  INFO finding "90.0 s on adds";
- the Khalith kill scores 87 instead of 83, and its card says Deadly Poison was not scored.

A pull where no unit is named like the encounter shows real uptimes, not 0%.

## Non-goals

- Interrupts, avoidable debuffs and damage into immunity: plan 012. (Arnau)
- Hitting an add that the encounter's rules do not list still counts as boss time. (proposed, confirmed by Arnau)
- Nights already in History keep their stored numbers until their log is dropped again. (proposed, confirmed by Arnau)

## Current state

- `bossGuid` ([src/core/pull.ts](../../../../src/core/pull.ts)) and the oracle track one unit: the first one
  named exactly like the encounter. With none, the oracle crashes (`StopIteration`), and the TS core
  reports 0% uptimes, 0 DPS and a false `bleed-uptime` FIX. Checked with a renamed synthetic log.
- `rules/encounters/barrow-deeps.json` lists only Chillhowl (3491). The loaders in
  [src/rules.ts](../../../../src/rules.ts), [scripts/rules.ts](../../../../scripts/rules.ts) and the oracle key
  encounters by ID and abilities by spell ID.
- `damage.ts`, `lives.ts` and the oracle count spell hits from `Creature-` sources only. Unstable
  Amethyst (1306262) has the nil source `0000000000000000`, so tagging it changes nothing.
- `avoidable_hits` is shown only inside the `avoidable-death` article. A pull Arnau survives shows none.
- Tangleclaw's totems are immune to bleeds. Time on them counts against uptimes, Death Mark waits and
  possible casts. On Khalith the raid had Arnau run Crippling Poison, which scores Deadly as 0.
- `HISTORY_SCHEMA` is 4. The logs in hand cover encounters 3491, 3486, 3489 and 3484.

## Constraints

| Constraint | Consequence |
|---|---|
| The oracle is the source of truth (roadmap D3) | Each metric change goes into `reference_metrics.py` first; T01–T03 and T07 change both sides |
| Logs are private and gitignored | Checks on real numbers are local. They need `fixtures/WoWCombatLog-121426_211114.txt` and `fixtures/WoWCombatLog-121726_185209.txt`, called `$F14` and `$F17` in the tasks |
| No log exists for Hyjal, Onyxia or four or five Barrow Deeps bosses | Their encounter IDs and damage spell IDs are unknown, so they match by name (D7) |
| Guide spell IDs can be cast IDs, not damage IDs (Chillhowl: 1302987 cast, 1302989 damage) | A guide ID never goes into `abilities` before a log shows it |
| Stored nights are re-read under current code (roadmap D8) | One schema bump, in T03 only |

## Decisions

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | An encounter's rules may list `bosses` (unit names); the default is the encounter's name. Each name's first GUID is a boss unit. If none is found, the boss is the creature that took the most raid damage | One unit; leaving the pull out | No more false zeros on councils or unknown encounters | Yes |
| D2 | A bleed is up while it is on at least one boss unit. Deadly stacks are the highest on any boss unit. Boss damage and raid rank sum all boss units | Current target only; one main boss; hiding uptimes | Arnau's choice: target swaps between bosses are not punished | Yes |
| D3 | An encounter's rules may list `adds` (unit names). Add time runs from the player's first swing or cast on a listed add to the next one on a boss unit, or to the pull's end. **Boss time** = alive time minus add time. A moment is add time if `start ≤ t < end` | Punishing the swap; hiding the findings | Arnau's choice: a team call is never a mistake | Yes |
| D4 | Boss time replaces alive time in uptimes, Deadly stacks, Death Mark waits, possible casts, energy capping and the score. Boss DPS, Shank lateness, wasted CP, the opener and raid rank keep the whole pull | Boss time everywhere | The first list is what Arnau confirmed; the rest are also earned on adds, or show the cost | Yes |
| D5 | The cost stays visible: a new INFO finding `add-time` names the adds and the seconds, and the timeline shades add time | Dropping the time silently; leaving the timeline as is | Arnau's choice | Yes |
| D6 | A pull where the player's Crippling Poison was on a boss unit and Deadly Poison never was is `crippling_only`. The score then drops the Deadly item, and the other four uptime items share its points | Scoring 0; a manual switch | Arnau's choice; the log shows it | Yes |
| D7 | Rules look an encounter up by ID, then by name. A new `guide` block maps spell **name** → tag and source URL. It applies only when the spell's ID is not in `abilities` | Guide IDs as facts; waiting for logs | Arnau's choice: unconfirmed until a log shows the ID | Yes |
| D8 | An ability matched through `guide` stays in the "Unclassified abilities" panel, and its snippet carries the guide's tag instead of `unavoidable` | A new "unconfirmed" badge | The panel is already how IDs get confirmed (roadmap D9) | Yes |
| D9 | A hostile spell hit comes from a `Creature-` or `Vehicle-` unit, or from the nil GUID | `Creature-` only | Ground effects such as Unstable Amethyst have no source | Yes |
| D10 | New WATCH finding `avoidable-hits`: an avoidable ability that hit the player at least 2 times more than the raid median in that pull. The margin is `over_median` in the rules config | Any hit; any hit above the median, which would have fired on 16 of 18 pulls; a table without a finding | Arnau's choice; a margin of 2 fires on 8 of those 18 | Yes |
| D11 | A frontal the tank should face away is tagged `tank` (Crystal Breaker, Flame Breath). Being hit is a FIX while a tank is alive | `avoidable`, as HANDOFF §5 reads today | Confirmed by Arnau; the tank is hit by design, so a raid median says nothing | Yes |
| D12 | New `Pull` keys: `boss_s`, `add_segments`, `add_units`, `casts_on_boss`, `crippling_only`. `Timeline` gains `adds`. `HISTORY_SCHEMA` 4 → 5; old records migrate to "no adds, not Crippling", so their numbers do not change | Several bumps | One migration for the plan | **No** — stored records need another migration |

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Boss units: several, or none named like the encounter](tasks/T01-boss-units.md) | M | done | — | no |
| T02 | [Hits without a source, and tags for three bosses](tasks/T02-sources-tags.md) | S | done | T01 | no |
| T03 | [Boss time in the metrics, history schema 5](tasks/T03-boss-time.md) | M | done | T02 | no |
| T04 | [Boss time in the score, findings and card](tasks/T04-boss-time-ui.md) | M | done | T03 | yes |
| T05 | [Leave Deadly Poison out of the score on Crippling pulls](tasks/T05-crippling.md) | S | done | T04 | yes |
| T06 | [WATCH for avoidable hits above the raid median](tasks/T06-avoidable-hits.md) | S | done | T02 | yes |
| T07 | [Match guide abilities by name](tasks/T07-guide-matching.md) | M | done | T03, T06 | no |
| T08 | [Guide tags for the rest of the tier](tasks/T08-guide-tags.md) | S | done | T07 | yes |
| T09 | [Confirm the two bosses in Gebe's log](tasks/T09-gebe-log.md) | S | dropped | T08 | yes |
| T10 | [Close-out: HANDOFF, roadmap](tasks/T10-close-out.md) | S | done | T04, T05, T06, T08 | no |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

T09 was dropped: its log has not arrived, so it is a ROADMAP Open question.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing, and no real player name is in the diff.
- `npm run typecheck`, `npm run lint` and `npm test` exit 0 after every task.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).
- `src/core/` imports nothing outside `src/core/` (roadmap D4). Thresholds live only in `rules.json`.
- Only T03 changes `HISTORY_SCHEMA`, the `Pull` keys or the `Timeline` shape.
- On `$F14` (14 Chillhowl wipes, one boss unit, no adds), existing keys never change.
- `reference/oracle-spike.diff` produced this plan's expected numbers. It is a spike: use it to check
  the definitions, not as code to paste.

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| `avoidable-hits` is still too noisy with a margin of 2 (8 of the 18 pulls with tagged abilities) | It fires on most pulls of a real night after T06 | Raise `over_median` with Arnau |
| The unit names of a council differ from the guide's | `add_segments` is empty, or uptimes are far below the bleeds cast | D1's fallback still measures one boss; fix the names from the survey |
| A guide tag is wrong, so a good pull gets a FIX | A finding on a Hyjal or Onyxia night that Arnau disputes | Correct the `guide` entry; tags are recomputed except `avoidable_hits` and `tank_hits`, which need the log again |

## Open questions

None.

## Found while working

- The first survey script wrote three player names: a melee hit's `SPELL_ABSORBED` line has a player
  GUID where the spell ID goes. Any code reading raw lines must check that field. (planning, fixed)
- On one Amethrax pull a trash mob, the Frost Giant, hit the raid with Frost Aura (1300230) and Frost
  Nova (1300193). They stay untagged, so that night's Unclassified panel lists them. (T02)

## Changes

- 2026-12-22: Plan created from the grill-me interview and two of Arnau's logs.
- 2026-12-22: Arnau answered three open questions. D10 needs 2 hits above the raid median; it read "more
  than the raid median", with any hit above it counting. The timeline shades add time (D5, T04). Arrax
  stays a boss unit of Khalith, although Arnau's raid rank drops there on pulls 4 and 6, so that risk is
  gone.
- 2026-12-23: T09 dropped, because Gebe's log has not arrived. The open question "Which two other Barrow
  Deeps bosses has Arnau killed?" moves to the roadmap with it. The other one, on the nine tags marked
  "ask", was settled in T08.
- 2026-12-23: Merged `main` into the branch, with its class and spell icons. The two new findings have an
  `icon`, and `npm run icons` skips encounters keyed by name.
