---
id: T03
title: Enhancement metrics in the oracle
status: done
size: M
depends_on: [T02]
verifier: default
---

# T03 — Enhancement metrics in the oracle

## Outcome

`python -I oracle/reference_metrics.py <log> <player> enhancement` reports every Enhancement metric, and shared keys only
for a pull in another build.

## Context files

- `oracle/reference_metrics.py`
- `oracle/shared.py`: `Pull`, `pull_keys`, `overlap`, `build_of`
- `oracle/specs/deep_sub.py`: its shape (`RULES_PATH`, `KEY_ORDER`, `pull_keys`)
- `src/specs/deep-sub/rules.json`: the keys the shared oracle reads
- `docs/HANDOFF.md`: §5 intro and metrics 3–5

## Changes

- New `src/specs/enhancement/rules.json`, with only what the oracle reads: `spec`, `class` "Shaman", `tree` "Enhancement",
  `pulls`, `death_recap_s`, `uptime_auras` ["Flame Shock"], `cooldowns_s` (Stormstrike 8, Fire Nova 6, Rage of the
  Farseer 180, Blood Fury 120), and the constants below. No findings or score: the gate comes first.
- New `oracle/specs/enhancement.py`, registered as `enhancement`. All times are seconds from pull start, and all durations
  count boss time only (D7):
  - `stormstrike_holds`: `[{ready_s, held_s}]`, one per pair of casts in one life; ready = previous cast + 8 s.
  - `maelstrom_holds`: `[{from_s, held_s, used}]`, from Maelstrom Ready! (408501) applied to removed. `used` is true if
    Lightning Bolt was cast within 0.3 s of the removal. An aura still up at the pull's end closes there, `used` false.
  - `shocks`: `{casts, possible}` for Earth, Flame and Frost Shock together, cooldown 6 s.
  - `shock_idle_s`: `{"10": s, "20": s, "30": s, "40": s}`, the time with the shock ready and mana at or above that %.
    Mana is the last known value: a cast's current mana minus its cost, or a swing's. A shock or a Fire Nova uses the
    slot for 6 s (D6). The list is for the gate; one limit stays after it.
  - `windfury`: `{procs, longest_gap_s}`, from 10610 `SPELL_DAMAGE` and `SPELL_MISSED` by any raid member, the pull's start
    and end counted as gap ends (D5).
  - `totems`: `[{at_s, spell}]`, the player's `SPELL_SUMMON`s in the pull, Totemic Call included, plus the last one of each
    spell in the 120 s before it (negative `at_s`) unless Totemic Recall followed.
  - `mana`: `{min_pct, end_pct}`.
  - `self_uptime_pct`: Flurry, Improved Stormstrike, Lightning Shield. Track them across the whole log, so a buff put on
    before the pull counts.
- `reference_metrics.py`: a pull whose build is not the spec's gets the shared keys only (D3). For Deep Sub this must
  change nothing on today's logs.
- `HANDOFF.md` §5: define the new metrics in one short subsection.

## Verify (agent)

1. The sim's numbers come out: run the oracle on `test-logs/enhancement/sim-enhancement.txt` for `Testshaman-Realm-EU` —
   18 `stormstrike_holds`, the longest 4.7 s ±0.1; 14 `maelstrom_holds`, all but possibly the last `used`; Flame Shock
   uptime 81 ±1; `windfury.longest_gap_s` 42.8 ±0.2; Improved Stormstrike 99 ±1 and Flurry 76 ±1.
2. Mana gates idle shock time: in that output, `shock_idle_s` does not rise from "10" to "40".
3. Another build is not judged: for Gebe on `fixtures/WoWCombatLog-121426_211114.txt`, pulls 9–12 have no
   `stormstrike_holds` key and do have `deaths` and `avoidable_hits`; the other ten have both.
4. Edge cases hold: `python -I oracle/specs/test_enhancement.py` — exits 0, with asserts for a pull with no Stormstrike,
   a death between two casts, a Maelstrom hold open at the pull's end, no mana samples, no Windfury procs, and a buff
   put on before the pull.
5. Deep Sub did not move: `npm run oracle -- --strict` — exits 0; `git status --short test-logs` — nothing listed.
6. `npm test` — exits 0.

## Verify (human)

- None.

## As built

- Started from `3b6a140`, all checks green.
- A pull with no talents in the log is taken as the requested spec's build: Deep Sub's synthetic logs carry none.
- `shocks.casts` leaves out casts on adds, because `possible` counts boss time only.
- A self buff whose first event is its removal counts as up from the log's start; Gebe's Lightning Shield does this once.

## Verification log

- 2026-12-23 PASS (session model), 1 gap fixed
