# 010 Night overview — a multi-boss night reads at a glance, and every page has a way back

Links: [CLAUDE.md](../../../../CLAUDE.md) · [ROADMAP.md](../../ROADMAP.md) · parent: [009 merged logs](../009-merged-logs/plan.md)

## Goal and done means

On Arnau's merged raid log (`fixtures/merged-raid.txt`), the reviewed night is titled
"The Barrow Deeps". Below the left-out note, an overview table lists its 4 bosses, and all boss
sections below it start folded. Clicking a boss row unfolds that boss and scrolls to it. Opening a
pull card and going back with "← Night summary" reopens that boss and scrolls to it. On History,
the header nav goes back to Review, and a night's date opens that stored night.

## Non-goals

- The left-out note stays as it is. (Arnau)
- Died, alive %, Death Mark waits and raid rank are not overview columns; they stay in the
  unfolded section's KPI strip. (Arnau)
- The browser tab title stays "Forever Log Review · 21 Dec 2026". (proposed, confirmed by Arnau)

## Current state

- `buildSummary` ([src/summary.ts](../../../../src/summary.ts)) titles a night with every boss name,
  then the instance name from `encounterSource` ([src/rules.ts](../../../../src/rules.ts)). The
  instance name comes only from `rules/encounters/*.json`, and `barrow-deeps.json` lists only
  Chillhowl. Arnau's raid nights hold 4 Barrow Deeps bosses (Amethrax 3484, Elder Tangleclaw 3486,
  Khalith the Dreadspinner 3489, Chillhowl 3491), so three of them get no instance name.
- The log names every zone: `ZONE_CHANGE,3052,"The Barrow Deeps",243`. The parser
  ([src/core/parse.ts](../../../../src/core/parse.ts)) drops these lines. `Encounter.instance` holds
  the id from `ENCOUNTER_START` only.
- `Night` ([src/night.tsx](../../../../src/night.tsx)) renders every `BossSection` fully expanded:
  KPIs, score, chart, tier tables, pulls and unclassified. Bosses are separated only by an `h2`.
- The "Which night?" buttons (`app.tsx`, from `reviewNights` in
  [src/review.ts](../../../../src/review.ts)) and the drop page's Nights table both list boss names.
- On `#history` with no log open, the header shows only a History link. The brand is plain text,
  and every other card is hidden, so only the browser's back button leaves the page. A stored night
  (`#night-YYYY-MM-DD`) has the same problem. The History grid
  ([src/history-view.tsx](../../../../src/history-view.tsx)) has no links.
- A pull card replaces `Night` in the tree, so any fold state kept inside `Night` is lost on
  "← Night summary". The `hashchange` handler scrolls to the top.
- `HISTORY_SCHEMA` is 3. `PullRecord` has no instance name.

## Constraints

| Constraint | Consequence |
|---|---|
| Stored nights are re-read under current code (roadmap D8) | A new record field needs a schema bump and a migration. v3 export files must still import |
| The oracle is the source of truth for metrics (roadmap D3) | The zone name is a label, not a metric, so it stays out of `Pull` and the oracle (D1) |
| `test-logs/*.oracle.json` are committed and compared | Adding `ZONE_CHANGE` lines to a test log must leave its `.oracle.json` unchanged |

## Decisions

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | The core parses `ZONE_CHANGE,<id>,"<name>",…`. `Encounter.zone` is the name of the latest zone change before its `ENCOUNTER_START` whose id equals the encounter's instance id, else `undefined`. It is not a `Pull` key, and the oracle is unchanged | A `Pull` key (oracle first, per D3); names from the rules files only | Names every instance, tagged or not, without touching metrics | Yes |
| D2 | `PullRecord` gains optional `zone`. `HISTORY_SCHEMA` 3 → 4: `migrate` lifts v3 records to 4 without a zone. v3 files still import, and a re-dropped log re-saves its nights with the name | Storing it on `Pull` | Stored nights keep the name they were saved with | Partly: once v4 records exist, removing the field needs another migration |
| D3 | The night is named by `nightName` in `summary.ts`. Each pull's name is its saved/log zone, else the rules-file instance name. The distinct names in pull order are joined as "A and B". With no name at all, the night is "Raid night". The summary title, the "Which night?" buttons and the Nights table all use it | Boss list; naming logic per view | Arnau's choice; one rule for every view | Yes |
| D4 | Every night, single-boss included, shows an overview table, then the boss sections, all folded. Columns: Boss · Pulls · Kills · Night score + Δ · FIX, WATCH and INFO as findings fired of that tier's total (e.g. 3/7). Rows keep today's boss order | Fold headers with numbers; KPI tiles kept visible | Arnau's choice | Yes |
| D5 | Several bosses can be open at once. Clicking a row unfolds that boss and scrolls to it, and clicking an open boss's header folds it. Returning from a pull card reopens that pull's boss and scrolls to it. Fold state resets on another night or a reload | Accordion; reset on return | Arnau's choice (row and header clicks are assumptions he confirmed) | Yes |
| D6 | Fold state lives in `App`: a set of open encounter ids plus the boss to scroll to. It is not in the URL | A per-boss hash such as `#boss-3491` | No route change; the pull card's boss is known when the card opens | Yes |
| D7 | Overview rows are shaped in `summary.ts` and unit tested; `night.tsx` only renders them | Computing them in the component | Keeps the view dumb, as the rest of the summary | Yes |
| D8 | The header gets a nav with "Review" (`#`) and "History" (`#history`). History is marked current on `#history`, Review everywhere else. The brand links to `#`. It shows when a log is open or history exists, as the History link does today. With no log open, Review is the drop page with the Nights list | A brand-only home link; a "← Back" link | Arnau's choice | Yes |
| D9 | In the History grid, each night's date header links to `#night-YYYY-MM-DD` | No links | Arnau's choice | Yes |
| D10 | No design mock. An unfolded boss sits in a framed box under its own header. Arnau checks it in the browser | A mock first | As plan 009 D8 | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Zone name from the log, saved with each pull](tasks/T01-zone-name.md) | M | done | — | no |
| T02 | [Name nights by instance](tasks/T02-night-name.md) | S | done | T01 | yes |
| T03 | [Overview table and folded bosses](tasks/T03-overview-folds.md) | M | done | T02 | yes |
| T04 | [Header nav and History date links](tasks/T04-nav.md) | S | done | — | yes |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).
- `src/core/` imports nothing outside `src/core/` (roadmap D4).
- `git diff <base> -- package.json package-lock.json` shows no dependency change.
- Only T01 changes `HISTORY_SCHEMA` or the `PullRecord` shape.
- `npm run typecheck`, `npm run lint` and `npm test` exit 0 after every task.

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| A log started inside the raid has no `ZONE_CHANGE` before the first pull | A real night reviewed after T02 is titled by the rules name or "Raid night" | D3 already falls back. If this is common, ask Arnau whether to use a later zone change with the same id |
| The History grid's guid differs from the remembered rogue that `#night-YYYY-MM-DD` reads | T04 human check: a date link shows the drop page instead of the night | Make the stored-night route read the same guid as History; log under Found while working |
| The `hashchange` scroll-to-top runs after the return-to-boss scroll | T03 human check: back from a pull card lands at the top | Scroll to the boss in an effect after render, not in the hash handler |

## Open questions

None open.

## Found while working

- Both raid pulls of `merged.txt` share one zone, so the `nightReview` test of `zones` would not
  catch a wrong slice index. (T01, won't fix)

## Changes

- 2026-12-21: Plan created from the grill-me interview.
- 2026-12-21 (T01): T01's parser text said `zone` is "the current zone's name when its id equals
  `f[5]`", and its parse test wanted "latest zone change has another id → `undefined`". That
  contradicted its own review test, where night B of `merged.txt` reads "The Barrow Deeps" through
  a later Winterspring change. Built and reworded as D1's other reading: the latest zone change
  *with the encounter's id*, kept across zone changes with other ids.
- 2026-12-21: Plan done; Arnau passed the human checks of T02, T03 and T04, and the folder moved to
  `implemented/`.
