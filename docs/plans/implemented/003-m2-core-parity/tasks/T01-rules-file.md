---
id: T01
title: Deep Sub rules file read by the oracle
status: done
size: S
depends_on: []
---

# T01 — Deep Sub rules file read by the oracle

## Outcome

`src/specs/deep-sub/rules.json` holds every Deep Sub constant the oracle uses, the oracle reads
them from it, and its output on the fixture is byte-identical to before.

## Context files

- `oracle/reference_metrics.py`: the constants at the top (`DM_CD, SHANK_CD, GS_CD`), the
  `RULES` loader (the pattern to copy), and every literal named under Changes.
- `scripts/oracle.ts`: the staleness check (`rules` list).
- `rules/encounters/barrow-deeps.json`: the existing shared-rules style.
- `docs/HANDOFF.md` §3: guide sources.

## Changes

- New `src/specs/deep-sub/rules.json` (plan D3) with exactly these keys, in this order:
  - `spec`: `"Deep Sub Rogue"`.
  - `sources`: the guides in HANDOFF §3 (ConquestCapped and Icy Veins Forever guides, Dec 2026).
  - `detect_spells`: `["Death Mark", "Garrote"]` (P3; used from T02).
  - `cooldowns_s`: `{"Death Mark": 10, "Shank": 10, "Ghostly Strike": 20}`.
  - `tracked_finishers`: `["Death Mark", "Rupture"]`.
  - `uptime_auras`: `["Garrote", "Rupture", "Hemorrhage", "Death Mark", "Deadly Poison IV"]`.
  - `bleed_context_auras`: `["Garrote", "Rupture", "Hemorrhage"]`.
  - `cp_cap`: 5. `energy_cap`: 100.
  - `death_mark_wait_min_s`: 1.5.
  - `death_recap_s`: 6.
  - `deadly`: `{"aura": "Deadly Poison IV", "max_stacks": 5, "swing_window_s": 12, "movement_gap_s": 4}`.
- `oracle/reference_metrics.py`: load the file next to `RULES`, resolved from the script's
  location (`parent.parent / 'src' / 'specs' / 'deep-sub' / 'rules.json'`). Replace every
  literal it covers: the three cooldowns, the `possible` and `lateness_s` key lists, the finisher
  list in `finisher_cp`, the uptime list, the bleed context tuple, `min(5, …)` (both places),
  `>= 100` (both), `< 1.5`, `d - 6`, `'Deadly Poison IV'`, `>= 5` (both Deadly places),
  `- 12` (both), `> 4`. Dict key order in the output must stay as it is, so iterate the JSON
  lists and objects in the order above.
- `scripts/oracle.ts`: add `src/specs/deep-sub/rules.json` to the staleness inputs.
- No change under `src/` other than the new JSON file.

## Verify (agent)

1. `git show <base>:oracle/reference_metrics.py > oracle/old_reference.py && python -I oracle/old_reference.py fixtures/WoWCombatLog-121426_211114.txt "Karg-Threepeaks-PvP-EU" > fixtures/oracle.old.json && python -I oracle/reference_metrics.py fixtures/WoWCombatLog-121426_211114.txt "Karg-Threepeaks-PvP-EU" > fixtures/oracle.new.json && cmp fixtures/oracle.old.json fixtures/oracle.new.json; echo $?; rm oracle/old_reference.py`
   prints `0`, and `cmp` prints nothing.
2. `grep -nE "DM_CD|SHANK_CD|GS_CD|'Deadly Poison IV'|min\(5|>= ?100|< ?1\.5|d - 6|- 12\b|> 4\b" oracle/reference_metrics.py`
   prints no hits.
3. `python -I -c "import json; d=json.load(open('src/specs/deep-sub/rules.json', encoding='utf-8')); print(list(d))"`
   prints `['spec', 'sources', 'detect_spells', 'cooldowns_s', 'tracked_finishers', 'uptime_auras', 'bleed_context_auras', 'cp_cap', 'energy_cap', 'death_mark_wait_min_s', 'death_recap_s', 'deadly']`.
4. `grep -n "deep-sub/rules.json" scripts/oracle.ts` prints one hit. `npm run oracle` exits 0.
5. `git diff --stat <base> -- src` lists only `src/specs/deep-sub/rules.json`.
   `git ls-files fixtures` prints nothing.

## Verify (human)

none

## As built

## Verification log

- 2026-12-15 task-verifier: PASS (5/5; criterion 5 read with the new file untracked).
