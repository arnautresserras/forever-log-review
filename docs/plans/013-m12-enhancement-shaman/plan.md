# 013 Enhancement Shaman — Gebe gets a scored review of the pulls played as Enhancement

Links: [ROADMAP](../ROADMAP.md) M12 · built on [012](../implemented/012-m11-spec-split/)

## Goal and done means

- Gebe drops a log on the live site and gets a scored review of the Enhancement pulls.
- A pull in another build shows as a row such as "Restoration · not reviewed", with deaths and avoidable hits, and
  never counts in scores or trends.
- Deep Sub's oracle JSON and pull cards do not change.

## Non-goals

- Findings on the fire totem, mana, cooldown use or self buffs: shown, never judged (Arnau).
- Listing players without a Deep Sub or Enhancement raid pull (Arnau).

## Current state

- 332 tests, typecheck, lint and `npm run oracle -- --strict` pass at `ce64314`.
- The oracle reports Enhancement; the TS core reports only builds. Its parser drops `SPELL_SUMMON`, `SPELL_MISSED` and
  max mana.
- `src/rules.ts` exports one `spec`, Deep Sub, which the worker, `src/app.tsx` and `src/history-view.tsx` read.

## Constraints

- `fixtures/` exists only on Arnau's PC: every task runs there. Never commit Gebe's full name or a real log line.
- Sim facts the thresholds must allow (roadmap D14): Stormstrike gaps up to 12.7 s, Flame Shock up 81%, 43 s without a
  Windfury Totem proc, 0–7% mana from 60 s on.
- Nothing is pushed until T10's human check passes: pushing `main` deploys, and stored pulls then keep the format.
- `test-logs/golden/*.html` never changes. `*.records.json` changes only in T08.

## Decisions

| # | Decision | Why, instead of | Reversible? |
|---|---|---|---|
| D1 | A stored pull gains `spec` and `build`; history schema 6; old pulls become Deep Sub | Explicit; not guessed from the pull's fields | **No**: stored data, a migration |
| D2 | The build is the talent tree with the most points, per pull, from `COMBATANT_INFO` | Players switch build between pulls; not spells cast, which call any rogue with Garrote Deep Sub | Yes |
| D3 | A pull in another build holds the shared keys only | Nothing to judge it by; not the spec's keys with zeros | Yes until stored |
| D4 | Enhancement's logs live in `test-logs/enhancement/` | The Deep Sub checks skip subfolders; not a name-to-spec table | Yes |
| D5 | Windfury Totem is judged by procs (spell 10610) on any raid member | Totems are dropped before the pull and moved with Totemic Call; not by drops | Yes |
| D6 | Shock time counts only with enough mana, and a Fire Nova uses the slot | The sim skips shocks for Fire Nova at 70–79% mana; not all idle time | Yes |
| D7 | Holds and idle time count boss time only | As Deep Sub (plan 011 D3) | Yes |
| D8 | Limits (Arnau, T04's gate): Stormstrike held ≥ 5 s; Maelstrom held ≥ 5 s; Flame Shock < 70%; shock idle ≥ 15 s per boss minute at ≥ 30% mana; Windfury gap ≥ 60 s. Holds and the gap are judged on the pull's longest | None fires on the sim; Stormstrike at 3 s would, and shock idle at 10 s/min fires on all 20 raid pulls | Yes |
| D9 | A death followed by the player's own `SPELL_CAST_SUCCESS`, with no `SPELL_RESURRECT` between, starts a life at that cast | Reincarnation has no event; on every log we have it changes only Amethrax pull 9 | Yes |
| D10 | `Report.builds` is one build or null per pull, as the oracle's; one helper gives the pulls in the spec's own build, and null counts as own | Findings, scores and trends read only those; not a check in each metric | Yes |
| D11 | A player's spec: the one whose build a raid pull has; with no talents in the log, the one whose `detect_spells` they cast | A character has one class, so one reviewed spec; not a spec picker | Yes |
| D12 | An other-build pull counts only in the pull, kill and wipe counts, and has no card (Arnau) | Not in Alive or Died | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [Convert the Enhancement sim log](tasks/T01-convert-sim.md) | M | done | — | no |
| T02 | [Build from talents, per pull](tasks/T02-build.md) | M | done | T01 | no |
| T03 | [Enhancement metrics in the oracle](tasks/T03-oracle-metrics.md) | M | done | T02 | no |
| T04 | [Threshold table and gate](tasks/T04-threshold-gate.md) | S | done | T03 | human (gate) |
| T05 | [Reincarnation in alive time](tasks/T05-self-res.md) | S | done | T04 | no |
| T06 | [Enhancement metrics in TS](tasks/T06-core-metrics.md) | M | done | T05 | no |
| T07 | [Findings and score](tasks/T07-findings-score.md) | M | done | T06 | no |
| T08 | [Build per pull, history schema 6](tasks/T08-schema-6.md) | M | done | T05 | no |
| T09 | [Timeline](tasks/T09-timeline.md) | M | done | T07 | no |
| T10 | [Pull card and spec per player](tasks/T10-card.md) | M | agent-verified | T08, T09 | human: Arnau, before any push |
| T11 | [Night summary and History](tasks/T11-night.md) | S | agent-verified | T10 | human |
| T12 | [Start page, wording and close-out](tasks/T12-close-out.md) | S | todo | T11 | live: Gebe, on the site |

## Risks to watch

- Another build's name looks wrong on a rogue: the Combat and Assassination ranges are inferred, not confirmed by a log.
  Fix the range in `rules/classes/rogue.json`.

## Open questions

None.
