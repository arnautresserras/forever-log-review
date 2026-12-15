---
id: T03
title: Encounter rules file and cross-raid avoidable hits
status: done
size: M
depends_on: [T01]
---

# T03 — Encounter rules file and cross-raid avoidable hits

## Outcome

Chillhowl's abilities live in `rules/encounters/barrow-deeps.json`, keyed by spell ID. The
oracle reads that file instead of a hard-coded name list, and reports each avoidable ability's
hits for the player next to the raid median and max. Rime Slam is tagged as the tank hit and
no longer counted.

## Context files

- `oracle/reference_metrics.py` — `AVOIDABLE`, the `taken` / `avoid` code, encounter slicing
  (`id` is kept per encounter), output dict.
- `scripts/oracle.ts` — mtime-based regeneration.
- `oracle/diff_oracle.py`, `fixtures/oracle.baseline.json` — from T01.
- `docs/HANDOFF.md` §5 metric 10.

## Changes

- New `rules/encounters/barrow-deeps.json` in the D3 shape:

  ```json
  { "instance": { "id": 3052, "name": "The Barrow Deeps" },
    "encounters": { "3491": { "name": "Chillhowl", "abilities": {
      "1302989": { "name": "Stalagmite Upheaval", "tag": "avoidable" },
      "1305105": { "name": "Stalagmite Upheaval", "tag": "avoidable" },
      "1304936": { "name": "Furious Smash", "tag": "avoidable" },
      "1305338": { "name": "Snowdrift", "tag": "avoidable" },
      "1311628": { "name": "Blizzard", "tag": "avoidable" },
      "1302846": { "name": "Snowlder Toss", "tag": "avoidable" },
      "1302623": { "name": "Rime Slam", "tag": "tank" } } } } }
  ```

- Oracle: load every `*.json` under `rules/encounters/`, with the path resolved from the
  script's own location rather than the cwd. Index the abilities by encounter ID and then spell
  ID. Remove `AVOIDABLE`.
- Raid members (plan D4): the player GUIDs (field 1) of `COMBATANT_INFO` lines inside the pull.
  Write this as a helper that T04 reuses.
- `avoidable_hits` (plan D5): count `SPELL_DAMAGE` and `SPELL_PERIODIC_DAMAGE` events with a
  `Creature` source and a member destination, where spell ID (field 9) is tagged `avoidable` for
  this encounter. Group by ability name. Output
  `{name: {me, raid_median, raid_max}}`, with the median and max taken over all members
  including zeros. The median is a float, and a key appears only if some member was hit.
- `scripts/oracle.ts`: also regenerate when any file in `rules/encounters/` is newer than
  `fixtures/oracle.json`. This is the only TS change.
- HANDOFF.md §5 metric 10 describes the rules file, spell-ID matching and the new output.

## Verify (agent)

1. `python -I -c "import json; json.load(open('rules/encounters/barrow-deeps.json'))"` — exits 0.
2. `grep -n "AVOIDABLE\|Rime Slam\|Blizzard" oracle/reference_metrics.py` — no hits.
3. `npm run oracle` — exits 0.
4. `python -I -c "import json; from collections import Counter; d=json.load(open('fixtures/oracle.json')); c=Counter(); [c.update({k: v['me']}) for p in d['pulls'] for k, v in p['avoidable_hits'].items()]; print(sorted(c.items()))"`
   — prints `[('Blizzard', 148), ('Furious Smash', 5), ('Snowdrift', 1), ('Snowlder Toss', 0), ('Stalagmite Upheaval', 44)]`
   (Snowlder Toss hit 7 raid members but never the player).
5. `python -I -c "import json; d=json.load(open('fixtures/oracle.json')); h=[v for p in d['pulls'] for v in p['avoidable_hits'].values()]; print(all(v['me'] <= v['raid_max'] and v['raid_median'] <= v['raid_max'] for v in h), any(v['raid_max'] > v['me'] for v in h))"`
   — prints `True True`.
6. `python -I oracle/diff_oracle.py fixtures/oracle.baseline.json fixtures/oracle.json` — every
   line's path is under `.avoidable_hits`, or is a `.cp_check` / `.cp_when_ready` path if T02 has
   already landed.
7. Touch only the rules file (`touch rules/encounters/barrow-deeps.json`), then `npm run oracle`
   — output starts with `Regenerating fixtures/oracle.json`.
8. `npm run typecheck && npm run lint && npm test` — exit 0; `git diff --stat main -- src` empty.

## Verify (human)

none (reviewed in T06)

## As built

## Verification log

- 2026-12-15 task-verifier vs main: PASS, 8/8 agent criteria; scope clean.
