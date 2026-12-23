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
| M8 | Player comparison | A pull is compared against top rogues on the same fight, showing where they did better | outline | — | M9; WCL feasibility |
| M10 | Encounter mechanics | Pulls are also judged on interrupts, avoidable debuffs and damage into immunity | outline | — | M9 |
| M7 | WCL report import | A public Warcraft Logs report link reviews like a dropped log | outline | — | M8 |

Rows are in the order they are planned: M9, then M8, then M10 (plan 012) and M7.

Status values: `outline`, `planned`, `in-progress`, `done`, `cut`.

## Milestone outlines

### M1 — Oracle fixes

- Fix the five gaps in [research/fixture-and-oracle.md](../research/fixture-and-oracle.md): raid
  rank (pets folded via ownerGUID), cross-raid avoidable hits, Rime Slam as `tank`, creature melee
  in the death recap, CP state carried from before `ENCOUNTER_START`.
- Add the CP self-check to the oracle output (matches / total, list of misses).
- Move the avoidable list out of the Python into `rules/encounters/barrow-deeps.json` (D9) so
  oracle and app read the same file.
- Regenerate `fixtures/oracle.json`; Arnau checks every changed value against his memory of the
  night or WCL. HANDOFF.md §6 table updated if headline values move.
- Must not touch the TS app beyond what the oracle harness needs.

### M2 — Core parity

- Streaming line parser (header anywhere, quoted CSV, non-ASCII names), advanced-block
  accessors, encounter slicing, alive segments.
- Generic facts layer (D5), then the Deep Sub module computing every oracle key.
- Detect missing Advanced Combat Logging per header and report it as a typed error.
- Node benchmark script for D10. Unit tests on synthetic snippets for each metric's edge cases
  (battle-rez, no death, Deadly never applied).
- Must not build UI.

### M3 — Review UI (v1)

- Worker wrapper with progress; drop zone; player picker (P3).
- Night summary with per-finding pull counts and sparklines; per-pull cards; findings from D7.
- Caveats from HANDOFF.md §7 rendered next to the numbers they qualify.
- Unclassified-abilities panel (D9). Clear message when advanced logging is off.

### M4 — History

- IndexedDB store per D8, version number on first write, export/import JSON.
- Summary compares nights; same log dropped twice does not duplicate.

### M5 — Cast timeline

- Per-pull SVG replacing the alive bar: cast lanes, Death Mark ready windows, CP step line, bleed
  and Deadly uptime bars, death and rez markers; shown for stored nights too.

### M6 — Sim-backed spec calibration

- Converter (D13): WoWSims log → combat-log lines, with a spell ID → name table. The
  converted log has no real names, so it is committed under `test-logs/` and compared in CI.
- Correctness: the rebuilt CP, energy and aura state match the sim's own logged values at every
  step (ground truth for the riskiest assumption, beyond the powerCost check).
- Baseline: one Deep Sub baseline per spec for now (one Patchwerk-style sim). Its oracle values
  are compared with the D7 thresholds; every disagreement goes to Arnau (D14). Known so far:
  ideal Rupture uptime is about 90%, the FIX line.
- Evaluation metric: each pull shows one overall score against the baseline, so pulls are easy
  to compare. It scores rotation and spell usage (cooldown use, Death Mark timing, uptimes,
  wasted resources), not damage, so it compares play rather than gear and consumables (and
  serves M8). Nights in History show it too, recomputed from the stored metrics with the
  current baseline and formula, like findings (P4); the score itself is not stored.
- WoWSims is a live app and cannot be pinned to a version. The committed converted log is the
  baseline; the rules config records when it was captured and with what settings. Re-capturing
  rescores every stored night, because scores are recomputed.
- Not comparing every fight with a sim: real pulls have movement and mechanics the sim lacks.
- New specs and classes are their own milestones, each using M6's converter and baseline flow.
- HANDOFF §9 lists DPS simulation as out of scope for v1; this milestone is post-v1.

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

### M9 — Encounter coverage

- Planned as [011](implemented/011-m9-encounter-coverage/): several boss units, add time left out, guide tags
  matched by name, a WATCH for avoidable hits, and no Deadly Poison score on Crippling pulls.

### M10 — Encounter mechanics

- Plan 012. Interrupts (own, the raid's, and casts that got through), debuffs gained by standing wrong,
  and time spent hitting an immune target.
- The four bosses in Arnau's logs show no interrupt, and his only immune hits are poisons and bleeds,
  mostly on totems. It needs a log of a fight that has these, such as Council of Thorns or Sonya
  Darkhallow.

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| M6: one baseline per spec, or per fight length too? Short pulls skew uptimes (6 s Rupture opener gap). Kept open | user | after the first baseline |
| Which spec or class comes after Deep Sub? | user | before planning that milestone |
| M8, M7: what does the API of `forever.warcraftlogs.com` expose: cast and uptime totals for M8; resources, CP, auras and advanced fields for M7? | research | before planning M8 |
| M8, M7: how does the app authenticate to WCL without a backend: PKCE user login (documented; whether it works without a client secret is unconfirmed), user-supplied credentials, or something else? | research + user | before planning M8 |
| M7: are WCL-imported nights saved to History like dropped logs? | user | before planning M7 |
| M8: which top rogues: the best parses, or those with similar gear or kill time? Only Deep Sub? Kills only, or wipes too? | user | before planning M8 |
| M8: which metrics are compared, and is the comparison a finding (FIX/WATCH/INFO) or a separate view? | user | before planning M8 |
| M8: other players' names would be shown and maybe stored; is that acceptable under the D12 privacy promise? | user | before planning M8 |
| Confirm the last two Barrow Deeps bosses from a log: which two has Arnau killed, what are their encounter and spell IDs, and does the raid kill adds there? (plan 011 T09) | user | when the log arrives |
| Should Arnau be able to hand-pick which pulls of a night are reviewed? (from plan 009) | user | a later plan |

## Changes

- 2026-12-15: Created after the grill-me interview.
- 2026-12-15: M1 planned as [002](implemented/002-m1-oracle-fixes/). The open question "Is the
  Premeditation-before-pull explanation of the 11 CP misses right?" was answered on the fixture:
  yes, together with CP carried from before the pull and reset on death (271/271). The closing
  condition moved from "self-check 271/271" to a per-pull `cp_check` of 197/197, because the
  oracle reports per pull.
- 2026-12-15: M1 done; [002](implemented/002-m1-oracle-fixes/) moved to `implemented/`. The
  riskiest assumption is closed: 197/197 in-encounter finishers matched, every changed value
  checked against WCL. No headline value in HANDOFF §6 moved.
- 2026-12-15: Five open questions added from a design mock of the M3 night summary and pull
  card, built from the fixture's oracle output with D7 applied as written.
- 2026-12-15: M2 planned as [003](implemented/003-m2-core-parity/). Added to the outline: synthetic logs in
  `test-logs/` with committed oracle output, compared in CI; the Deep Sub constants move to
  `src/specs/deep-sub/rules.json`, read by the oracle too.
- 2026-12-15: M2 done; [003](implemented/003-m2-core-parity/) moved to `implemented/`.
  `npm run oracle -- --strict` matches every key on the fixture and 9 synthetic logs;
  `npm run bench` median 880 ms on the fixture (budget 3000 ms). Line times are now Python's
  `timestamp()` floats and rounding is CPython's, so values match the oracle exactly, not
  only within the gate's tolerance.
- 2026-12-15: M3 planned as [004](implemented/004-m3-review-ui/), with the M3 design canvas as UI reference.
  D7's Death Mark rules were "FIX: Death Mark wait ≥3 s with ≥4 CP at ready; WATCH: Death Mark
  wait 1.5–3 s". They now use the new oracle key `ready_4cp_s` (seconds of the wait at ≥4 CP),
  because CP at the ready moment missed long waits that crossed 4 CP later (fixture: 25.1 s at
  1 CP). Open questions answered in plan 004:
  - findings are built in TS from the report (D1);
  - the oracle gains `alive_segments` and `encounter_id` (D2);
  - the tally counts kinds, with D7 otherwise unchanged (D5);
  - a death to a `tank` ability is no finding (D6);
  - the advanced-logging error includes the how-to (D11).
- 2026-12-15: Plan 004 D6 revised. A hit from a `tank` ability is a FIX while a tank is alive,
  and no finding once every tank is dead. A new oracle key, `tank_hits`, carries that state
  (plan 004 T08).
- 2026-12-15: M3 done; [004](implemented/004-m3-review-ui/) moved to `implemented/`. On the live
  site the fixture reviews in 0.8 s in the browser (budget 5 s); `npm run bench` median 860 ms.
  Every FIX finding on the fixture read as actionable, so no threshold went to open questions.
  No open question closed: Barrow Deeps avoidables beyond Chillhowl wait on real nights.
- 2026-12-15: Plan [005](implemented/005-terse-copy/) D2: the HANDOFF §7 caveats leave the UI and stay in
  HANDOFF; the UI keeps only "≤" in front of possible cast counts.
- 2026-12-15: Plan 005 done; [005](implemented/005-terse-copy/) moved to `implemented/`.
- 2026-12-15: M4 planned as [006](implemented/006-m4-history/). D8's pull key takes the encounter start
  from Facts, not from an oracle key: Python's local-time `timestamp()` would differ by the
  timezone offset. History adds a History page and a last-night column, reopens stored nights
  without the log, and is tested on two synthetic nights in `test-logs/`.
- 2026-12-16: M4 done; [006](implemented/006-m4-history/) moved to `implemented/`. Every review
  saves its pulls to IndexedDB (schema 1); stored nights reopen without the log, the History page
  grids FIX/WATCH kinds by night, and export/import round-trips the store.
- 2026-12-16: M5 planned as [007](implemented/007-m5-cast-timeline/). D8 was "History (M4) in IndexedDB stores
  per-pull metrics, not findings; …". It now also stores rule-free timeline primitives, so a night
  reopened from History shows its timeline. Ready windows are recomputed with current rules (P4).
  History moves to schema 2. The timeline is built in TS only and is tied to the oracle-checked
  keys by invariants, with no new oracle keys. The M5 outline gains a combo-point step line, and the
  timeline replaces the pull card's alive bar.
- 2026-12-16: M5 done; [007](implemented/007-m5-cast-timeline/) moved to `implemented/`. The pull
  card draws the timeline as SVG, and stored nights show it without the log (history schema 2).
  `npm run oracle` measures 163 KB of timelines for the fixture night (14 pulls, about 12 KB a
  pull), with every invariant holding; `npm run bench` median 904 ms (budget 3000 ms). In T03 Arnau added an
  energy lane, an energy step line from the logged samples, which the draft had listed as a
  non-goal; the lane list and order stayed as proposed.
- 2026-12-16: Arnau added three post-v1 milestones as outlines: M6 simulation logs, M7 WCL
  report import, M8 player comparison. M7 conflicts with D12 as written; open questions added
  for each.
- 2026-12-16: M6 "what produces the simulated logs?" answered: WoWSims. Its log is
  `MM:SS:mmm;[Unit] event` text: spell IDs without names, explicit CP and energy before/after,
  one target dummy, no names, no `ENCOUNTER_START`, no deaths or movement. The other rogue spell
  IDs match the fixture; only Death Mark differs (and Initiative, 13976 vs 13977).
- 2026-12-16: M6 reframed as "Sim-backed spec calibration": converter, not a second parser
  (D13); sim and guide disagreements reviewed case by case (D14); one baseline per spec for now;
  the pull card gains an evaluation metric; new specs split into their own milestones; no
  per-fight sim comparison.
- 2026-12-16: The evaluation metric is one overall score against the baseline, shown in History
  too. The Death Mark spell ID question moves to research.
- 2026-12-16: The score covers rotation and spell usage, not DPS, and History recomputes it
  (confirmed). WoWSims cannot be pinned, so the committed converted log is the baseline.
- 2026-12-16: M6 planned as [008](implemented/008-m6-sim-calibration/). The following open questions are answered:
  - M6 comes before M7 and M8.
  - Death Mark 1316709 in the fixture is rank 1, and 1325758 is the top rank. M6 adds a FIX finding
    for a cast below the sim's rank, stored as `cast_ids` (history schema 3).
  - The score: capped 0–100, four equal groups (plan 008 D1, D2), with a History row.
  - The baseline is one ~180 s run with Arnau's gear, recaptured each Forever patch (plan 008 D11).
- 2026-12-17: M6 done; [008](implemented/008-m6-sim-calibration/) moved to `implemented/`. The baseline is
  one 175.7 s WoWSims run captured 2026-12-16 with Arnau's gear and talents, committed as
  `test-logs/sim/deep-sub-baseline.csv`. On the fixture night (Karg, 14 Chillhowl wipes) pull scores range
  37–72 and the night score is 60. Arnau's rulings on the sim (D14, plan 008 T07) changed D7, which read
  "… FIX: …; Deadly drop `in_melee`; … WATCH: Death Mark ready 1.5–3 s while at ≥4 CP; … INFO: Ghostly Strike
  lateness, possible casts": Deadly drop moves to WATCH, the near wait starts at 2 s, Ghostly Strike
  lateness is no longer a finding, and `low-rank` is a new FIX. D8 read "stores per-pull metrics and, from
  M5, rule-free timeline primitives (plan 007 D2), not findings or drawn windows"; it now also stores
  `cast_ids` (history schema 3).
- 2026-12-20: Plan [009](implemented/009-merged-logs/) created, outside the milestones: Forever logs while
  Advanced Combat Logging is on, so one file can hold several runs, and Gebe's raid log was refused
  for a Scholomance run Arnau was not in. Only raid pulls the player is in are reviewed, the rest are
  listed as left out, and a file with several nights offers a night list. This replaces plan 003 D6.
  M8 waits: there is no other rogue in the guild, and comparing with top WCL rogues needs M7.
- 2026-12-21: Plan 009 done; [009](implemented/009-merged-logs/) moved to `implemented/`. It replaces
  plan 003 D6, which read "fail loudly until a real log hits it": the `no-combatant-info` and
  `player-not-in-pull` refusals are gone, and pulls without a roster or without the player are left out
  instead. On Gebe's merged log (Karg) the oracle and TS agree on all 1821 keys, its 10 reviewed pulls equal the
  hand-split file's, and its 13 Scholomance pulls are left out as `not-raid`. The open question on
  hand-picking a night's pulls moves here.
- 2026-12-21: Plan [010](implemented/010-night-overview/) created and done, outside the milestones: a
  night is named by its instance, from the log's `ZONE_CHANGE` lines (history schema 4), an overview
  table heads every night with its bosses folded below, and a header nav plus History date links give
  every page a way back.
- 2026-12-22: M9 (encounter coverage) added and planned as [011](implemented/011-m9-encounter-coverage/), from two of
  Arnau's logs and community guides; M10 (encounter mechanics) added as an outline. Arnau ruled that a
  call made for the team (killing totems, Crippling Poison on Khalith) is never a mistake, though its
  cost stays visible.
- 2026-12-22: M8 comes before M7, and its data is top rogues from WCL. M8 read "compared against other
  players on the same fight", depending on "M4; data source open", and M7 depended on M5. D12 read "No
  network calls carrying log data, no analytics", instead of "Telemetry"; Arnau amended it to allow
  WCL fetches on explicit request that send nothing from his logs.
- 2026-12-22: "Which Barrow Deeps bosses' abilities count as avoidable beyond Chillhowl?" moves to plan
  011 (T02, T08, T09).
- 2026-12-22: Plan 011 changed three decisions. D7 gains the `avoidable-hits` WATCH and the `add-time` INFO,
  and its energy-capped FIX read ">5% of alive time". D8 read "from M5 rule-free timeline primitives (plan
  007 D2), and from M6 spell IDs per cast (`cast_ids`, plan 008 D7), not findings, …"; it now also stores
  boss time and add time (history schema 5). D9 read "keyed by encounter ID, abilities by spell ID with name
  and tag"; it gains name keys, `guide`, `bosses` and `adds`.
- 2026-12-22: UI pass, outside the milestones and without a plan: class and spell icons on every view,
  and a shape per tier besides its colour. The icons are Blizzard's, committed under `src/icons/` and
  inlined into the bundle rather than loaded from an icon CDN, because a request per icon would tell
  a third party which spells a log holds (D12). Each finding's icon is set in `rules.json` (D7).
- 2026-12-23: M9 done; [011](implemented/011-m9-encounter-coverage/) moved to `implemented/`. On Arnau's 17
  December log the Tangleclaw kill scores 71 with 90.0 s on totems left out, and the Khalith kill 87 with
  Crippling Poison on. T09 was dropped for want of Gebe's log and is now an open question. The guide tags of
  the other bosses wait for a log.
