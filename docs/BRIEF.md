# Forever Log Review — brief

Upstream: [HANDOFF.md](HANDOFF.md) (game facts, log format, metric definitions, caveats). This
brief records the product decisions; HANDOFF.md stays the reference for domain facts.

This file holds product decisions that rarely change. Technical decisions live
in `plans/ROADMAP.md`; task detail lives in plan folders.

## Problem

Arnau plays a Subtlety (Deep Sub) Rogue in WoW Forever. Warcraft Logs shows raw data with no
Forever-specific rules, WoWAnalyzer does not cover Forever, and addons reportedly cannot read
the combat log under Forever's rules. There is no repeatable way to see which rotation and
survival mistakes recur, or whether a fix from last week is working.

## Who it is for

Arnau first (Horde Orc rogue "Karg-Threepeaks-PvP-EU"), checking one raid night a week.
Guildmates and other specs may come later through spec modules; not targeted in v1.

## What v1 is

A static page on GitHub Pages. Arnau drops a `WoWCombatLog*.txt` (Advanced Combat Logging on)
onto it, picks his rogue from the detected players, and gets a night summary (each finding with
how many pulls it appeared in and a per-pull trend) followed by one card per pull with FIX /
WATCH / INFO findings and the metrics behind them. The log never leaves the browser.

## Success

- v1 numbers match the corrected oracle on the fixture log (±0.5 for percentages and seconds,
  exact for counts).
- Over weekly logs, the count of at least one FIX finding drops — the tool is telling him
  something he acts on.

## Scope

- Deep Sub Rogue only; every encounter in the file, wipes included.
- The 11 metrics in HANDOFF.md §5, with the oracle gaps fixed first.
- Findings in three tiers from one rules config that names its guide sources.
- Caveats from HANDOFF.md §7 shown in the UI next to the numbers they qualify.
- Per-boss avoidable-ability lists, with a panel that lists unclassified abilities.

## Non-goals

- Cross-night history: M4, not v1.
- Per-pull cast timeline: M5.
- Other specs or classes: a later spec module, after v1.
- Everything in HANDOFF.md §9 (WCL import, live analysis, sims, healer/tank, parses).

## Product decisions

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| P1 | v1 output = night summary + per-pull cards | Cards only; cards + timeline in v1 | Summary answers "is my fix working" at a glance; timeline can follow | Yes |
| P2 | Severity tiers FIX / WATCH / INFO with thresholds in the rules config (see ROADMAP D7) | Two tiers | WATCH separates near-misses from real mistakes | Yes |
| P3 | Player picked from auto-detected rogues (cast Death Mark or Garrote), last choice remembered | Typed name | No typos; works for guildmates' logs | Yes |
| P4 | History stores metrics and recomputes findings with the current rules | Store findings | Threshold tuning applies to old nights; no stale verdicts | **No** once data is stored — changing it needs a migration |
| P5 | Boss ability lists live in a repo file, filled through a discovery panel | Tagging in the UI | Shared with anyone using the site; reviewed in git | Yes |

## Assumptions to validate

| Assumption | How it is tested | Milestone |
|---|---|---|
| Rebuilt state (combo points, alive segments, Death Mark readiness) is right | CP self-check: rebuilt CP equals CP spent at every finisher on the fixture | M1 |
| Browser streaming parse of a 40 MB log fits the budget | Node benchmark ≤3 s; browser ≤5 s with progress | M2 |
| Findings change play | FIX counts across ≥3 weekly logs | after M3 |

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| Is the "addons cannot read the combat log" claim true? (Only affects positioning, not the build) | user | none |

## Changes

- 2026-12-15: Created from HANDOFF.md and the grill-me interview.
