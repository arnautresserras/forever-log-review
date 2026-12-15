# 002 M1 Oracle fixes — a corrected oracle covering all 11 metrics, with a CP self-check

Links: [ROADMAP.md](../../ROADMAP.md) (M1) · [BRIEF.md](../../../BRIEF.md) · [HANDOFF.md](../../../HANDOFF.md) ·
[research/fixture-and-oracle.md](../../../research/fixture-and-oracle.md)

## Goal and done means

The Python oracle is right before the TS core copies it in M2 (roadmap D3). Done means:
`python -I oracle/reference_metrics.py <fixture> "Karg-Threepeaks-PvP-EU"` emits all 11
HANDOFF §5 metrics, with a per-pull `cp_check` totalling 197/197 in-encounter finishers and no
misses. Avoidable abilities come from `rules/encounters/barrow-deeps.json`, not from the Python.
`npm run oracle` still exits 0. Arnau has checked every changed value against the 14 Dec WCL
report. HANDOFF §5/§7 describe what the oracle does, and ROADMAP marks the riskiest assumption
closed.

## Non-goals

- TS implementations of any new or changed key: M2. The gate reports them as not implemented.
- Any UI, findings or severity: M3.
- Abilities of Barrow Deeps bosses other than Chillhowl: found later by the M3 panel (roadmap D9).
- Python unit tests: the fixture and Arnau's WCL check are the gate (D8).

## Current state

- `oracle/reference_metrics.py` (~150 lines) loads the whole log, slices encounters, and loops
  per pull over that slice only. CP starts at 0 in every pull; `cp_timeline` feeds only
  `death_mark_waits[].cp_when_ready`. `AVOIDABLE` is a name list that includes `Rime Slam`;
  only the player's hits are counted. `death_recap` covers the first death, SPELL_* damage only.
  No raid rank.
- `scripts/oracle.ts` regenerates `fixtures/oracle.json` when it is older than the fixture or
  the Python script, then compares it with `src/core/report.ts` (only pull identity keys today).
- Observed on the fixture (2026-12-15): carrying CP across the whole log, reset on finisher and
  on the player's `UNIT_DIED`, matches 271/271 finishers (197 inside encounters). Without the
  death reset, pull 10 misses by stale CP from the previous wipe.
- Fixture facts: one encounter, Chillhowl (encounter 3491, instance 3052); `COMBATANT_INFO` = 10
  players right after each `ENCOUNTER_START`; one player death in every pull except 6 and 8.

## Constraints

| Constraint | Consequence |
|---|---|
| Fixture is private and local (roadmap D2) | Every Verify (agent) runs on Arnau's PC against `fixtures/`; nothing here runs in CI |
| Other players' names are in the fixture (roadmap D12) | No raid member names in plan files, commits or test data; refer to them by count |
| Oracle is the source of truth (roadmap D3) | Every output change is reviewed by Arnau against WCL before M2 copies it (T06) |
| Python is `python` on this PC; run with `-I` | All commands below use `python -I` |

## Decisions

Roadmap D2, D3, D9 and D12 apply. New in this plan:

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | CP is rebuilt across the whole log: +amount on powerType-4 `SPELL_ENERGIZE` (cap 5), reset to 0 on any finisher (`SPELL_CAST_SUCCESS` with power types `3\|4`) and on the player's `UNIT_DIED`. Each pull starts with the carried value | Reset at `ENCOUNTER_START` (260/271); seeding from a pre-pull Premeditation window | 271/271 on the fixture; Premeditation is cast 1–9 s before pull in 13/14 pulls | Yes until M2 copies it |
| D2 | Per pull `cp_check: {matched, total, misses: [{t_s, spell, rebuilt, spent}]}` over finishers inside the pull; part of the parity contract, so M2 reproduces it | Oracle-only diagnostic | Gives the app a per-log confidence signal to downgrade CP-based findings (roadmap riskiest assumption) | **No** after M2 — app and UI build on it |
| D3 | `rules/encounters/<instance>.json`: `{instance: {id, name}, encounters: {"<encounter id>": {name, abilities: {"<spell id>": {name, tag}}}}}`, tag ∈ `avoidable` / `tank` / `unavoidable`. Matched by spell ID only; absent = unclassified, not avoidable. The oracle loads every file in the folder | Matching by name | Exact; variants (Stalagmite Upheaval has two IDs) listed explicitly | **No** — shared Python/TS contract, grows per boss |
| D4 | Raid members of a pull = the player GUIDs of the `COMBATANT_INFO` lines inside that pull | Anyone who dealt or took damage | One clean definition for metrics 10 and 11; 10 per pull on the fixture | Yes |
| D5 | `avoidable_hits: {<ability name>: {me, raid_median, raid_max}}`, counting damage events (periodic ticks each count) from creatures onto members, for spell IDs tagged `avoidable` for this encounter; median and max over all members including zeros; a key exists only if some member was hit. Spell IDs sharing a name merge into one key | Collapsing ticks into applications | Cross-raid comparison without needing aura grouping | Yes until M2 copies it |
| D6 | `raid_rank: {rank, of}` by total damage to the boss over the whole pull; pets folded into owners via the advanced block's `ownerGUID`; damage events = `SPELL_DAMAGE`, `SPELL_PERIODIC_DAMAGE`, `RANGE_DAMAGE`, `DAMAGE_SHIELD` (amount at index 31), `SWING_DAMAGE` (index 28), never `SWING_DAMAGE_LANDED` | DPS while alive | Dying costs rank, which is the point | Yes until M2 copies it |
| D7 | `deaths: [{at_s, killing_blow, recap: [{dt, ability, spell_id, amount}]}]`, one entry per player death in the pull; recap = creature `SPELL_DAMAGE`, `SPELL_PERIODIC_DAMAGE` and `SWING_DAMAGE` (ability `Melee`, `spell_id` null) on the player in the 6 s up to the death; `killing_blow` = last recap entry. Replaces `death_recap`; `died_at_s` stays | First death only | Battle-rezzes allow a second death; `spell_id` lets the app apply D3 tags | Yes until M2 copies it |
| D8 | `fixtures/oracle.baseline.json` is today's output, frozen; `oracle/diff_oracle.py <old> <new>` prints every changed, added and removed leaf by path. Kept in the repo for later oracle fixes | Eyeballing two JSON files | Arnau reviews only what moved | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Baseline snapshot and oracle diff script](tasks/T01-baseline-diff.md) | S | done | — | no |
| T02 | [Whole-log CP model and per-pull cp_check](tasks/T02-cp-model.md) | M | done | T01 | no |
| T03 | [Encounter rules file and cross-raid avoidable hits](tasks/T03-rules-avoidable.md) | M | done | T01 | no |
| T04 | [Raid rank by boss damage](tasks/T04-raid-rank.md) | S | done | T03 | no |
| T05 | [Deaths with creature melee and killing blow](tasks/T05-deaths.md) | S | done | T01 | no |
| T06 | [Arnau's WCL review and M1 close-out](tasks/T06-review-close.md) | S | done | T02, T03, T04, T05 | **yes — human only** |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

T02–T05 all edit `oracle/reference_metrics.py`; run them one at a time.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- After each oracle change: `npm run oracle` exits 0 (new keys show as not implemented).
- Each task that changes a metric updates its line in HANDOFF.md §5 to match the oracle.
- No raid member names in any committed file.
- No change under `src/` (M2's job).

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| A fix silently changes a headline value | `diff_oracle.py` against the baseline shows changes outside the keys the task names | Stop; explain the change in the task's As built or revert it |
| CP check passes by luck of the 5-CP cap | Arnau finds a `cp_when_ready` that WCL contradicts in T06 | Record in HANDOFF §7; keep CP-gated findings INFO (roadmap fail response) |
| Rank disagrees with WCL because of a pet or guardian not folded | T06 rank differs from the WCL damage-done order | Fix the fold in Python, regenerate, re-check that pull |

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| None open | — | — |

## Found while working

- (T02, won't fix) The CP rule now lives twice in `reference_metrics.py`: the whole-log pre-walk
  and the per-pull loop. They agree today (197/197). M2 should implement it once in TS.
- (T02, moved to T06) T02 changed no `cp_when_ready` value, so T06 has no CP-at-ready changes to
  review against WCL. Only `cp_check` is new.
- (T03, won't fix) `avoidable_hits` assumes every pull has `COMBATANT_INFO` and that the player is
  among them: with none, `statistics.median` raises; without the player, `me` is silently 0. Both
  hold on the fixture. M2's TS core should treat either case as a parse error, not a zero.
- (T04, won't fix) `raid_rank` has the same assumption: without the player in `COMBATANT_INFO`,
  `raid_dmg[ME]` raises `KeyError`. Same M2 handling as above.
- (T05, won't fix) `taken` only sees events inside the pull's slice, so a death less than 6 s after
  `ENCOUNTER_START` would lose pre-pull damage from its recap. This can't happen on the fixture.
  M2 should decide whether the recap window can reach before the pull.

## Changes

- 2026-12-15: Plan created from the grill-me interview.
- 2026-12-15 (T05): Verify (agent) 3 expected a `Melee` entry in some recap (`print(ok, m > 0)` →
  `True True`). It could not pass on the fixture: only 3 creature melee hits on the player in the whole
  log, none within 6 s before a death. Now it expects `True 0`, backs that with a log scan printing
  `3 0`, and adds a grep for the melee branch. Arnau chose this.
