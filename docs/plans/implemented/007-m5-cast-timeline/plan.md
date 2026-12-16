# 007 M5 Cast timeline — see on one axis why Death Mark waited

Links: [ROADMAP.md](../../ROADMAP.md) (M5) · [BRIEF.md](../../../BRIEF.md) · [HANDOFF.md](../../../HANDOFF.md) ·
M3: [004](../004-m3-review-ui/plan.md) · M4: [006](../006-m4-history/plan.md)

Design reference: [reference/design-timeline.html](reference/design-timeline.html), the mock of
pull 14 Arnau approved in T03.

## Goal and done means

Arnau drops the fixture, picks Karg and opens pull 14. Instead of the alive bar, the pull card shows one
timeline on a shared time axis, with:

- cast lanes;
- Death Mark ready windows, with the part spent at ≥4 CP marked and Rupture casts inside a window
  highlighted;
- a combo-point step line;
- an energy step line from the logged samples, dropping by each cast's cost;
- uptime bars on the boss for Garrote, Rupture, Hemorrhage, Death Mark and Deadly Poison, with Deadly
  shaded by stacks;
- dead time greyed, and death and rez lines through every lane.

Done means:

- The timeline matches the approved mock.
- The drawn numbers agree with the oracle-checked report (D1, D9).
- Reopening that night from History shows the same timeline without the log.
- A night saved under schema 1 shows "Drop this night's log to see the timeline". Dropping the log
  again replaces those records with timeline-bearing ones.

## Non-goals

- Zoom, pan, and linking finding rows to the timeline. These can come after real use.
- Timelines for players other than the picked rogue.
- Energy regen drawn between samples. Energy refills in ticks the log does not record, so the line
  moves only where a sample or a cost is logged.
- Back-filling schema-1 nights without their log.
- Oracle keys for timeline series (D1). Component or DOM tests (plan 004 D10).

## Current state

- `buildReport` in `src/specs/deep-sub/report.ts` returns the oracle's shape (plan 003 D4). It holds
  only aggregates per pull, such as `uptime_pct`, `casts`, `alive_segments` (1 decimal) and
  `death_mark_waits` (`wait_s`, `ready_4cp_s`, `rupture_while_ready`). It has no cast times, aura
  intervals or ready times. `cp.ts` (`cpWalk`, `cpMetrics`) and `auras.ts` compute them and drop
  them.
- `src/worker.ts` posts `{report, starts, findings, unclassified, ms}`. In `src/app.tsx`, `save()`
  puts `toRecords(report, starts, meta)` into IndexedDB, and `put` overwrites by key. A night is
  reopened from History through `nightReport(storedNight)` with no Facts.
- `src/history.ts` has `HISTORY_SCHEMA = 1`. `PullRecord` is `{key, schema, guid, player, start,
  savedAt, commit, pull}`. `migrate` is the identity, and `mergeImport` prefers a higher schema.
  `scripts/history.test.ts` pins the schema and `Pull`'s top-level keys.
- `src/pull.tsx` `AliveBar` draws the alive segments, death and rez flags and ticks with CSS
  spans. It sits in `.card.timeline` with the head "Alive segments". `card.ts` sets `aliveNote`.
- `npm run oracle` compares the fixture and `test-logs/` with the oracle, locally.
  `npm run bench` (`scripts/bench.ts`) times read, parse, detect and report, with a median of
  860 ms against a 3000 ms budget.
- `rules.json` has no timeline block. Python loads the whole file and ignores keys it does not
  read.

## Constraints

| Constraint | Consequence |
|---|---|
| Fixture is private and local (roadmap D2) | Fixture invariants run in `npm run oracle`, on Arnau's PC only; CI runs them on `test-logs/` |
| Core is pure and headless (roadmap D4) | Timeline primitives and ready windows live in `src/specs/deep-sub/`; layout shaping in `src/timeline.ts`; SVG in `src/pull.tsx` |
| Spec rules live in the rules config (roadmap D5, D7) | Lane list in `rules.json`; cooldown and the 4 CP threshold read from it, never typed in TS |
| Stored format is a contract (roadmap D8, plan 006 D3) | The timeline shape is pinned by a test; changing it bumps `HISTORY_SCHEMA` with a migration |
| No new dependencies, hand-rolled SVG (roadmap D6) | `package.json` dependencies unchanged |
| No network calls carrying log data (roadmap D12) | The D12 grep stays clean |

## Decisions

Roadmap D3, D4, D5, D6, D8 (rewritten by D2 here), D10 and D12 apply, as do plan 003 D4 and plan
006 D3.

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | Timeline data is built in TS only, by `buildTimelines(facts, guid, rules)` in `src/specs/deep-sub/timeline.ts`, outside `Report`. It is tied to oracle-checked keys by invariants (D9), run on `test-logs/` in CI and on the fixture in `npm run oracle` | New oracle keys for series; drawing from the report alone | The oracle already checks every number the timeline shows in aggregate; series in Python would double the work for no new check | Yes |
| D2 | Each `PullRecord` stores rule-free primitives as `timeline: Timeline`: `{ alive: [from, to][]; casts: {t, spell, cp}[]; cp: {t, cp}[]; auras: {aura, from, to}[]; deadly: {t, stacks}[]; energy: {t, energy, cost}[] }`. `energy` holds the samples `resourceMetrics` takes (the player's casts and swings), the sample on a cast being the energy before its `cost`. Times are seconds from pull start, rounded to 0.0001 s (the log's resolution), so `readyWindows` compares times exactly as `cpMetrics` does. `cp` starts with the CP at pull start (t = 0). `auras` covers the spec's `uptime_auras` on the boss, paired as `auraMetrics` pairs them, and is not clipped to alive time | Storing drawn shapes; not storing (timeline needs the log) | Reopened nights show the timeline; windows are recomputed with current rules (BRIEF P4) | **No.** A stored format: a change needs a schema bump and migration |
| D3 | `HISTORY_SCHEMA` becomes 2. `migrate` takes a schema-1 record to schema 2 with no `timeline`. Records read from IndexedDB pass through `migrate`. An import record with a `timeline` that is not the D2 shape is `bad-record` | Leaving the schema at 1 because `timeline` sits beside `pull` | The record shape changed; the merge rule (higher schema wins) and old exports keep working | **No**, once shipped |
| D4 | `readyWindows(timeline, spec)` in the spec module derives Death Mark ready windows from the primitives and current rules. It follows `cpMetrics`'s rules: ready = previous Death Mark + cooldown, same life, wait ≥ `death_mark_wait_min_s`, CP at ready = latest point at or before it. It returns `{ready, cast, cpAtReady, held: [from, to][], between: casts}`. The highlighted casts in `between` are `tracked_finishers` other than Death Mark, so no spell name is typed | Storing windows; computing them in the UI | Rule changes reach old nights; the derivation sits beside the code it must agree with | Yes |
| D5 | Cast lanes are listed in order in a new `rules.json` block `"timeline": { "lanes": [...] }`. Every other player cast goes on one "Other" lane | Hard-coded lanes in the UI | Spec knowledge stays in the rules config (roadmap D5) | Yes |
| D6 | The timeline replaces `AliveBar` in the same card on one time axis. Dead time is greyed across all lanes, and death and rez lines cross every lane with the existing labels. It fits the card width and scrolls horizontally below 3 px/s | A separate card with its own axis | One axis for one pull; the alive bar is a subset of the timeline | Yes |
| D7 | Static SVG with native `<title>` tooltips (spell, time, CP). No zoom and no chart dependency | Interactive zoom; a chart library | Smallest build that shows the windows; roadmap D6 | Yes |
| D8 | The look is settled by a mock of fixture pull 14 in the Design canvas, approved by Arnau before the view and renderer are built, and copied to `reference/` | Building directly and tuning on the live site | Same route as M3; lane density and colour are a judgement call | Yes |
| D9 | Invariants per pull: window count = `death_mark_waits` count; each `cast − ready` = `wait_s` ±0.1; `cpAtReady` = `cp_when_ready`; each window's held total = `ready_4cp_s` ±0.1; `between` holds a tracked finisher other than Death Mark ⇔ `rupture_while_ready`; casts per spell = `casts`; aura time clipped to `alive` = `uptime_pct` × `alive_s` / 100 within 0.5 percentage points; capped time from `energy` = `energy_capped_s` ±0.1 | Exact equality | The report is rounded to 0.1 | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Timeline primitives from Facts](tasks/T01-primitives.md) | M | done | — | no |
| T02 | [Ready windows and invariants](tasks/T02-ready-windows.md) | M | done | T01 | no |
| T03 | [Design mock of pull 14](tasks/T03-design-mock.md) | S | done | T02 | **yes, only** |
| T04 | [History schema 2 stores the timeline](tasks/T04-history-schema.md) | M | done | T01, T02, T08 | no |
| T05 | [Timeline view shaping](tasks/T05-view.md) | M | done | T02, T03, T08 | no |
| T06 | [SVG timeline on the pull card](tasks/T06-renderer.md) | M | done | T04, T05 | yes |
| T07 | [Close out M5](tasks/T07-close-out.md) | S | done | T06 | no |
| T08 | [Energy samples in the timeline](tasks/T08-energy.md) | S | done | T01 | no |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).
- `src/core/` and `src/specs/` import nothing from `src/history.ts`, `src/db.ts`, `src/timeline.ts`
  or any `.tsx` (roadmap D4).
- `git diff <base> -- package.json package-lock.json` shows no dependency change.
- `git diff <base> -- oracle` prints nothing (D1).
- A change to the top-level keys of `Pull` or to the `Timeline` shape bumps `HISTORY_SCHEMA` and adds
  a migration (D3).

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| `readyWindows` drifts from `cpMetrics` (two codings of one rule) | A D9 invariant fails on `test-logs/` or the fixture | `cpMetrics` is oracle-checked and wins; fix `readyWindows` |
| Lanes too dense at card width (Hemorrhage every ~1 s) | Marks overlap in the mock | Thin tick marks rather than boxes; settle in T03 |
| IndexedDB grows | A save error on reviewing a night | Measure the stored bytes per fixture night in T04; primitives are expected well under 1 MB |

## Open questions

None.

## Found while working

- Criteria of the form "`npm test` output lists `<file>`" cannot be seen in a non-TTY shell: Vitest's
  default reporter then prints only the totals. `npx vitest run --root . --reporter=verbose` lists
  every case. (T01, won't fix: the criterion is left as written)
- Of the synthetic logs only `deadly-drops.txt` and `deadly-never.txt` apply auras to the boss, so the
  D9 uptime invariant is exercised in CI on those two alone. (T01, won't fix)
- A test run leaves an untracked `.vitest/` folder that `.gitignore` does not cover. (T08, won't fix)
- `src/app.tsx`'s mount-time `allRecords().then((rs) => setRecords(rs.map(migrate)))` has no `.catch`:
  a stored record of a newer schema (an old cached build opening records a newer build saved) makes
  `migrate` throw `newer-schema` as an unhandled rejection, and History stays empty with no message.
  (T04, fixed: the read now shows the error in the History note, as `remove()` and `load()` do)
- T05 Verify criterion 2's grep matched the `windows` field that T05's own Changes require.
  (T05, fixed: the criterion is now whole-word, see Changes)
- T07 Verify criterion 1 ("every task is `done` or `dropped`") includes T07 itself, so it can pass only
  after T07 is set to `done`. (T07, won't fix)
- `git mv` of the whole plan folder failed with "Permission denied" on Windows (a process held the
  folder); moving its files one by one and removing the empty folders worked. (T07, won't fix)

## Changes

- 2026-12-16: Plan created from the grill-me interview. The mock moved from first to third task so it
  draws pull 14's real primitives and windows.
- 2026-12-16: D2 times went from `round2` to 0.0001 s, the log's resolution, before T04 shipped the
  format. On the fixture, pull 6's Death Mark was ready at 85.656 s and a finisher came at 85.658 s.
  Both rounded to 85.66, so `readyWindows` took the CP after the finisher (0) where `cpMetrics` took
  5. The risk row "Rounding to 0.01 s moves a CP tie or a same-life edge" is removed. Its
  prepared answer, 0.001 s, still collides on a 0.1 ms log. The D9 "why" no longer mentions
  0.01 s. The `alive` tolerance in the D9 check went from 0.05 to 0.051: 0.1 and finer roundings
  of one time can differ by just over 0.05 (pull 10: 196.85 vs 196.9).
- 2026-12-16: Energy lane added at Arnau's request during T03. The draft had listed "An energy lane"
  as a non-goal, though nobody had argued for leaving it out. D2's `Timeline` gains `energy`, before
  T04 ships the stored format; D9 gains the `energy_capped_s` invariant; new task T08 builds both,
  and T04 and T05 now depend on it. On the fixture a cast's sample is the energy before its cost
  (Hemorrhage logged at 95 with cost 35, then 75 a tick later), so the cost is stored with it.
- 2026-12-16: Open question closed in T03. "Lane list and order: proposed Death Mark, Rupture,
  Garrote, Hemorrhage, Shank, Ghostly Strike, then Other" was confirmed unchanged on the approved
  mock, so T05's lanes stand as written.
- 2026-12-16: T05 Verify criterion 2 was `grep -nE "preact|document|window" src/timeline.ts`. It
  matched the required `windows` field, so it could never print nothing. Now `grep -nwE`, at
  Arnau's call.
