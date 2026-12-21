# 009 Merged logs — review the raid inside a log that holds other runs

Links: [ROADMAP.md](../../ROADMAP.md) (D3, D5, D8, D12) · [HANDOFF.md](../../../HANDOFF.md) ·
M2: [003](../003-m2-core-parity/plan.md) (D6, replaced here) ·
M4: [006](../006-m4-history/plan.md)

## Goal and done means

WoW Forever starts logging when Advanced Combat Logging is on, and one file can hold several
runs: Gebe's raid log also held a Scholomance run Arnau was not in, and the site refused the whole
file (`player-not-in-pull`). Arnau had to split it by hand.

Done means:

1. Arnau drops Gebe's original merged file and picks Karg. There is no error. The summary, pull
   cards and scores equal the review of his hand-split file. A note on the summary lists each
   Scholomance pull with boss, time and reason.
2. A file whose raid pulls span two nights shows a night list after the rogue picker. Every night
   is saved to History. The picked night is reviewed.
3. `test-logs/merged.txt` covers every left-out reason and two nights, and its oracle output is
   compared in CI.
4. On Arnau's PC, the oracle's `pulls` for the merged file equal those for the hand-split file.

## Non-goals

- Writing out a split `.txt` per run or night. (proposed, confirmed by Arnau)
- Reviewing dungeon (5-man) pulls; a dungeon spec would be its own plan. (proposed, confirmed by Arnau)
- Storing left-out pulls or the note; History and `HISTORY_SCHEMA` are unchanged. (proposed,
  confirmed by Arnau)

## Current state

- `createParser` (`src/core/parse.ts`) turns every `ENCOUNTER_START`/`ENCOUNTER_END` pair into an
  `Encounter` `{id, name, start, end, success, first, last}`. The line is
  `ENCOUNTER_START,id,"Name",difficulty,size,instanceId`; size and instance are dropped.
- `buildReport` (`src/specs/deep-sub/report.ts`) maps every encounter to a pull and throws
  `LogError('no-combatant-info' | 'player-not-in-pull')` from `buildPull` (plan 003 D6: "fail
  loudly until a real log hits it"). The oracle exits on a pull without `COMBATANT_INFO` and
  raises `KeyError` on a pull without the player.
- `buildTimelines` and `unclassifiedAbilities` also walk every `facts.encounters`.
- `src/worker.ts`: `open` posts `detectRogues(facts, detect_spells)` (any player casting a Deep Sub
  spell anywhere) and `startedAt = encounters[0].start`. `review` posts the report, timelines,
  findings, unclassified and `starts = encounters.map(start)`. `app.tsx` `save` calls
  `toRecords(report, starts, …)`, which pairs `starts[i]` with `report.pulls[i]`: correct only
  while every encounter is a pull.
- `src/history.ts`: `nightOf(start)` is the UTC date of `start − 6 h`; `nightsOf` groups stored
  records by it and `nightReport` renumbers a night's pulls 1…n. The stored-night route rebuilds
  findings on the main thread with `buildFindings`.
- `app.tsx`: the picker card "Whose night is it?" lists rogues (empty state: "No rogue casting the
  Deep Sub spells was found in this log."); a remembered rogue is picked automatically.
  `messages` has screens for both refusal codes.
- `scripts/make-test-logs.ts` writes `test-logs/*.txt` and `test-logs/errors/<code>.txt`
  (`advanced-logging-off`, `no-combatant-info`, `player-not-in-pull`); `scripts/testlog.ts`
  `encounterStart(at, enc)` writes size 10; `clock(days, hh, mm)` places lines on later days.
  `scripts/test-logs.test.ts` compares each log with its `.oracle.json` and each error log with its
  code.
- `scripts/oracle.ts` exits 2 without the fixture; `FIXTURE=` and `PLAYER=` override it.

## Constraints

| Constraint | Consequence |
|---|---|
| The oracle is the source of truth (roadmap D3) | The filter and `left_out` go into Python first, in T01 |
| `npm run oracle` needs the private fixture (roadmap D2) | Away from Arnau's PC, regenerate a test log's output with `python3 -I oracle/reference_metrics.py test-logs/<f>.txt Testrogue-Realm-EU > test-logs/<f>.oracle.json` |
| Gebe's log names real players (roadmap D1) | It stays in `fixtures/` as `fixtures/merged-raid.txt`, with the hand-split file as `fixtures/split-raid.txt`; checks on it run only on Arnau's PC |
| Thresholds live in the rules config (roadmap D5) | The raid size limit is `pulls.min_raid_size` in `src/specs/deep-sub/rules.json`, read by the oracle and TS |
| `src/core/` touches no UI (roadmap D4) | The filter is in core; night slicing is in `src/review.ts` |

## Decisions

Roadmap D3, D4, D5, D8 and D12 apply, as do plan 006 D4 (every review is saved) and D6.

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | Only raid pulls the player is in are reviewed. A pull is left out with one reason, checked in this order: `not-raid` (`ENCOUNTER_START` size < `pulls.min_raid_size`, which is 6), `no-roster` (no `COMBATANT_INFO`), `not-in-roster` (the player is not among them). This replaces plan 003 D6: both `LogError` codes and their screens go | Known raid instances only; reviewing own dungeon runs; refusing the file | Arnau's choices. Size lets a new raid be reviewed before `rules/encounters/` knows it, so its abilities reach the unclassified panel (roadmap D9) | Yes |
| D2 | The oracle prints a top-level `left_out: [{index, encounter, encounter_id, reason}]`, where `index` is the pull's 1-based position among all of the file's encounters. `pull` numbers count only reviewed pulls, 1…k. TS `Report` gains the same `left_out` | Times in `left_out` (oracle timestamps are local time, plan 006); TS-only filtering | The oracle checks the filter (roadmap D3); `index` lets the UI read the start time from Facts | Yes |
| D3 | `Encounter` gains `index`, `size` and `instance`. `selectPulls(facts, guid, minRaidSize)` in `src/core/pull.ts` returns `{pulls: Encounter[], left_out}`; `buildReport`, `buildTimelines` and `unclassifiedAbilities` take its pulls. `detectRogues` lists only rogues in the roster of at least one raid pull | Filtering in the worker or UI | One filter, checked by the oracle, feeds every view | Yes |
| D4 | `Pull` keys and `Timeline` are unchanged and `left_out` is not stored, so `HISTORY_SCHEMA` stays 3. `starts` is aligned with `report.pulls` | A schema bump to store left-out pulls | Non-goal; also fixes the `starts[i]` pairing | Yes |
| D5 | Nights in a file use `nightOf`, so they always equal History's nights. `src/review.ts` holds `buildReview` (the worker's review payload, pure, testable in Node), `reviewNights` and `nightReview`, which slices one night, renumbers its pulls 1…n and rebuilds its findings, as the stored-night route does | Night split in the worker; a second night rule | One night rule; findings stay rule-current | Yes |
| D6 | Flow: drop → rogue picker → if the rogue's pulls span ≥2 nights, a night list (date, bosses, pull count, newest first) → review. Every night is saved when the review arrives. One night shows no list | Saving only the picked night; reviewing the whole file | Arnau's choices | Yes |
| D7 | The summary shows a left-out note listing each left-out pull of the shown night (boss, local time, reason), collapsible. Nights reopened from History show none. With no raid pull in the file, the picker card says "No raid pulls in this log" and lists every left-out pull | One-line count; silence | Arnau's choices | Yes |
| D8 | The new UI matches the rogue picker and summary hints; no mock. Arnau checks it in the browser | A design mock first | Arnau's choice | Yes |

Reason labels on screen: `not-raid` "not a raid pull", `no-roster` "no raid roster in the log",
`not-in-roster` "you weren't in this pull".

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Oracle and core leave out non-raid pulls](tasks/T01-select-pulls.md) | M | done | — | no |
| T02 | [Review payload and nights, pure](tasks/T02-review-nights.md) | M | done | T01 | no |
| T03 | [Night list, left-out note and the new empty state](tasks/T03-ui.md) | M | done | T02 | yes |
| T04 | [Check on Gebe's merged log and close out](tasks/T04-close-out.md) | S | done | T03 | no |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).
- `src/core/` imports nothing outside `src/core/` (roadmap D4).
- `git diff <base> -- package.json package-lock.json` shows no dependency change.
- `HISTORY_SCHEMA` in `src/history.ts` is still 3 and `scripts/history.test.ts` is unchanged.
- No raid size or reason label typed in `src/core/`; the size comes from `rules.json`.

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| Forever writes a size other than 5 for dungeons, or ≤5 for a raid | T04: a Scholomance pull's reason is not `not-raid`, or a raid pull is left out | Switch D1 to the difficulty field or to known instances; ask Arnau |
| A merged file's other runs change state the raid pulls read (CP carried in, `ME` found in another run) | T04: merged and split `pulls` differ | Find the key that differs; fix in Python first (roadmap D3) |
| Arnau's remembered rogue was only in a left-out run | The picker auto-picks nothing | Expected: the picker lists raid rogues only |

## Open questions

None open. Hand-picking a night's pulls is in ROADMAP Open questions.

## Found while working

- (T01, moved to T02; fixed in T02) `worker.ts` posts `startedAt: facts.encounters[0]?.start`, which can be a
  left-out dungeon pull's start.
- (T04, fixed in T04) `scripts/oracle.ts` cached every fixture's oracle output in the one file
  `fixtures/oracle.json`, regenerated only when older than the fixture, the oracle or the rules.
  Switching `FIXTURE=` compared TS with the previous fixture's output: the first merged-log run
  showed 914 mismatches (oracle 14 pulls, TS 10). A `FIXTURE=` or `PLAYER=` run now
  caches to `<fixture>.<player>.oracle.json`; the default keeps `fixtures/oracle.json`.

## Changes

- 2026-12-20: Plan created from the grill-me interview.
- 2026-12-21: The open question "Should Arnau be able to hand-pick which pulls of a night are
  reviewed?" moved to ROADMAP Open questions (T04).
