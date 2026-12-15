# 005 Terse copy — the summary and pull card show numbers, not explanations

Links: [ROADMAP.md](../../ROADMAP.md) · [BRIEF.md](../../../BRIEF.md) · [HANDOFF.md](../../../HANDOFF.md) ·
M3: [004](../004-m3-review-ui/plan.md)

## Goal and done means

Arnau finds the M3 UI too wordy and asked for this before M4. Done means:

- The night summary and the pull card have no KPI sub-lines, no rule lines under finding labels,
  no explanatory notes on findings and no hint lines.
- A finding shows its title and its evidence (numbers, lists, tables) only.
- The only caveat left in the UI is "≤" in front of every "possible" cast count.
- HANDOFF §7 and BRIEF say the caveats live in HANDOFF, not in the UI.
- Typecheck, lint, test and build are green.

## Non-goals

- The drop zone, the picker and the error screens in `src/app.tsx`. They are how-to copy for
  guildmates (plan 004 D11).
- Layout, colours, or what numbers are shown. This plan only cuts text.
- The oracle, the core, findings and `rules.json`. No number changes.

## Current state

- `src/summary.ts` builds the night summary:
  - `Kpi.sub` holds the KPI sub-lines.
  - `views[kind].sub` holds the rule line under each finding label (`FindingRow.sub`).
  - `chartNote`, `uptimeNote`, the intro `sub` (ending "Advanced Combat Logging on") and three
    `footer` lines hold the rest of the copy.
- `src/night.tsx` renders them, plus the hard-coded hints `legend`, `tierNote`, "FIX · WATCH ·
  INFO kinds per pull…" and the unclassified hint "Creature spells that hit the raid…".
- `src/card.ts` builds the pull card:
  - `CardKpi.sub` holds the KPI sub-lines.
  - `Article.notes` and `DeathEvidence.note` hold the caveat notes; article bodies mix evidence
    with explanation.
  - `passedLines` writes one sentence per passed rule; `cpCheck`, `uptimeNote` and `aliveNote`
    hold the rest of the copy.
- `src/pull.tsx` renders them, plus the M5 timeline placeholder.
- `src/styles.css` has `.kpi-sub` and `.label-sub`.
- There are no tests on `summary.ts` or `card.ts` (plan 004 D10). UI is checked by eye.

## Constraints

| Constraint | Consequence |
|---|---|
| UI copy names thresholds from the rules, never hard-coded numbers (plan 004) | Cutting a threshold line is fine; no line may type a number instead |
| Lean tests, no DOM tests (plan 004 D10) | Verification is typecheck/lint/test/build, greps, and Arnau's eye |

## Decisions

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | Cut aggressively: findings show title + evidence only. KPI subs, rule lines, notes, hints, the chart note, the footer and the card's M5 timeline placeholder go. The passed list shows only the rule labels from `rules.json` | Shortening each line to its essentials; cutting only the KPI subs; keeping the M5 placeholder (plan 004 non-goals) | Arnau's call: the numbers carry the review | Yes |
| D2 | Drop the HANDOFF §7 caveats from the UI. Keep only "≤" on possible cast counts, so the upper bound stays visible. HANDOFF §7 and BRIEF are rewritten to say the caveats live in HANDOFF | Keeping each caveat as a one-liner; a caveat footer | Arnau's call; "≤" says "upper bound" in one character | Yes |
| D3 | The tier legend (FIX "mistake to fix", WATCH "near-miss", INFO "context, not a mistake") stays | Chips with no legend | It is the only place a guildmate learns what a tier means | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Cut the summary and card copy](tasks/T01-cut-copy.md) | M | done | — | yes |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| A guildmate misreads a number now that its explanation is gone | A question from a guildmate that the old copy answered | Add a `title` tooltip on that number, not a line of text |

## Open questions

None.

## Found while working

## Changes

- 2026-12-15: Plan created after Arnau asked for terser copy before M4. The M5 placeholder,
  kept by plan 004's non-goals, goes too (D1).
- 2026-12-15: T01 done; plan moved to `implemented/`.
