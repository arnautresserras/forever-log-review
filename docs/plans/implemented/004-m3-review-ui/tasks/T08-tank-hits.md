---
id: T08
title: "Oracle key: tank_hits"
status: done
size: M
depends_on: [T01]
---

# T08 — Oracle key: tank_hits

## Outcome

The oracle and the TS report both emit, per pull, `tank_hits`: every hit on the player from a
`tank`-tagged ability, with whether a tank was alive at that moment (plan D6). The gate matches it
on the fixture and on every synthetic log.

## Context files

- `oracle/reference_metrics.py`: `raid_members`, the per-pull loop (where `avoidable` and `taken`
  are built) and the per-pull `dict(...)`.
- `oracle/diff_oracle.py`: compares two oracle outputs.
- `src/specs/deep-sub/report.ts`, `src/specs/deep-sub/num.ts`.
- `src/core/pull.ts`: `raidMembers`.
- `rules/encounters/barrow-deeps.json`: Rime Slam is the `tank`-tagged ability.
- `scripts/make-test-logs.ts`, `scripts/testlog.ts`, `scripts/test-logs.test.ts`.
- `docs/HANDOFF.md` §5, metric 10.

## Changes

- **Oracle first** (roadmap D3), in `reference_metrics.py`. Tank spells are the pull's encounter
  abilities tagged `tank`. A tank hit is a creature `SPELL_DAMAGE` or `SPELL_PERIODIC_DAMAGE`
  with a tank spell ID.
  - **Tanks:** walk the pull's events in log order. A tank hit on a raid member other than the
    player adds that member to the tank set. After any member of the set has its first
    `UNIT_DIED`, the set is frozen. This stops the people the boss turns to after the tanks die
    (a mage, then the player) from counting as tanks.
  - **Alive:** a tank is alive at time `t` if its last `UNIT_DIED` or `SPELL_RESURRECT` before
    `t`, in log order, is not a `UNIT_DIED`. A tank with neither event is alive.
  - **`tank_hits`:** a per-pull list with one entry per tank hit on the player, in log order:
    `{at_s, ability, spell_id, tank_alive}`. `at_s` is relative to pull start, 1 decimal.
    `tank_alive` is `true` if a tank in the final set is alive at that moment, `false` if they
    are all dead, and `null` if the set is empty. The list is empty if there are no such hits.
- Keep a copy of `fixtures/oracle.json` before the change. Then run
  `python -I oracle/diff_oracle.py <old> fixtures/oracle.json`. It must report only added keys,
  no changed values. Note the result in As built.
- **TS parity:** add the same key in `report.ts`, built from the same events and rules. Rounding
  goes through `num.ts`.
- **`scripts/make-test-logs.ts`:** add a `tank-hits` scenario with `DRUID` as the tank, using
  Rime Slam:
  - **Pull 1, in order:**
    1. the druid is hit;
    2. the rogue is hit (`true`);
    3. the druid dies;
    4. the mage is hit, after the set is frozen, so the mage is not a tank;
    5. the rogue is hit (`false`);
    6. the druid is rezzed;
    7. the rogue is hit (`true`).
  - **Pull 2:** only the rogue is hit (`null`).

  Then run `npm run test-logs && npm run oracle` and commit `test-logs/`.
- **`docs/HANDOFF.md` §5, metric 10:** define `tank`: an ability aimed at the boss's current
  target. A cleave or frontal that hits whoever stands in front is `avoidable`. Add `tank_hits`
  with the tank and alive rules above.

## Verify (agent)

1. `npm run test-logs && npm run oracle -- --strict` exits 0. Afterwards
   `git status --short test-logs` prints nothing.
2. Run `python -I -c "import json; p=json.load(open('test-logs/tank-hits.oracle.json'))['pulls']; print([h['tank_alive'] for h in p[0]['tank_hits']], [h['tank_alive'] for h in p[1]['tank_hits']])"`.
   It prints `[True, False, True] [None]`.
3. Run `python -I -c "import json; d=json.load(open('fixtures/oracle.json',encoding='utf8')); print([d['pulls'][i]['tank_hits'][-1]['tank_alive'] for i in (0, 8)], all('tank_hits' in p for p in d['pulls']))"`.
   It prints `[False, False] True`. Pulls 1 and 9 end in Rime Slam deaths after the tanks died
   (plan Current state).
4. `npm run typecheck && npm run lint && npm test` exits 0, and `git ls-files fixtures` prints
   nothing.

## Verify (human)

- On WCL for the 14 Dec fixture night, check every fixture `tank_hits` entry with
  `tank_alive: true` or `null`. Pass: each is a Rime Slam on Karg while a tank was alive, or
  the list has no such entry.

## As built

- `diff_oracle.py` on the fixture, before vs after: `0 changed · 14 added · 0 removed`.
- TS: `tankMetrics` sits in `src/specs/deep-sub/damage.ts`, next to the avoidable hits, and is spread into the pull in `report.ts`.

## Verification log

- 2026-12-15, task-verifier vs 716f429: PASS (criteria 1–4). Human check passed (Arnau, WCL).
