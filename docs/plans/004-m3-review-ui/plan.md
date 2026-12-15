# 004 M3 Review UI — drop a log on the live site and read a tiered review of the night

Links: [ROADMAP.md](../ROADMAP.md) (M3) · [BRIEF.md](../../BRIEF.md) · [HANDOFF.md](../../HANDOFF.md) ·
M2: [003](../implemented/003-m2-core-parity/plan.md)

Design reference: [reference/design-night-summary.html](reference/design-night-summary.html) and
[reference/design-pull-card.html](reference/design-pull-card.html). Both are copied from the
claude.ai Design canvas "Forever Log Review — v1 review UI design" on 2026-12-15. They are static
mockups (inline styles and literal fixture numbers), to be read as markup, not run. Their Death Mark
numbers predate D3: they use "≥4 CP at ready".

## Goal and done means

Arnau opens the live Pages site, drops the fixture log, and picks Karg. Done means:

- Within 5 s (the page shows the elapsed time) he gets one summary section per boss and a card per
  pull, laid out like the canvas.
- Every number comes from the oracle-checked report.
- Findings follow roadmap D7 with the Death Mark rule from D3 below.
- The HANDOFF §7 caveats sit next to the numbers they qualify.
- Each boss section has an unclassified-abilities panel. It is empty on the fixture: every
  creature spell that hits a raid member there is already in `barrow-deeps.json`.
- `npm run oracle -- --strict` passes, including the new keys, and typecheck, lint, test and
  build are green in CI.

## Non-goals

- Cross-night history, IndexedDB and export: M4.
- Cast timeline and Death Mark ready windows: M5. The card keeps the canvas's placeholder for it.
- Tuning D7 thresholds. That is a `rules.json` edit after 2–3 real nights, not a plan task.
- Component or DOM tests, and new test dependencies (D10).
- Phone-specific polish beyond the canvas's fluid layout. Other specs.

## Current state

- **Core and report:**
  - The core is `createParser().push/finish → Facts`, then `detectRogues(facts, spells)` /
    `findPlayer`, then `buildReport(facts, guid, rules)` in `src/specs/deep-sub/report.ts`.
  - The report has exactly the oracle's shape (plan 003 D4). Per pull it holds `alive_s`,
    `died_at_s` and `deaths`, but no segment times and no encounter ID.
  - `death_mark_waits` entries hold `wait_s`, `cp_when_ready`, `rupture_while_ready` and
    `casts_while_ready`.
- **Rules:**
  - `src/specs/deep-sub/rules.json` holds Deep Sub constants and guide sources, but no
    findings or thresholds.
  - `rules/encounters/barrow-deeps.json` tags Chillhowl's 7 abilities.
  - `scripts/rules.ts` loads both files in Node (plan 003 D7: the core does no I/O).
- **UI:** `src/app.tsx` is the M0 stub, a heading plus a version · commit footer. There is no
  Worker and no routing.
- **Benchmark:** `npm run bench` median is 880 ms on the fixture (budget 3000 ms).
- **Fixture facts used below:**
  - 35 Death Mark waits of ≥3 s started at <4 CP. They are not flagged today, and some run to
    25 s.
  - Wasted CP and Shank lateness >2 s fire in all 14 pulls.
  - Pulls 1 and 9 end in deaths to Rime Slam (tagged `tank`), after the tanks died.
- **Design canvas:** it covers the night summary and one pull card. It has no drop zone,
  progress, picker list, error screens, unclassified panel or multi-boss layout.

## Constraints

| Constraint | Consequence |
|---|---|
| Fixture is private and local (roadmap D2) | Fixture checks run on Arnau's PC only; CI sees `test-logs/` |
| Oracle is truth (roadmap D3) | New report keys go into `reference_metrics.py` first, then TS, then the gate |
| No real names in committed files (CLAUDE.md) | Tests and synthetic logs use `Test*` names; screenshots of the fixture are not committed |
| No network calls carrying log data (roadmap D12) | The log is read in a Worker; nothing in `src/` calls `fetch`, `XMLHttpRequest` or `sendBeacon` |
| Node runs TS directly (roadmap D11) | Relative imports end in `.ts`; tests that read files live under `scripts/` (Node tsconfig) |
| Personal tool for now | Lean tests: logic gets Vitest tests; UI is checked by eye (D10) |

## Decisions

Roadmap D3, D4, D5, D7 (rewritten by D3 here), D9, D10 and D12 apply, as do plan 003 D1, D4 and D7.

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | Findings are a pure `buildFindings(report, rules)` in `src/specs/deep-sub/findings.ts`. Each finding is `{kind, tier, pull, count, value?}`, and the UI reads evidence details from the report. Kinds, tiers and thresholds live in a `findings` block in `rules.json`. The oracle stays metrics-only | Oracle also emits findings; findings computed from Facts | Every D7 rule is a function of report + rules; M4 recomputes findings from stored metrics (P4) | **No** after M4 stores reports |
| D2 | New oracle keys per pull: `encounter_id` (string, as in the log) and `alive_segments: [[start_s, end_s], …]` (relative to pull start, 1 decimal, the oracle's existing segments). Python first, then TS parity | Segments from Facts in TS only; dropping the alive bar | Card's alive bar and rez time are oracle-checked; boss grouping and rule lookups need a stable ID | Yes until M4 |
| D3 | New per-wait oracle key `ready_4cp_s`: seconds of the wait during which rebuilt CP was ≥4. The CP at `ready` is `cp_when_ready`, and each later CP point before the next Death Mark changes it. Death Mark wait findings use it: FIX if ≥3 s, WATCH if 1.5–3 s | D7's "wait ≥3 s with ≥4 CP at ready"; a WATCH for waits that started at <4 CP | CP at the ready moment misses waits that crossed 4 CP later (fixture: 25.1 s at 1 CP) | Yes (thresholds in config) |
| D4 | The Worker owns the file and the Facts. It posts plain JSON: progress (bytes), rogues, then per pick `{report, findings, unclassified, ms}`, or a typed error. Picking another rogue reuses the Facts | UI thread holds Facts; re-reading the file per pick | Keeps the UI responsive; Facts are large; plan 003 D1 already parses once for every unit | Yes |
| D5 | The per-pull tally counts finding kinds that fired. D7 thresholds otherwise ship as written | Counting occurrences; tuning first | Tuning is a config edit after real nights | Yes |
| D6 | A hit on the player from a `tank`-tagged ability is a FIX while a tank is alive, and no finding once every tank is dead. If no tank can be identified, it is a FIX. A `tank` ability is one aimed at the boss's current target; a cleave or frontal is tagged `avoidable`. The log has no role field, so tanks are inferred: the other raid members hit by a `tank` ability before the first of them dies. The oracle reports each hit with `tank_alive` (T08) | No finding for any `tank` death; INFO or WATCH | A tank hit while a tank lives means aggro was pulled or the player stood in the wrong place. The fixture's tank deaths came after the tanks died, which is not a mistake | Yes |
| D7 | The night summary is one section per boss (grouped by `encounter_id`, in pull order): KPI tiles, FIX/WATCH/INFO tables, pulls table and unclassified panel. The trend column compares the first and second halves of that boss's pulls (shows "—" below 2 pulls) | One grouped summary; a boss filter | Bosses differ; habits compare within a boss | Yes |
| D8 | Unclassified abilities are computed from Facts in `src/core/unclassified.ts`, with no oracle key. A hit is a creature `SPELL_DAMAGE`/`SPELL_PERIODIC_DAMAGE` on a pull's raid member whose spell ID is not in that encounter's rules. Each comes with a paste-ready JSON line tagged `unavoidable` | Oracle key; UI tagging | A discovery aid, not a metric; `unavoidable` makes no finding fire until Arnau re-tags it | Yes |
| D9 | Fonts load from Google Fonts (Inter, Space Grotesk, JetBrains Mono), as in the canvas | Self-hosted fonts; system stack | The request carries no log data (roadmap D12 holds) | Yes |
| D10 | Tests stay lean, with no new dependencies. Vitest covers the new oracle keys (via `test-logs/`), `buildFindings` and unclassified detection. UI tasks are checked by Arnau | happy-dom + testing-library | Personal tool; layout will still move | Yes |
| D11 | Screens the canvas lacks are built in its visual language: colours, type, chips, cards. The advanced-logging-off error names the header line and gives the steps to enable it | A design pass first; a bare error | Saves a round trip; guildmates need the how-to | Yes |

Routing and storage (incidental):
- Routes are hash routes: empty = summary, `#pull-<n>` = that pull's card, so the back button
  works.
- The last-picked player name is kept in `localStorage`, under the key `flr.player` (P3).
- A pull with zero alive time shows no rates and no rate-based findings (plan 003 Found while
  working).

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Oracle keys: encounter_id, alive_segments, ready_4cp_s](tasks/T01-oracle-keys.md) | M | agent-verified | — | yes |
| T08 | [Oracle key: tank_hits](tasks/T08-tank-hits.md) | M | done | T01 | yes |
| T02 | [Findings rules and buildFindings](tasks/T02-findings.md) | M | done | T01, T08 | no |
| T03 | [Unclassified abilities](tasks/T03-unclassified.md) | S | done | — | no |
| T04 | [Worker, drop zone, picker and errors](tasks/T04-worker-shell.md) | M | done | T02, T03 | yes |
| T05 | [Night summary per boss](tasks/T05-night-summary.md) | M | done | T04 | yes |
| T06 | [Pull card](tasks/T06-pull-card.md) | M | agent-verified | T05 | yes |
| T07 | [Live-site close-out](tasks/T07-close-out.md) | S | todo | T06 | yes |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

T08 was added after T01 and runs before T02. T05 and T06 both edit `src/app.tsx` and the shared stylesheet; run them in order. T03 can run any time
before T04.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- After any task touching the oracle or report: `npm run test-logs && npm run oracle -- --strict`
  exits 0 and leaves `git status --short test-logs` empty after committing.
- `src/core/` and `src/specs/` import nothing from the UI or the DOM (roadmap D4).
- No threshold, tier or spell name for a finding is written in TS; all of them come from `rules.json`.
- `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` prints no hits (roadmap D12).
- UI copy names thresholds from the rules, never hard-coded numbers.

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| Browser parse slower than Node | T04 elapsed time on the fixture >5 s | Profile in DevTools; check chunk size and transfer of results before touching the core |
| Posting the report and findings back is slow (structured clone) | Elapsed time dominated by the review message | Post only the picked player's report; never post Facts |
| `ready_4cp_s` disagrees between Python and TS on tie-ordered CP points | Gate mismatch on that key only | Follow the oracle's order (D3: start from `cp_when_ready`, then points in log order); fix Python first if it is the one that's wrong |
| Tank inference misses or invents tanks (a tank who taunts only after the first tank dies is missed; an off-target hit counts as a tank) | A `tank-hit-while-tank-alive` finding Arnau disagrees with on WCL | Inspect that pull's `tank_hits`; refine the rule in Python first |
| A real night has a boss with no encounter rules | Unclassified panel lists every creature spell | Expected; Arnau pastes the snippet into a new `rules/encounters/*.json` |

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| Which Barrow Deeps bosses' abilities count as avoidable beyond Chillhowl? (The panel lists unknowns; tagging follows real nights) | user | after M3 |

## Found while working

- `death_mark_ready_cp` sits at the top level of `rules.json`, not in the `findings` block T02 adds: it defines a metric, not a finding threshold (T01, won't fix).
- The D12 grep `grep -rnE "fetch\(|XMLHttpRequest|sendBeacon" src` (cross-cutting checklist, T04 criterion 2) fails with `Unmatched ( or \(` under Git Bash's GNU grep 3.0; `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src` works everywhere (T04, fixed in the checklist and T05).
- The KPI sub-line "with Rupture cast meanwhile" in `src/summary.ts` types the name "Rupture". `rupture_while_ready` bakes it into the oracle key too, so the rules have no name to read (T05, won't fix).
- T06 criterion 2's threshold grep covers `src/*.tsx` and `src/summary.ts` but not `src/card.ts`, where the pull card's copy lives. It was checked by hand and is clean (T06, won't fix).

## Changes

- 2026-12-15: Plan created from the grill-me interview, using the Design canvas as the UI reference.
- 2026-12-15: D6 was "No finding for a death to a `tank`-tagged ability", because the fixture's
  tank deaths came after the tanks died. That holds only when no tank is alive: a tank hit while
  one lives means the player pulled aggro. D6 now makes such hits a FIX. T08 adds the oracle key
  `tank_hits` before T02.
- 2026-12-15: The D12 grep in the checklist and T05 was `grep -rnE "fetch\(|XMLHttpRequest|sendBeacon" src`, which fails under Git Bash's
  GNU grep 3.0. Now `grep -rnE 'fetch[(]|XMLHttpRequest|sendBeacon' src`.
