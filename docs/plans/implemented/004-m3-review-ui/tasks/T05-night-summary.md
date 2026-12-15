---
id: T05
title: Night summary per boss
status: done
size: M
depends_on: [T04]
---

# T05 — Night summary per boss

## Outcome

After a review, the page shows the night summary from the canvas, with one section per boss. Each
section holds KPI tiles, the tallies of findings per pull, FIX/WATCH/INFO tables, the pulls table
and the unclassified-abilities panel. Every caveat sits next to its number.

## Context files

- `docs/plans/implemented/004-m3-review-ui/reference/design-night-summary.html`: the layout to follow.
- `src/app.tsx` and the stylesheet from T04.
- `src/specs/deep-sub/report.ts` (`Report`, `Pull`), `src/specs/deep-sub/findings.ts`
  (`Finding`), `src/specs/deep-sub/rules.json` (`findings` labels and thresholds, `sources`),
  `src/core/unclassified.ts`.
- `docs/HANDOFF.md` §7: the caveats.

## Changes

- New `src/summary.ts`: pure functions from `{report, findings, rules}` to what the view shows.
  Keep it free of Preact so the logic stays testable without a DOM. No tests are required
  (plan D10).
  - **Grouping:** pulls by `encounter_id`, in first-pull order (plan D7).
  - **KPIs per boss:**
    - pulls with a FIX, and the median count of FIX kinds per pull;
    - alive % of total time;
    - pulls with a death, and how many of those had an `avoidable-death`;
    - Death Mark waits, and how many had a Rupture;
    - pulls ranked #1, by `raid_rank`.
  - **Finding rows:** per kind, the pulls where it fired; an evidence line built from the
    report; and the trend, a mean over the first half of the boss's pulls versus the second, or
    "—" below 2 pulls.
- New summary view components, following the canvas:
  - **Header line:** the date, the boss names and the instance. The instance comes from
    `rules/encounters/*.json` when it is known.
  - **Per boss section:**
    - the KPI tiles;
    - the "Findings per pull" chart: one stacked column per pull (FIX, WATCH, INFO blocks),
      each a link to `#pull-<n>`;
    - one table per tier: finding label from `rules.json`, a per-pull square strip, pull count,
      evidence and trend;
    - the pulls table: alive bar from `alive_segments`, DPS, rank, Garrote %, Rupture %,
      Death Mark casts / possible, what killed you, and the tier counts, with an Open link.
  - **Unclassified panel per boss:** a hidden-when-empty list of spell, hits and pulls, plus a
    copyable block of `snippetLine`s and the path of the file to paste into.
- **Caveats** (HANDOFF §7):
  - "possible" is an upper bound: shown by the casts / possible column and the INFO row.
  - Ghostly Strike lateness is not a mistake: shown in the INFO row's evidence.
  - Guides disagree: the footer names `rules.json` `sources`.
  - No WCL percentiles: shown in the footer.
  - CP rebuild matched N/M finishers, from `cp_check` summed: shown in the footer.
- **Thresholds in copy** (for example "≥3 s", "below 90%") are read from `rules.json`, never
  typed.
- **Zero alive time:** a pull with `alive_s == 0` shows "—" for DPS and uptimes.

## Verify (agent)

1. `npm run build` exits 0.
2. `grep -rnE "\b(90|1\.5)\b|≥ ?3 s|>6 s|> ?5%" src/*.tsx src/summary.ts` prints no hits for
   rule thresholds typed into copy. Inspect any hits.
3. `grep -rn "preact" src/summary.ts` prints no hits.
4. `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits.
5. `npm run typecheck && npm run lint && npm test` exits 0, and `git ls-files fixtures` prints
   nothing.

## Verify (human)

- Run `npm run dev`, drop the fixture and pick Karg, with the canvas's *Night summary* next to
  it. Pass on these points:
  - The layout matches: header, one Chillhowl section, KPI tiles, chart, three tier tables,
    pulls table and footer.
  - The pulls-table numbers equal `fixtures/oracle.json`.
  - The tallies differ from the canvas only where the D3 Death Mark rule changes them.
- Click a chart column and an Open link. Pass: the URL hash becomes `#pull-<n>`. T06 fills the
  card.
- Narrow the window to phone width. Pass: the tables scroll inside their boxes, and nothing
  overlaps.

## As built

- Rules loading moved from `src/worker.ts` to a new `src/rules.ts`, shared with the UI for `encounterSource(id)` (file path and instance name).
- `casts-vs-possible` in `rules.json` gained `"spell": "Death Mark"`, so the UI types no spell name for a finding.
- The pulls table shows alive and duration to one decimal, so they equal `oracle.json`. The canvas used whole seconds.
- The tier tables list every kind; a kind that did not fire shows 0, dimmed.

## Verification log

- 2026-12-15, task-verifier vs 0909298: PASS (criteria 1–5). It flagged a footer padding clash, which was fixed afterwards.
- 2026-12-15, Arnau: human checks PASS.
