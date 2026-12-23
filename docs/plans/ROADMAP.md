# Forever Log Review — roadmap

Brief: [BRIEF.md](../BRIEF.md) · Research: [research/](../research/) · Domain reference: [HANDOFF.md](../HANDOFF.md)

Only the next milestone is planned in task detail. The rest are outlines,
expanded into their own plan folder when they are next.

## Riskiest assumption

The rebuilt state is right: combo points, alive segments and Death Mark readiness. The key
finding ("Death Mark ready for N s while you cast Rupture") depends on all three; if they are
wrong the review produces confident false findings.

- **Test:** CP self-check on the fixture — rebuilt CP equals the CP element of powerCost at
  every finisher. Today: 260/271 match, all 11 misses are the pull's first Rupture
  ([research](../research/fixture-and-oracle.md)).
- **Closes when:** the corrected oracle's per-pull `cp_check` reports 197/197 in-encounter
  finishers on the fixture (271/271 across the whole log), and Arnau has checked the changed
  `cp_when_ready` values against WCL; or every remaining miss has a named cause the rebuild
  cannot see.
- **If it fails:** CP-dependent findings (Death Mark waits gated on ≥4 CP) are shown as INFO
  with a caveat until the cause is fixed; M2 still proceeds on the other metrics.
- **Milestone:** M1.
- **Status: closed (2026-12-15).** The corrected oracle's `cp_check` reports 197/197
  in-encounter finishers with no misses. M1 changed no `cp_when_ready` value, and Arnau checked
  every changed value against WCL.

## Constraints

| Constraint | Consequence |
|---|---|
| The fixture log contains other players' names and must stay out of git | The full oracle gate runs only on Arnau's PC; CI runs unit tests on hand-written snippets with fake names |
| Free GitHub plan | Repo is public, so nothing private may ever be committed (fixtures/ gitignored from the first commit) |
| `python3` is a Store stub on this PC; Python runs as `python` | Scripts that call the oracle pick `python` on Windows, `python3` elsewhere, overridable by `PYTHON` |
| `gh` is logged in to a work GHE host and to github.com | Repo creation and pushes target github.com explicitly; never the work host |
| Logs are 30–40 MB / ~125k lines and can contain 15+ header lines | Parser streams line by line and accepts a header anywhere |
| Forever patches can change ability rules | All spec rules and thresholds live in one rules config per spec, naming its guide source |

## Project decisions

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | Public repo `github.com/arnautresserras/forever-log-review`, deployed to Pages by GitHub Actions | Private repo | Free Pages; no backend | Yes, but the Pages URL is what guildmates bookmark |
| D2 | Oracle gate is local: `npm run oracle` runs the Python oracle and the TS core in Node on `fixtures/` and compares (±0.5 for floats, exact for ints); fails loudly if the fixture is missing. CI runs unit tests on synthetic snippets | Anonymised or encrypted fixture in git | Keeps the "log out of git" decision without weakening it | Yes |
| D3 | `oracle/reference_metrics.py` is the single source of truth. A gap is fixed in Python first, the oracle regenerated, the changed numbers checked by Arnau; the app never knowingly diverges | Freezing oracle quirks; app as truth for new metrics | One reference that is always right beats two half-right ones | Yes |
| D4 | Pure TS core under `src/core/` (no DOM, runs in Node). The Web Worker and the UI import it; nothing in the core imports from them | Logic in UI or Worker code | The oracle gate and unit tests run the core headless | **No** — retrofitting purity means untangling every metric |
| D5 | Spec modules: core emits generic per-unit facts (casts, auras, resources, damage, deaths); each spec = `src/specs/<spec>/` with one rules config + checks. Deep Sub is the only module in v1 | Deep Sub hard-wired; a rule DSL | A second build is a new folder, without building generality now | Partly — the facts interface is shared by every spec |
| D6 | Preact + TypeScript + Vite + Vitest; ESLint (flat config, typescript-eslint); hand-rolled SVG for charts | Vanilla TS; Svelte/React + chart library | Small, enough state handling for picker/history; chart libs fit cast lanes poorly | Yes while the core stays pure (D4) |
| D7 | Severity in the Deep Sub rules config. FIX: Death Mark ready ≥3 s while at ≥4 CP (`ready_4cp_s`, plan 004 D3); Rupture cast while Death Mark ready; first Death Mark >6 s; death with avoidable damage in the 6 s before; energy-capped >5% of boss time; Garrote or Rupture uptime <90%; a cast below the sim's top rank (`low-rank`, plan 008 D7). WATCH: Death Mark ready 2–3 s while at ≥4 CP; Deadly drop `in_melee`; any wasted CP; mean Shank lateness >2 s; an avoidable ability that hit the player at least 2 times more than the raid median (`avoidable-hits`, plan 011 D10). INFO: possible casts; time on adds (`add-time`, plan 011 D5) | Two tiers | Agreed in interview; tuned in the config only; sim disagreements ruled by Arnau (D14, plan 008 T07) | Yes |
| D8 | History (M4) in IndexedDB stores per-pull metrics, from M5 rule-free timeline primitives (plan 007 D2), from M6 spell IDs per cast (`cast_ids`, plan 008 D7), and from M9 boss time and add time (history schema 5, plan 011 D12), not findings, drawn windows or scores; pull key = player GUID + encounter start timestamp; stored format carries a version number from the first write; JSON export/import | Multi-log drop; no history | Week-to-week comparison without keeping old logs | **No** after first release with history — format changes need migrations |
| D9 | Boss knowledge in `rules/encounters/<instance>.json`, keyed by encounter ID, or by name until a log shows the ID; `abilities` by spell ID with name and tag (`avoidable` / `tank` / `unavoidable`); `guide` tags by spell name with their source, until a log confirms the ID; `bosses` and `adds` name the boss units and the adds the raid kills as a team call (plan 011 D1, D3, D7); UI lists unclassified creature abilities with a paste-ready snippet | UI tagging in IndexedDB; hand-editing from WCL | Shared, reviewable, grows as progression goes | Yes |
| D10 | Performance budget for the fixture: core ≤3 s in a Node benchmark; ≤5 s in the browser with a progress bar; file read as a stream, never as one string | No budget | Python takes 2.3 s; a slower app gets skipped | Yes |
| D11 | Node runs the TS scripts and core directly (type stripping): relative imports use `.ts` extensions, `erasableSyntaxOnly` on | `tsx` / `ts-node` dependency | Zero extra dependency for the oracle runner | Yes |
| D12 | Nothing from a dropped log ever leaves the browser, and no analytics. The one network call allowed, from M8 on, is a fetch from Warcraft Logs that the user explicitly asks for; it sends only the query (a report code, or an encounter and spec), never log content | Telemetry; no network calls at all | Logs contain other players' names; M8 needs other rogues' data | **No** — a privacy promise once made |
| D13 | Sim logs (WoWSims) enter through a converter script in `scripts/` that writes combat-log lines; the oracle and the TS core read them unchanged | A second parser into Facts | Keeps one input path that the oracle checks (D3) | Partly — every spec's sim baselines depend on the converter |
| D14 | The sim is evidence for a spec's thresholds, not the definition of its rules. Each disagreement between sim and guide is reviewed by Arnau case by case and recorded in the rules config | Sim wins; guide wins | Sims are solid, but their rotation is one reading of the guides | Yes |

## Milestones

| ID | Milestone | Outcome | Status | Plan | Depends on |
|---|---|---|---|---|---|
| M0 | Foundation | Test/typecheck/lint/oracle commands work, CI green, page live on Pages showing its commit, CLAUDE.md in place | done | [001](implemented/001-m0-foundation/) | — |
| M1 | Oracle fixes | Corrected oracle covers all 11 metrics, per-pull CP self-check 197/197 (or explained), Arnau has checked the changed numbers | done | [002](implemented/002-m1-oracle-fixes/) | M0 |
| M2 | Core parity | `npm run oracle -- --strict` green on the fixture; advanced-logging detection; budget D10 met | done | [003](implemented/003-m2-core-parity/) | M1 |
| M3 | Review UI (v1) | Drop a log on the live site, pick the rogue, read summary + pull cards with tiered findings and caveats | done | [004](implemented/004-m3-review-ui/) | M2 |
| M4 | History | Nights persist in IndexedDB and the summary compares weeks; export/import works | done | [006](implemented/006-m4-history/) | M3 |
| M5 | Cast timeline | Per-pull SVG timeline with Death Mark ready windows and bleed uptimes | done | [007](implemented/007-m5-cast-timeline/) | M3 |
| M6 | Sim-backed spec calibration | A converted WoWSims log of ideal Deep Sub play checks the rebuilt state, sets a baseline for the rules, and the pull card shows an evaluation metric against it | done | [008](implemented/008-m6-sim-calibration/) | M5 |
| M9 | Encounter coverage | Every boss of Barrow Deeps, Hyjal Summit and Onyxia's Lair is measured on its real boss units and has tagged abilities; team calls are not punished | done | [011](implemented/011-m9-encounter-coverage/) | M6 |
| M11 | Spec split | A second spec is a new folder in the oracle and in the app; Deep Sub's numbers and pages are unchanged | done | [012](implemented/012-m11-spec-split/) | M9 |
| M12 | Enhancement Shaman | Gebe drops a log and gets a scored review of the pulls played as Enhancement | outline | — | M11 |
| M8 | Player comparison | A pull is compared against top rogues on the same fight, showing where they did better | outline | — | M9; WCL feasibility |
| M10 | Encounter mechanics | Pulls are also judged on interrupts, avoidable debuffs and damage into immunity | outline | — | M9 |
| M7 | WCL report import | A public Warcraft Logs report link reviews like a dropped log | outline | — | M8 |

Rows are in the order they are planned: M12, M8, M10, M7.

Status values: `outline`, `planned`, `in-progress`, `done`, `cut`.

## Milestone outlines

### M12 — Enhancement Shaman

Decided by Arnau on 2026-12-23:

- The picker is one list, each player with class icon and spec name.
- Findings at launch: Stormstrike held, Maelstrom held at 5 stacks, low Flame Shock uptime, shock cooldown unused. The sim log
  checks them and may add missing rules.
- The card also shows totems, cooldowns (casts vs possible) and mana. A gap in Windfury Totem is a WATCH. The log shows
  drops, not range, so its uptime is an estimate.
- A pull played in another build, for any class, is shown in pull order without a review: deaths and avoidable hits only. It
  is saved to history and never counts in scores or trends.
- The score ships at launch, from a WoWSims baseline (D13, D14).
- The card layout is the current one, without a mock. Arnau and Gebe agree the thresholds on sim and log numbers before the
  findings are final.

Technical, hard to reverse: each stored pull gains a `spec` field, with a migration that marks old pulls as Deep Sub.

Known from the fixtures (2026-12-23):

- Gebe is in both raid logs. In the fixture, pulls 9–12 are in a healing build: other talents in `COMBATANT_INFO`, no
  Stormstrike, 29–47 heals each. The other ten have 0–2 heals.
- A build is its main talent tree, not "any point in Restoration": one guide's Enhancement build is 12/34/5. The log lists
  talents as `(node, entry, rank)`; which tree each node belongs to still has to be mapped.
- In the 21 Enhancement raid pulls, Stormstrike gaps start at 8.0 s, 5 stacks to Lightning Bolt mostly takes 0.7–3 s
  (worst 12.7 s), and Flame Shock is up 43–94% of the pull.
- `Maelstrom Ready!` (408501) is applied at 5 stacks. Mana is power type 0 on casts and swings.
- The parser drops `SPELL_SUMMON`, `SPELL_CAST_START` and `SPELL_AURA_REFRESH`; totems need the first.
- Sim baseline: `test-logs/sim/enhancement-baseline.csv`, 181 s, one target. Flame Shock is up 81%; Stormstrike gaps are
  8.0–12.7 s; 5 stacks to Lightning Bolt takes 0.1–1.5 s; Earth Shock is cast 11 times, with gaps up to 33 s; Windfury Totem
  is dropped once, before the pull; mana falls to 1. Thresholds must not punish what the sim does (D14).
- The sim converter knows only Deep Sub's spells and has to learn Enhancement's.
- Guides disagree on talents (17/34/0 or 12/34/5), and one keeps Flame Shock up only with spare mana.

Known from building M11:

- A spec is registered in `SPECS` in `oracle/reference_metrics.py` and in `specs` in `src/specs/index.ts`.
- `src/rules.ts` pins `deep-sub`, and the app, the worker and the History view read that one `spec`. M12 picks it per
  player.
- `isTimeline` in `src/history.ts` checks an imported timeline for Deep Sub's keys (`cp`, `deadly`, `energy`). It must
  check by spec, or a Shaman export won't import.
- Any rogue who casts Garrote or Death Mark is reviewed as Deep Sub, whatever the build.
- `src/app.tsx` still says "rogue", "Deep Sub spells" and "energy and combo points" on screen. That shell has no golden, so
  changes to it need a human check.
- `scripts/rules.ts` and `scripts/timeline-check.ts` know only Deep Sub: a second spec needs its own rules loading, and its
  own timeline check in `scripts/oracle.ts`.
- `scripts/golden.test.tsx` renders with the one `spec` from `src/rules.ts`, so Enhancement logs need it to pick the spec.
- Pulls are stored as one flat object, shared keys plus the spec's (plan 012 D2). Once Enhancement pulls are stored,
  changing that needs a migration.

### M7 — WCL report import

- Paste a public Warcraft Logs report link; the app fetches the report and reviews it like a
  dropped `.txt`.
- D12 allows the fetch: it is asked for explicitly and sends only the report code.
- WCL's API (v2, GraphQL) needs OAuth; a static Pages site cannot hold a client secret.
- WCL returns its own event JSON, not combat-log lines, so the core needs a second input that
  produces the same Facts (D5), and the oracle (which reads `.txt`) cannot check that path as is.
- HANDOFF §9 lists WCL import as out of scope for v1; this milestone is post-v1.

### M8 — Player comparison

- For one encounter, compare Arnau's metrics with top rogues' on the same fight and show where
  theirs were better. There is no other rogue in the guild, so the data comes from WCL.
- Comes before M7, and first tries a light version: only what WCL serves as totals (cast counts,
  uptimes), without turning WCL events into Facts.
- Starts with a feasibility check on `forever.warcraftlogs.com`: which fields its API returns, and
  whether a static page can log in with PKCE and no client secret.
- Compares boss time only (plan 011 D3): top rogues ignore Elder Tangleclaw's totems, so their
  whole-pull uptimes are not comparable with a pull that helped the raid.

### M10 — Encounter mechanics

- Interrupts (own, the raid's, and casts that got through), debuffs gained by standing wrong,
  and time spent hitting an immune target.
- The four bosses in Arnau's logs show no interrupt, and his only immune hits are poisons and bleeds,
  mostly on totems. It needs a log of a fight that has these, such as Council of Thorns or Sonya
  Darkhallow.

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| M6: one baseline per spec, or per fight length too? Short pulls skew uptimes (6 s Rupture opener gap). Kept open | user | after the first baseline |
| M12: are self buffs (Flurry, Lightning Shield, Improved Stormstrike) shown? In the sim, Improved Stormstrike (99%) and Flurry (76%) come from normal play, and Lightning Shield is never cast | Arnau | planning M12 |
| M12: is Magma Totem with Fire Nova a missing rule? The sim uses both on one target; Gebe mostly drops Searing Totem | Arnau, Gebe | planning M12 |
| M12: how is "shock cooldown unused" judged when mana is short? The sim itself leaves shocks unused, down to 1 mana | Arnau, Gebe | planning M12 |
| M8, M7: what does the API of `forever.warcraftlogs.com` expose: cast and uptime totals for M8; resources, CP, auras and advanced fields for M7? | research | before planning M8 |
| M8, M7: how does the app authenticate to WCL without a backend: PKCE user login (documented; whether it works without a client secret is unconfirmed), user-supplied credentials, or something else? | research + user | before planning M8 |
| M7: are WCL-imported nights saved to History like dropped logs? | user | before planning M7 |
| M8: which top rogues: the best parses, or those with similar gear or kill time? Only Deep Sub? Kills only, or wipes too? | user | before planning M8 |
| M8: which metrics are compared, and is the comparison a finding (FIX/WATCH/INFO) or a separate view? | user | before planning M8 |
| M8: other players' names would be shown and maybe stored; is that acceptable under the D12 privacy promise? | user | before planning M8 |
| Confirm the last two Barrow Deeps bosses from a log: which two has Arnau killed, what are their encounter and spell IDs, and does the raid kill adds there? (plan 011 T09) | user | when the log arrives |
| Should Arnau be able to hand-pick which pulls of a night are reviewed? (from plan 009) | user | a later plan |
