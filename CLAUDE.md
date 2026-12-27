# forever-log-review

Browser app that reviews Deep Sub Rogue, Enhancement Shaman and Beast Mastery Hunter combat logs from
WoW Forever, locally.
Product decisions: [docs/BRIEF.md](docs/BRIEF.md).
Milestones and project decisions (D1–D14): [docs/plans/ROADMAP.md](docs/plans/ROADMAP.md).
Domain facts (game rules, log format, metric definitions, caveats): [docs/HANDOFF.md](docs/HANDOFF.md).

## Commands

- `npm test` — Vitest. Keep `--root .` in the script: Vitest on Windows breaks when the
  cwd's drive letter is lowercase.
- `npm run typecheck` — `tsc -b`.
- `npm run lint` — ESLint flat config with typescript-eslint.
- `npm run build` — typecheck + Vite build to `dist/`.
- `npm run oracle` — compares the TS core with the Python oracle on `fixtures/`. Local only,
  never in CI. Unimplemented keys are reported, not failed; `npm run oracle -- --strict`
  fails on them too. Also regenerates and compares each `<name>.oracle.json`: those directly in
  `test-logs/` as Deep Sub, those in `test-logs/enhancement/` as Enhancement, those in
  `test-logs/beast-mastery/` as Beast Mastery. `FIXTURE`, `PLAYER` and `SPEC` (`deep-sub`, `enhancement` or
  `beast-mastery`) pick another fixture run.
- `npm run test-logs` — regenerates `test-logs/` from `scripts/make-test-logs.ts` and converts
  each WoWSims log in `test-logs/sim/`: Deep Sub's to `test-logs/sim-deep-sub.txt`, Enhancement's
  to `test-logs/enhancement/`, Beast Mastery's to `test-logs/beast-mastery/`; then run
  `npm run oracle` to refresh their `.oracle.json`, which are committed and compared in CI.
- `npm run bench` — times read, parse, detect players and report on the fixture; local only,
  fixture needed; fails if the median of 3 runs exceeds 3000 ms (roadmap D10).
- `npm run survey -- <file or folder>...` — lists every raid encounter's units, spell IDs, debuffs,
  interrupts and immunities into `docs/research/encounter-survey.md`, without player names; local
  only, defaults to `fixtures/`.
- `npm run icons` — downloads the game icon of every spell the rules files name into `src/icons/`
  and rewrites `src/icons.json`; run it after adding a spell or tagging a boss ability, and commit
  the result. Sends spell IDs only. Behind a proxy, set `NODE_USE_ENV_PROXY=1`.
- `npm run wcl -- rankings <encounterId> [pages]` or `-- kill <code> <fightID> <player>` — reads Warcraft Logs (WCL)
  into `fixtures/wcl/`, and from there the next time (`--fresh` refetches). The three `wcl` scripts are local only:
  they need the script client's credentials in `.env.local`.
- `npm run wcl-check` — compares one spec's metrics of one night between WCL and its combat log; needs `WCL_REPORT`.
  `FIXTURE` is that night's log, by default the 14 December one. `PLAYER` is the log's name of who to compare: by default the oracle's player for Deep Sub, required for the others.
- `npm run wcl-gaps -- <log> <player> <pull>` — compares one pull with its best similar kills.
- The three `wcl` scripts take `SPEC`: `deep-sub` (default), `enhancement` or `beast-mastery`.
- `npm run dev` — Vite dev server. The WCL login needs `VITE_WCL_CLIENT_ID`, the browser client's ID, in `.env.local`;
  the live build takes it from the repository variable `WCL_CLIENT_ID`. Never commit it.

Python runs as `python` on this PC (`python3` is a Store stub); set `$PYTHON` to override.
CI (`.github/workflows/`) runs typecheck, lint, test and build on every push and PR, and
deploys `main` to GitHub Pages.

## Layout

- `src/core/` — pure TS core, runs in Node: parsing, and in `shared.ts` the metrics every spec shares.
- `src/` — Preact UI. `worker.ts` reads the log and owns the Facts (plan 004 D4);
  `summary.ts` and `card.ts` shape the night summary and pull card for `night.tsx` and
  `pull.tsx`; `rules.ts` bundles the rules files for the browser; `history.ts` holds the pure
  history records, nights, comparison and export; `review.ts` builds the worker's review of a file and
  slices it into nights (plan 009 D5); `db.ts` is the IndexedDB wrapper;
  `timeline.ts` shapes the pull card's timeline from the spec's stored primitives; `icon.tsx` holds
  the spell icon and tier badge every view shares, with the icons inlined into the bundle.
- `src/wcl/` — the player comparison (plan 015): `api.ts` the WCL queries, `auth.ts` the PKCE login, `pick.ts` the
  similar kills, `facts.ts` WCL events to Facts, `compare.ts` the rows and notes, `session.ts` the comparisons of the open tab.
  A spec gets the card once its `rules.json` has `compare` (plan 016).
- `src/similar.tsx` — the pull card's "Best similar kills" card. `src/privacy.tsx` — the `#privacy` page.
- `src/icons/`, `src/icons.json` — Blizzard's icons, and spell name → icon file. A rule's `icon` in
  `rules.json` is a name in `icons.json`; a name with no icon shows the question mark.
- `src/specs/` — what shared code knows of a spec: `spec.ts` holds the `Spec` type (plan 012 D4),
  `index.ts` the registry by ID, `score.ts` the score formula against the sim baseline (plan 008 D3).
  `shared-findings.ts` and `shared-articles.ts` hold the findings, and their card articles, that any
  spec can list.
- `src/specs/deep-sub/` — the Deep Sub spec, and the pattern for the next one. `index.ts` exports its
  `SpecModule`: `rules.json`, its own pull keys (`report.ts`), stored timeline, findings, score items, and
  the content of its card and timeline (`card.ts`, `timeline-view.ts`).
- `src/specs/enhancement/` — the Enhancement spec, in the same files, plus its mana and totem metrics
  (`mana.ts`, `totems.ts`).
- `src/specs/beast-mastery/` — the Beast Mastery Hunter spec, in the same files, plus its own metrics
  (`casts.ts`, `cooldowns.ts`, `gaps.ts`, `pet.ts`, `support.ts`).
- `rules/classes/` — one JSON per class: the talent node range of each tree, which tells a pull's build
  (plan 013 D2); read by the oracle too.
- `rules/encounters/` — one JSON per raid: each boss's ability tags, boss units and adds; read by the oracle too.
- `scripts/` — Node scripts run directly by Node (the oracle runner); `convert-sim.ts` turns a
  WoWSims log into combat-log lines (roadmap D13).
- `oracle/` — the Python oracle. `reference_metrics.py` is its only command and registers the specs;
  `oracle/shared.py` computes the shared metrics, `oracle/specs/` has one module per spec.
- `test-logs/` — synthetic logs: Deep Sub's at the top, Enhancement's in `enhancement/`, Beast Mastery's in
  `beast-mastery/`, logs that must fail in `errors/`, and the WoWSims exports in `sim/`.
- `test-logs/golden/` — every test log's rendered pages and stored records, compared byte for byte by
  `scripts/golden.test.tsx`, in the same subfolders per spec. Update them only for an intended visible change; otherwise fix the code.
- `fixtures/` — private combat logs, gitignored.
- `docs/` — brief, research, plans.

## Rules

- `fixtures/` is never committed; real player names never appear in tests (D1, D2).
  Before every commit, `git ls-files fixtures` prints nothing.
- The oracle is the source of truth; a disagreement is fixed in Python first (D3).
- `src/core/` imports nothing from the UI and touches no DOM (D4).
- Relative imports end in `.ts`; erasable syntax only (D11).
- No network calls carrying log data, no analytics (D12). A change to what is sent or kept changes `src/privacy.tsx` too.
- Nothing WCL answers is saved, exported or committed: comparisons live in memory only (plan 015 D6). Only the login
  is kept, in `localStorage`.
- Spec rules and thresholds live only in the spec's rules config (D5, D7).
- Code outside a spec's folder receives a `Spec` and never names a spec's spells or resources
  (plan 012 D3, D4). Exceptions: the history migration, the picker's
  "no reviewed spec" message, and in `scripts/` the log makers, `rules.ts`, `oracle.ts` and `timeline-check.ts`.
- A change to the top-level keys of `Pull`, to the `Timeline` shape or to the fields of `PullRecord`
  bumps `HISTORY_SCHEMA` in `src/history.ts` and adds a migration (plan 006 D3, plan 007 D3,
  plan 010 D2, plan 011 D12).
- Remote git work targets github.com (`GH_HOST=github.com`), never the work GHE host.

## Plans

Plans live in `docs/plans/<NNN>-<slug>/`: `plan.md`, `log.md`, `tasks/T##-*.md`.
To plan, or to implement, verify or close a task, use the `grill-me` skill.
Without it: read `plan.md` and the one task file, then the parts of its Context
files it names; not `log.md`. After building, run the `task-verifier` subagent
with only the task path and the commit you started from (and the model, if the
task has `verifier: <model>`). Record the verdict in the task. Superseded text
goes to `log.md`, never struck through in the body.
