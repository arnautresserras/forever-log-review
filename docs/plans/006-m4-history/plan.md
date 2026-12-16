# 006 M4 History — nights persist in the browser and compare week to week

Links: [ROADMAP.md](../ROADMAP.md) (M4) · [BRIEF.md](../../BRIEF.md) · [HANDOFF.md](../../HANDOFF.md) ·
M3: [004](../implemented/004-m3-review-ui/plan.md) · Copy: [005](../implemented/005-terse-copy/plan.md)

## Goal and done means

Every reviewed rogue's pulls persist in IndexedDB, and Arnau can compare nights without keeping
the logs. This is the instrument for BRIEF's success test: a FIX count dropping over ≥3 weekly
logs. Done means:

- Dropping the fixture and picking Karg stores the night. Dropping it again leaves the stored
  record count unchanged.
- The drop screen lists the remembered player's nights. Each one reopens as a summary and pull
  cards with no log loaded.
- A History page shows, per boss, FIX/WATCH kinds by night. Each finding row of the night
  summary has a "last night" cell.
- Export, then clear site data, then import gives back the same nights.
- Typecheck, lint, test and build are green. The pure history module has Vitest coverage on two
  synthetic nights.

## Non-goals

- Storing findings (BRIEF P4) or the unclassified panel. A night reopened from storage has no
  unclassified panel.
- Sync between devices. Export/import is the manual path.
- Dropping several logs at once (roadmap D8).
- The cast timeline (M5) and editing rules in the UI.

## Current state

- `buildReport` (`src/specs/deep-sub/report.ts`) returns `Report {player, guid, pulls: Pull[]}`.
  `Pull` holds the oracle-checked per-pull metrics, and `Pull.pull` is the pull's number within
  the log.
- `buildFindings(report, rules)`, `buildSummary` (`src/summary.ts`) and `buildCard`
  (`src/card.ts`) are pure functions of the report and the rules. So P4 works as is: store
  `Pull`s, recompute the rest.
- A `Pull` has no absolute start time. `facts.encounters[i].start` has it, in seconds: the log's
  wall clock read as UTC (`src/core/line.ts`). The same log gives the same value on every PC.
- The worker (`src/worker.ts`) posts `{report, findings, unclassified, ms}`. `src/app.tsx` holds
  the state and hash routes: `''` is the summary, `#pull-<n>` a card. It keeps the last pick in
  `localStorage['flr.player']`.
- The summary's trend column compares the first and second halves of one boss's pulls within one
  log. Nothing compares across logs yet.
- The synthetic logs in `test-logs/` are all one pull on 12/14/2026, for `Testrogue-Realm-EU`.
  `scripts/test-logs.test.ts` compares every `test-logs/*.txt` with its committed
  `.oracle.json`.
- No IndexedDB code exists. Tests run in Node with no DOM and no `fake-indexeddb`.

## Constraints

| Constraint | Consequence |
|---|---|
| Roadmap D8 and BRIEF P4 are irreversible once a release stores data | The record shape, key and export format below are fixed before the first write |
| No new dependencies, no DOM tests (plan 004 D10) | Pure logic is tested in Vitest. The IndexedDB wrapper and UI are checked by Arnau |
| The Pages origin `arnautresserras.github.io` is shared by every repo of that user | The database name is `forever-log-review` |
| The oracle uses Python's local `timestamp()`; the TS core reads timestamps as UTC | The pull start used in the key comes from Facts, never from an oracle key |
| Real player names never appear in tests (roadmap D1, D2) | The two synthetic nights use `Testrogue-Realm-EU` and fake GUIDs |
| Roadmap D12 | Export is a local download (Blob URL). Nothing is sent anywhere |

## Decisions

Roadmap D3, D4, D8, D12 and BRIEF P4 apply, as do plan 004 D1, D7 and D10.

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | One IndexedDB record per pull: `{key, schema, guid, player, start, savedAt, commit, pull}`, where `pull` is the full oracle `Pull`. A save always overwrites a record with the same key | First write wins; storing only finding inputs | Old nights reopen as full summaries and cards. After an oracle fix (roadmap D3), re-dropping the log updates the stored numbers | **No**: the stored shape is roadmap D8's format |
| D2 | `key = guid + "@" + ISO time of the encounter start` (`new Date(start * 1000).toISOString()`). `start` comes from `facts.encounters`, not from the report or the oracle | An oracle key; a hash of the file | Stable across PCs and timezones. The oracle's local-time `timestamp()` would differ by the offset | **No** |
| D3 | `HISTORY_SCHEMA = 1` on every record and in the export file. A test pins the top-level `Pull` keys of schema 1, so adding an oracle key fails CI until the schema is bumped with a migration. In a later schema, a finding whose inputs an old record lacks shows "—"; nothing is guessed | Wiping records on a bump; freezing `Pull` | History survives new metrics. Re-dropping a log brings its record up to date | **No** |
| D4 | Every review is saved automatically, whichever rogue is picked. Every view shows one player's nights: on the drop screen the remembered player, elsewhere the picked one. A night can be deleted | Saving only the remembered player; a Save button | No step to forget. A stray pick costs one delete | Yes |
| D5 | A History page (`#history`): per boss, rows are the FIX and WATCH kinds, columns are the last 8 nights with that boss, and a cell is `pulls fired / pulls`. The night summary's findings table gains a "last night" cell per row: the same ratio on the previous stored night with that boss | History page only; last-night column only | The grid is BRIEF's success test. The column shows it where the review is read | Yes |
| D6 | The drop screen lists the remembered player's stored nights, newest first. Each one opens at `#night-<date>`, with cards at `#night-<date>/pull-<n>`, built from storage with findings recomputed under the current rules | A History link only | Past nights stay readable after the logs are deleted | Yes |
| D7 | The export file is `{format: "forever-log-review/history", schema, exportedAt, pulls: PullRecord[]}`, named `flr-history-<YYYY-MM-DD>.json`. On import, per key: the higher `schema` wins, then the later `savedAt`; on a tie the stored record is kept. A file with another `format`, or a `schema` above the app's, is refused whole | Import always overwrites; import never overwrites | Importing an old backup can't undo a newer re-drop | **No**: other installs read this file |
| D8 | Pure logic lives in `src/history.ts`, tested in `scripts/history.test.ts` on the synthetic nights. `src/db.ts` is a thin IndexedDB wrapper (open, getAll, put, delete), checked by Arnau in the browser | `fake-indexeddb` as a devDependency | Keeps plan 004 D10. The wrapper has no logic worth a dependency | Yes |

Incidental, all computed when read, not stored:
- A night is one player's pulls whose `start − 6 h` falls on the same UTC date (`YYYY-MM-DD`),
  so a raid that runs past midnight stays one night.
- Within a stored night, pulls are numbered 1…n by start.
- The first save calls `navigator.storage.persist()`. A refusal is ignored; export is the backup.
- The database is `forever-log-review`, version 1, with one store `pulls` (keyPath `key`).

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Two synthetic nights](tasks/T01-synthetic-nights.md) | M | done | — | no |
| T02 | [History records, nights, export and import](tasks/T02-history-model.md) | M | done | T01 | no |
| T03 | [Comparison grid and last-night cell](tasks/T03-comparison.md) | M | done | T02 | no |
| T04 | [IndexedDB wrapper and auto-save](tasks/T04-db-autosave.md) | S | agent-verified | T02 | yes |
| T05 | [Stored nights on the drop screen, export and import](tasks/T05-stored-nights.md) | M | done | T04 | yes |
| T06 | [History page and last-night column](tasks/T06-history-page.md) | M | todo | T03, T05 | yes |
| T07 | [Live-site close-out](tasks/T07-close-out.md) | S | todo | T06 | yes |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).
- `src/core/` and `src/specs/` import nothing from `src/history.ts` or `src/db.ts` (roadmap D4).
- A change to the top-level keys of `Pull` bumps `HISTORY_SCHEMA` and adds a migration (D3).

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| The browser evicts the database | Stored nights vanish between visits | Re-import the last export; the drop screen keeps an Export button within reach |
| An oracle key is added without a schema bump | The pinned-keys test in `scripts/history.test.ts` fails | Bump `HISTORY_SCHEMA`, add the migration, update the pin |
| A log spans two nights (no log rotation between raids) | One drop lists two nights | Expected under the 6 h rule; the drop's own summary still shows the whole log |

## Open questions

None.

## Found while working

- (T01, resolved) `scripts/bench.ts` and `scripts/oracle.ts` default `PLAYER` to the real player
  name, so T01 Verify (agent) 6, which grepped all of `scripts/`, could not pass. Criterion
  narrowed; see Changes.

## Changes

- 2026-12-15: Plan created from the grill-me interview. A synthetic second night replaces a
  second real log for the comparison checks.
- 2026-12-16: T01 Verify (agent) 6 was `grep -rn "Karg\|Threepeaks" test-logs scripts`. It now
  excludes `bench.ts` and `oracle.ts`, whose fixture-player default was set in 001 T03 and
  names Arnau's own character, as BRIEF and HANDOFF already do.
- 2026-12-16: T05 Verify (agent) 2 was `grep -n "#night-" src/app.tsx src/night.tsx src/pull.tsx`.
  night.tsx and pull.tsx build links from a route prefix, so `#night-` never appears there. It is
  now one grep on app.tsx plus a `prefix}pull-` grep on night.tsx and pull.tsx.
