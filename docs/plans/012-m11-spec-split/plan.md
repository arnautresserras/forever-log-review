# 012 Spec split — a second spec becomes a new folder

Links: [ROADMAP](../ROADMAP.md) M11 · next: M12 Enhancement Shaman

## Goal and done means

- A spec is one Python module in `oracle/specs/` and one folder in `src/specs/`, each registered in one place.
- Deep Sub's oracle JSON, stored records and rendered pages are byte-identical to commit `747e4c7`.
- Outside `src/specs/`, no code computes or words anything about Death Mark, poisons, energy or combo points,
  except the history migration.

## Non-goals

- Any visible change (Arnau).
- A spec-free review for any raider, here and in M12 (proposed, confirmed by Arnau).
- Enhancement code, build detection from talents, the `spec` field on stored pulls: M12 (Arnau).

## Current state

- `oracle/reference_metrics.py` is one 321-line script: a single event loop computes shared and Deep Sub metrics.
- `src/specs/deep-sub/` holds both shared metrics (deaths, damage, tank hits) and Deep Sub ones.
- `src/summary.ts`, `card.ts`, `timeline.ts`, `pull.tsx` and `history.ts` import Deep Sub types and word its findings.
- At `747e4c7`: 284 tests, typecheck and lint pass; `npm run oracle -- --strict` has 0 mismatches.

## Constraints

- `fixtures/` exists only on Arnau's PC: every task runs there, not in a cloud session.
- The oracle runs as `python -I`, which leaves the script's folder off `sys.path`: a sibling import fails
  unless the entry script inserts its own folder first (tested).
- `test-logs/sim/enhancement-baseline.csv` is M12's input and the converter can't read it yet: don't run
  `npm run test-logs` in this plan.

## Decisions

| # | Decision | Why, instead of | Reversible? |
|---|---|---|---|
| D1 | `reference_metrics.py` stays the only command; it loads `oracle/shared.py` and one module per spec | Shared metrics defined once; not one oracle per spec | Yes |
| D2 | A pull stays one flat object, shared keys plus spec keys; `HISTORY_SCHEMA` stays 5 | Oracle JSON and stored history don't move; not nested spec keys | **No** once a second spec stores pulls: a migration |
| D3 | Shared metrics live in `src/core/`, take the rules they need as arguments, and import nothing from `src/specs/` | Roadmap D4, D5; not a `specs/shared` folder | Yes |
| D4 | Each spec exports one `Spec` object: rules, report, timelines, findings, score, summary and card content. Shared code receives it as an argument | The UI draws what it is given; not `if spec` checks | Partly: M12 builds on its shape |
| D5 | Golden files of rendered HTML and stored records guard every task | The oracle doesn't check what the UI shows; not view-model snapshots, whose shape T05 changes | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [Golden pages and records](tasks/T01-golden.md) | S | done | — | no |
| T02 | [Split the oracle](tasks/T02-oracle-split.md) | M | done | T01 | no |
| T03 | [Shared metrics into the core](tasks/T03-core-metrics.md) | M | done | T01 | no |
| T04 | [Spec object, findings, score and summary](tasks/T04-spec-summary.md) | M | done | T03 | no |
| T05 | [Generic card and timeline](tasks/T05-card-timeline.md) | M | agent-verified | T04 | human |
| T06 | [App, worker and scripts through the registry](tasks/T06-wiring.md) | S | agent-verified | T05 | human |
| T07 | [Close-out](tasks/T07-close-out.md) | S | todo | T02, T06 | live |

## Cross-cutting checklist

- A golden file never changes after T01. A diff means the task changed behaviour: fix the code, never run `vitest -u`.
- `git ls-files fixtures` prints nothing before every commit.

## Risks to watch

- A golden diff in the last digit of a number: a sum was reordered. Keep the original order of additions.
