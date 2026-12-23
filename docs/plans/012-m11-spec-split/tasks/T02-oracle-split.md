---
id: T02
title: Split the oracle
status: done
size: M
depends_on: [T01]
verifier: opus
---

# T02 — Split the oracle

## Outcome

The oracle computes shared metrics in one module and Deep Sub's in another, and prints the same bytes as before.

## Context files

- `oracle/reference_metrics.py`: all of it
- `scripts/oracle.ts`: `runOracle` and the `rules` freshness list

## Changes

- `oracle/shared.py`: log reading, encounter rules, pull selection, alive segments, boss units, add windows, tank hits,
  and the shared pull keys: `pull`, `encounter`, `encounter_id`, `kill`, `duration_s`, `alive_s`, `alive_segments`,
  `boss_s`, `add_segments`, `add_units`, `died_at_s`, `deaths`, `tank_hits`, `boss_dps_alive`, `damage_share`,
  `uptime_pct`, `casts`, `casts_on_boss`, `cast_ids`, `possible`, `lateness_s`, `avoidable_hits`, `raid_rank`.
- `oracle/specs/deep_sub.py`: `crippling_only`, `finisher_cp`, `death_mark_bleed_ctx`, `death_mark_waits`, `cp_check`,
  `first_death_mark_s`, `energy_capped_s`, `energy_wasted`, `cp_wasted`, `deadly`. It exports its rules path, the function
  that returns these keys for one pull, and the output key order.
- The single event loop becomes two walks of the same events, one per module. Keep each sum's order of additions, so
  floats don't move.
- `reference_metrics.py` keeps its name and arguments (D1) and gains an optional third argument, the spec, default
  `deep-sub`. An unknown spec exits non-zero and names the known ones. It inserts its own folder into `sys.path` before
  importing, because `python -I` leaves it out.
- Shared code reads only these keys from the spec's rules: `pulls`, `cooldowns_s`, `uptime_auras`, `death_recap_s`.
- `scripts/oracle.ts`: the freshness list also covers `oracle/shared.py` and `oracle/specs/*.py`; today it watches one script.

## Verify (agent)

1. Oracle and TS agree, and every committed oracle file is regenerated: `npm run oracle -- --strict` — exits 0, every line
   `mismatches 0`.
2. Committed output is byte-identical: `git status --short test-logs` — prints nothing after criterion 1.
3. Fixture output is byte-identical: `cmp fixtures/oracle.before-m11.json fixtures/oracle.json` — exits 0.
4. The shared module knows no Deep Sub rule:
   `grep -nE "Death Mark|Rupture|DEADLY|CRIPPLING|cp_cap|energy_cap|deep.sub" oracle/shared.py` — no hits.
5. An unknown spec fails clearly:
   `python -I oracle/reference_metrics.py test-logs/basic.txt Testrogue-Realm-EU nope; echo "exit $?"` — a message naming
   `deep-sub`, then a non-zero exit.

## Verify (human)

none

## As built

## Verification log

- 2026-12-23 PASS (opus), 0 gaps
