# Roadmap — log

History for the roadmap. Nobody reads it to do a task.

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
- 2026-12-23: M11 (spec split) and M12 (Enhancement Shaman) added before M8, after two guildmates asked to try the tool.
  M11 is planned as [012](implemented/012-m11-spec-split/), so M10 loses the number "Plan 012" its outline reserved. The question
  "Which spec or class comes after Deep Sub?" is answered: Enhancement Shaman, played by Gebe. Outlines of finished
  milestones were deleted; their plans hold the detail. This file was the roadmap's Changes section.
- 2026-12-23: M11 done; [012](implemented/012-m11-spec-split/) moved to `implemented/`. Deep Sub's oracle output and
  rendered pages did not change. What M12 must know from the build is in its outline.
- 2026-12-23: M12 planned as [013](implemented/013-m12-enhancement-shaman/). Its three open questions are answered: self buffs are shown but not
  judged, the fire totem is shown but not judged, and unused shocks count only with enough mana, a Fire Nova using the slot. The
  Windfury Totem WATCH is judged by procs on the raid, not by drops, because Gebe drops it before the pull. Low Flame Shock uptime
  is a FIX. The start page becomes neutral.
- 2026-12-23: M12 done; [013](implemented/013-m12-enhancement-shaman/) moved to `implemented/`, after Arnau reported the live
  check passed. D8 now also stores each pull's spec and build (history schema 6). M12's outline is deleted; the scripts that still
  know one spec are named in `CLAUDE.md`.
- 2026-12-24: M13 (Beast Mastery Hunter) added before M8 and planned as [014](implemented/014-m13-beast-mastery-hunter/): a guildmate asked for
  it, and M8 still waits on what the Warcraft Logs API offers.
- 2026-12-24: M8 planned as [015](implemented/015-m8-player-comparison/), to be built after M13. Its open questions are answered: the Forever API
  gives rankings and full events, a public client logs in from the browser without a secret, the reference is the 5 best-ranked
  Subtlety kills of similar length, wipes included, gaps are a WATCH outside the score, and names are shown, stored and exported. The
  "light version" from WCL's totals was dropped: events cost about 3 points a kill and let the app's own metrics measure both
  sides, which also gives M7 its base. M8's outline is deleted.
- 2026-12-24: M13 in progress: [014](implemented/014-m13-beast-mastery-hunter/) is built, and waits for Arnau's check of the pages and the hunter's
  review of a log on the live site.
- 2026-12-25: M13 done; [014](implemented/014-m13-beast-mastery-hunter/) moved to `implemented/`. Arnau closed it.
- 2026-12-25: M8 done; [015](implemented/015-m8-player-comparison/) moved to `implemented/`, after Arnau reported the live checks passed.
  RPGLogs had not replied on showing or storing its data, so that is now an open question. D12 names what a comparison sends.
- 2026-12-26: M14 added and planned as [016](016-m14-comparison-other-specs/), ahead of M10 and M7: the comparison of M8 for the other
  two specs, which plan 015 had left to a later milestone.
