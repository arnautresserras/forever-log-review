# 008 M6 Sim-backed spec calibration — score each pull against ideal play

Links: [ROADMAP.md](../ROADMAP.md) (M6, D13, D14) · [BRIEF.md](../../BRIEF.md) · [HANDOFF.md](../../HANDOFF.md) ·
M3: [004](../implemented/004-m3-review-ui/plan.md) · M4: [006](../implemented/006-m4-history/plan.md) ·
M5: [007](../implemented/007-m5-cast-timeline/plan.md)

Design reference: `reference/design-score.html`, the mock Arnau approved in T06.

## Goal and done means

A WoWSims log of Arnau's Deep Sub, converted into combat-log lines, becomes the baseline that each
real pull is scored against. Arnau drops the fixture, picks Karg and sees:

- on each pull card, a 0–100 score with four group bars (Uptimes, Cooldowns, DM timing, Waste).
  Hovering a bar lists its items, each with his value, the sim's value and the points earned;
- in the night summary, a per-pull score sparkline and a night score with a delta against last night;
- on the History page, a score row per night;
- a FIX finding on every pull where he cast a spell below the sim's rank. On the fixture that is
  Death Mark rank 1, ID 1316709.

Done means:

1. A committed sim log, converted by `scripts/convert-sim.ts`, runs through the oracle and the TS
   core in CI, like the other `test-logs/`.
2. The rebuilt CP and the energy samples equal the sim's logged `a --> b` values at every step, as
   a CI test (D5).
3. `reference/calibration.md` puts each D7 threshold and each score item next to the baseline's
   value. Arnau has ruled on every disagreement (roadmap D14), and the rulings are in `rules.json`.
4. The score and the rank finding show as listed above, matching the approved mock.

## Non-goals

- A low score raising a finding. The score and findings stay separate. (proposed, confirmed by Arnau)
- An in-app view of the calibration table or baseline values, beyond the bar hover. (proposed,
  confirmed by Arnau)
- Comparing each real fight with its own sim: real pulls have movement and mechanics the sim
  lacks. (Arnau, roadmap M6 outline)
- Storing the score. It is recomputed from stored metrics, as findings are (BRIEF P4). (Arnau,
  roadmap M6 outline)
- Scoring damage or DPS. The score measures play, not gear. (Arnau, roadmap M6 outline)
- Baselines per encounter or per fight length. This is a roadmap open question, settled after the
  first baseline. (Arnau, roadmap M6 outline)

## Current state

- `buildReport` (`src/specs/deep-sub/report.ts`) returns the oracle's shape. `castMetrics` counts
  the player's `SPELL_CAST_SUCCESS` by name only (`casts`). The spell ID is parsed but dropped, so
  a rank-1 Death Mark counts as "Death Mark". `first_death_mark_s` falls back to the encounter
  end, never null.
- Findings are built in TS from the report, one check per kind in `findings.ts`, with tiers and
  thresholds read from `rules.json` `findings` (plan 004 D1). `rules.ts` types each kind.
- `src/history.ts` sets `HISTORY_SCHEMA = 2`. A `PullRecord` stores the whole `Pull` plus `timeline`.
  `scripts/history.test.ts` pins the schema and `Pull`'s top-level keys. Every score input is
  already a `Pull` key.
- `scripts/testlog.ts` builds advanced-format lines (header, `ENCOUNTER_START`, casts with power
  blocks, auras, damage), and `make-test-logs.ts` writes `test-logs/*.txt` with it.
  `scripts/test-logs.test.ts` compares every `test-logs/*.txt` (player `Testrogue-Realm-EU`) with its
  `.oracle.json` in CI. `npm run oracle` regenerates those `.oracle.json`.
- The sample sim log (`C:\Users\Arnau\Downloads\wowsims-log.csv`, 3,355 lines, 2:55) is
  `MM:SS:mmm;[Unit] text`. It has `Casting {SpellID}` lines, which include procs: Windfury Totem,
  Instant Poison VI, Deadly Poison IV and Fiery Weapon. It has `Gained/Spent N combo points|energy
  from {SpellID|OtherID} (a --> b)`, aura gained, faded and refreshed, `stacks: a --> b`, and
  hit, crit, tick, glance, miss and dodge lines. Pre-pull lines carry negative times: Premeditation
  at −2 s gives 2 CP. Every cast ID it uses matches the fixture's names except Death Mark 1325758.
- The summary (`summary.ts`, `night.tsx`) has a sparkline per finding row and a last-night column.
  The History grid (`historyGrid`, `history-view.tsx`) has one row per finding kind.

## Constraints

| Constraint | Consequence |
|---|---|
| Fixture is private and local (roadmap D2) | Fixture numbers for the mock and calibration come from a scratch script; CI runs only on `test-logs/` |
| The oracle is the source of truth (roadmap D3) | The new `cast_ids` key goes into Python first (T01) |
| Spec rules and thresholds live in the rules config (roadmap D5, D7) | Baseline values, zero points, the minimum alive time and top ranks live in `rules.json`, never in TS |
| Stored format is a contract (roadmap D8, plan 006 D3) | `cast_ids` is a new top-level `Pull` key, so `HISTORY_SCHEMA` becomes 3 with a migration |
| WoWSims cannot be pinned to a version (roadmap M6 outline) | The committed raw `.csv` and its converted `.txt` are the baseline. `rules.json` records the capture date and settings |
| Only Arnau can run WoWSims with his gear | Capturing the baseline is a human step in T07. T02–T06 run on the Downloads sample |
| No network calls carrying log data, no new dependencies (roadmap D6, D12) | The D12 grep stays clean; `package.json` dependencies are unchanged |

## Decisions

Roadmap D3, D5, D7, D8, D12, D13 and D14 apply, as do BRIEF P4, plan 004 D1 and plan 006 D3.

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | The score is 0–100, capped. It has four groups of 25 points, split equally between each group's items. **Uptimes:** Garrote, Rupture, Hemorrhage and Death Mark `uptime_pct`, plus Deadly `pct_at_5`. **Cooldowns:** `casts ÷ possible` for Death Mark and Shank. **DM timing:** Σ`ready_4cp_s` per alive minute, Ruptures while ready (`rupture_while_ready`) per alive minute, and `first_death_mark_s`. **Waste:** energy-capped % of alive time, and Σ`cp_wasted` per alive minute | % of baseline, uncapped; letter grade; weights from sim damage share; Ghostly Strike in Cooldowns (the sim casts it only before a Garrote refresh, 6 of ~9 possible); energy wasted (overlaps capped %) | Arnau's choices. Capping keeps one strong item from hiding a miss. Per-minute rates let long and short pulls compare | Yes, the formula is recomputed |
| D2 | Each item scores `of × clamp((v − zero) / (baseline − zero), 0, 1)`. `baseline` is the sim's value. `zero` is a per-item point Arnau sets in calibration. The same formula serves higher-is-better and lower-is-better items | `v / baseline`, which breaks at a 0 baseline and scores 80% uptime against 90% as 89 | One behaviour for every item, tunable in rules | Yes |
| D3 | The score is computed in TS by `scorePull(pull, rules)` in `src/specs/deep-sub/score.ts`. Its inputs are the `Pull` keys and `rules.json`. It returns `{score, groups: [{group, points, of, items: [{item, value, baseline, points, of}]}]}`, or `score: null` when `alive_s < min_alive_s`. There is no oracle key and nothing is stored | An oracle key, which History would store, contradicting "recomputed" | Same route as findings (plan 004 D1); a recapture or new rules rescore every stored night | Yes |
| D4 | A `score` block in `rules.json` holds `captured` (date, length, gear, talents, source file), `min_alive_s`, and each item's `baseline` and `zero` under its group. A CI test derives every `baseline` from the committed sim log's `.oracle.json` through `scoreItems` and fails on any difference | Shipping the sim log to the browser and computing the baseline there; hand-typed values | Rules stay readable in git, and a recapture shows as a diff, yet the values cannot drift from the log | Yes |
| D5 | `scripts/convert-sim.ts` turns a WoWSims `.csv` into an advanced-format log with `scripts/testlog.ts`'s line builders. It writes a header with advanced logging on, `ENCOUNTER_START`/`END` with a made-up encounter ID absent from `rules/encounters`, one `COMBATANT_INFO`, the player `Testrogue-Realm-EU` and one creature target. A table in the script maps each sim spell ID to a name and a kind: `cast` becomes `SPELL_CAST_SUCCESS`; `proc` gets only its damage and aura lines. Any ID missing from the table, or any unhandled line shape, fails the conversion and names the line. Each line's power block carries the sim's running energy and CP. `npm run test-logs` also converts `test-logs/sim/*.csv` to `test-logs/sim-*.txt` | A second parser into Facts (roadmap D13); dropping unknown lines silently | One input path that the oracle checks; a new gear proc in a recapture cannot vanish unnoticed | Partly — every spec's baseline depends on the converter |
| D6 | The state check is a Vitest test. It reads the sim's `combo points (a --> b)` and `energy (a --> b)` lines from the raw `.csv` and compares them with `buildTimelines(...).cp` and `.energy` of the converted log, step by step. The CP half tests the rebuild rules: cap, reset on finisher, carry across the pull start. The energy half proves only the converter round-trip, because the sim's energy is written into the power block | An oracle `cp_check` alone, which covers finishers only | Ground truth for the riskiest assumption at every CP change, not only at finishers | Yes |
| D7 | A new oracle key `cast_ids: {name: {id: count}}` covers every player `SPELL_CAST_SUCCESS` in the pull. A new FIX finding, `low-rank` ("Cast below top rank"), counts casts whose ID is not in `rules.json` `top_rank[name]` for a name listed there. `top_rank` lists every spell the sim casts (kind `cast`). A CI test checks it against the sim log's `cast_ids` | Matching spells by ID everywhere; checking Death Mark only | Arnau's choice: every spell the sim casts. A rule-free stored key keeps the check working when `top_rank` changes | **No.** `cast_ids` is stored with each pull |
| D8 | `HISTORY_SCHEMA` becomes 3. `migrate` takes a schema-2 record to schema 3 with `pull.cast_ids = null`. `low-rank` skips a `null` pull. Dropping the log again replaces the record | Back-filling ranks without the log | The record shape changed; a missing key must read as "unknown", not "clean" | **No**, once shipped |
| D9 | The night score is the average of the night's scored pulls, weighted by alive time. The summary's last-night column shows it with a delta, for example "71 (+6)". The History grid gains one score row per night. Pulls with `score: null` show "—" and are left out of every average | Plain mean; no delta | Arnau's choice; a 4-min pull says more than a 40 s one | Yes |
| D10 | The look is settled by a mock in the claude.ai Design canvas, built on real fixture numbers and approved by Arnau before T08 and T09 | Building straight in the app | Same route as M3 and M5 | Yes |
| D11 | The baseline is one ~180 s Patchwerk-style run with Arnau's current gear and talents, recaptured on each Forever patch. Recapturing means replacing the `.csv`, running `npm run test-logs` and `npm run oracle`, and updating `score` and `top_rank` until CI is green | Averaging several runs; the WoWSims preset gear; recapturing whenever Arnau chooses | Arnau's choices | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Spell IDs per cast: `cast_ids` and history schema 3](tasks/T01-cast-ids.md) | M | done | — | no |
| T02 | [WoWSims converter and the sample sim log](tasks/T02-converter.md) | M | done | T01 | no |
| T03 | [State check against the sim's CP and energy](tasks/T03-state-check.md) | S | done | T02 | no |
| T04 | [Score module and the rules `score` block](tasks/T04-score.md) | M | done | T02 | no |
| T05 | [Cast-below-top-rank finding](tasks/T05-low-rank.md) | S | done | T01, T02 | no |
| T06 | [Design mock of the score and the rank finding](tasks/T06-design-mock.md) | S | done | T04, T05 | **yes, only** |
| T07 | [Capture the baseline and calibrate](tasks/T07-calibrate.md) | M | done | T03, T04, T05 | yes |
| T08 | [Score view shaping for card, summary and History](tasks/T08-view.md) | M | done | T04, T06 | no |
| T09 | [Draw the score in the app](tasks/T09-render.md) | M | agent-verified | T07, T08 | yes |
| T10 | [Close out M6](tasks/T10-close-out.md) | S | todo | T09 | no |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).
- `src/core/` and `src/specs/` import nothing from `src/history.ts`, `src/db.ts`, `src/summary.ts`,
  `src/card.ts` or any `.tsx` (roadmap D4).
- `git diff <base> -- package.json package-lock.json` shows no dependency change.
- `git diff <base> -- oracle` is empty, except in T01.
- A change to the top-level keys of `Pull` or to the `Timeline` shape bumps `HISTORY_SCHEMA` and adds
  a migration.
- No number from the `score` block or `top_rank` is typed in TS (roadmap D5).

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| The sim logs a CP mechanic the rebuild lacks (a CP gain with no energize line, or a refund on a finisher) | T03's CP half fails | Python first (roadmap D3): fix the oracle's rebuild, then TS; log it in HANDOFF §5 |
| The oracle mis-reads a converted log: no boss, no raid members, or swings with no target | T02's `.oracle.json` shows an empty `uptime_pct` or `raid_rank.of` 0 | Fix the converter's GUIDs and flags to match `testlog.ts`'s creature shape; the core stays unchanged |
| Arnau's gear adds procs or spells the sample lacks | T07's conversion fails, naming the ID | Add the ID to the converter table, as `proc` or `cast`; a `cast` also goes into `top_rank` |
| A rate item from a short pull swings the score | T07's table shows a scored fixture pull far from its neighbours | Raise `min_alive_s` in calibration |

## Open questions

None open.

## Found while working

- (T01, fixed) The RTK vitest wrapper writes an untracked `.vitest/` report folder; it is now in
  `.gitignore`, as Arnau agreed.
- (T02, fixed) `scripts/timeline.test.ts` allowed timeline times only 0.01 s past `duration_s`, which is rounded to
  0.1 s. The sim log ends at 175.71 s (`duration_s` 175.7) and failed it; the margin is now 0.05 s.
- (T02, moved to T05) The sim also casts Restore Energy (Thistle Tea) and Blackhand's Breadth, both `cast`s, so D7's
  `top_rank` lists them too.
- (T02, won't fix) Regex criteria keep failing on their own wording (T02 criterion 6 needed three name parts before
  `-EU`). Arnau wants to rethink how such checks are verified, for example by testing each regex against a sample
  string when the plan is written.
- (T03, fixed) T03's CP floor of 120 did not fit "one check per sim time": the sim log has 100 CP times but 125
  CP lines. The test now also checks each line's step; see T03 As built.
- (T05, won't fix) `scripts/testlog.ts` casts placeholder or rank-1 IDs (Death Mark 1000001, Garrote 703), so
  `low-rank` fires on every synthetic log with casts. Switching it to top-rank IDs would regenerate every
  `test-logs/*.txt` and `.oracle.json`.
- (T06, moved to T08) `bossNights` in `src/history.ts` counts `low-rank` from `buildFindings`, which skips a pull with
  `cast_ids` null, so a night stored at schema 2 reads `0/N` in the History grid and `0` in the summary's
  last-night column: it reads as clean, against D8. Those cells should read "—".
- (T07, moved to T08) Arnau ruled that `ghostly-strike-late` be removed, since the sim's rotation trips it 5 times
  out of 6. Removing it touches `findings.ts`, `rules.ts`, `card.ts`, `summary.ts` and their tests, beyond T07's
  rules-only change.
- (T08, won't fix) A boss-night that mixes schema-2 and schema-3 pulls counts `low-rank` over the checked pulls but
  shows it against all pulls, so `1/5` can hide unchecked pulls. Only two logs of one night stored at different
  schemas produce it; a night entirely at schema 2 reads "—".
- (T08, fixed in T09) `night.tsx` gives a last-night "—" (unchecked `low-rank`) the `soft` class, not `dim`.

## Changes

- 2026-12-16: Plan created from the grill-me interview. The roadmap research question on Death Mark's
  spell ID was answered there: the fixture's 1316709 is rank 1, cast in the raid, and 1325758 is the
  top rank. That answer added the rank finding (D7, D8, T01, T05) to M6.
- 2026-12-17: T02 criterion 6 read `grep -oE "[A-Z][a-z]+-[A-Za-z]+-[A-Za-z]+-EU"`, which cannot match
  `Testrogue-Realm-EU`; corrected to `[A-Z][a-z]+-[A-Za-z]+-EU` at Arnau's request.
- 2026-12-17: T06's mock answered the two open questions, which are moved here from Open questions:
  - "Is the score coloured (bands or tiers), and how are group points rounded on the bars?" Bands: below 50 in
    the FIX colour, 50–79 in the WATCH colour, 80+ green. They colour the pull score, the night score, the
    last-night score and History's score cells by their own value, and each group bar by its points as a % of
    its `of`. Group and item points show one decimal; the score stays whole.
  - "What does a schema-2 night show for the rank check: nothing, or a note such as 'Drop this night's log to
    check spell ranks'?" Nothing: the card leaves the rank check out, the summary row keeps "spell IDs not
    stored", and the History cell reads "—".
  - Arnau also chose the drawn hover panel (a table of item, your value, the sim's value and points) over a
    native `title` tooltip. T08 carries all of these.
- 2026-12-17: Arnau confirmed that the T02 sample sim log was captured with his current gear and talents, so T07
  keeps it as the baseline. T07's capture step read "Arnau runs WoWSims … Replace
  `test-logs/sim/deep-sub-baseline.csv` with it. Run `npm run test-logs` and `npm run oracle` … Update every
  `score` baseline from the drift test's printed values", and criterion 2 read "`git diff <base> --stat --
  test-logs/sim/deep-sub-baseline.csv` shows the file changed from the T02 sample". Criterion 2 now checks
  the talent string recorded in `captured`.
- 2026-12-17: T07 criterion 3's empty-cell check read `grep -nE "\|\s*\|\s*$"`. GNU grep reads `\|` in `-E` as
  alternation, so it matched every line; corrected to `grep -nE '[|][[:space:]]*[|][[:space:]]*$'` at Arnau's
  request.
