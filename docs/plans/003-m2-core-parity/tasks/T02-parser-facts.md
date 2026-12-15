---
id: T02
title: Streaming parser, facts and typed errors
status: done
size: M
depends_on: [T01]
---

# T02 — Streaming parser, facts and typed errors

## Outcome

The core parses a log from text chunks into `Facts` for every unit, refuses a log without
advanced logging, detects the rogues, and the Deep Sub `buildReport(facts, guid, rules)` still
matches the pull identity keys on the fixture.

## Context files

- `src/core/line.ts`, `src/core/line.test.ts`: the line splitter this builds on.
- `src/core/report.ts`: current identity-key report (moves in this task).
- `scripts/oracle.ts`: reads the fixture via readline today.
- `oracle/reference_metrics.py`: top of file (event loading, `ME`, encounter slicing,
  `is_finisher`) and the field indexes it uses (`SPELL_ADV`, `SWING_ADV`, `ADV_LEN`, `r[-4]`…).
- `docs/HANDOFF.md` §4: log format and advanced block.
- `src/specs/deep-sub/rules.json`: from T01.

## Changes

- New `src/core/parse.ts`:
  - `class LogError extends Error` with `code` (plan D8) and optional `line` (1-based) and
    `pull`. Erasable syntax only: declare fields, assign them in the constructor.
  - `createParser()` returns `{ push(chunk: string): void, finish(): Facts }` (plan D1). It
    splits on `\r?\n`, carries a partial last line across chunks, skips empty lines, and
    counts lines for errors. A line `splitLine` rejects → `LogError('bad-line', line)`.
  - Each `COMBAT_LOG_VERSION` line is checked: unless field 2 is `ADVANCED_LOG_ENABLED` and
    field 3 is `1`, throw `LogError('advanced-logging-off', line)` (plan D2).
  - `Facts = { events: Ev[], encounters: Encounter[], players: Map<guid, name> }`. `Ev` is a
    typed record with `t` (seconds, computed as Python's `timestamp()`), `kind`, `src`, `srcName`, `dst`, `dstName`, and per kind the
    values the oracle reads: `spellId`, `spell`; `owner`, `powerTypes`, `curPower`,
    `powerCost` (advanced block on `SPELL_CAST_SUCCESS` and `SWING_DAMAGE`); `amount`
    (damage kinds, index 31 / 28 as in the oracle; `SPELL_ENERGIZE` `r[-4]`); `over` and
    `powerType` (`SPELL_ENERGIZE` `r[-3]`, `r[-2]`); `stacks` (`SPELL_AURA_APPLIED_DOSE` last
    field). Keep the kinds the oracle reads: `ENCOUNTER_START/END`, `COMBATANT_INFO`,
    `UNIT_DIED`, `SPELL_RESURRECT`, `SPELL_CAST_SUCCESS`, `SPELL_DAMAGE`,
    `SPELL_PERIODIC_DAMAGE`, `RANGE_DAMAGE`, `DAMAGE_SHIELD`, `SWING_DAMAGE`, `SWING_MISSED`,
    `SPELL_ENERGIZE`, `SPELL_AURA_APPLIED`, `SPELL_AURA_APPLIED_DOSE`, `SPELL_AURA_REMOVED`.
    Drop the rest (notably `SWING_DAMAGE_LANDED`).
  - `Encounter = { id, name, start, end, success, first, last }`, where `first`/`last` are
    inclusive indexes into `events`, sliced as the oracle does (a new start replaces an open one;
    an end without a start is ignored).
  - `players`: every `Player-` GUID seen as source or destination, with its name.
  - `findPlayer(facts, name)` → GUID of the first event whose source name equals `name`, as
    the oracle's `ME`; none → `LogError('player-not-found')`.
  - `detectRogues(facts, spells)` → `[{guid, name}]` for players with a `SPELL_CAST_SUCCESS`
    of any spell in `spells` (pass `rules.spec.detect_spells`), in first-cast order.
- New `scripts/rules.ts`: `loadRules()` → `{ spec, encounters }`, reading
  `src/specs/deep-sub/rules.json` and every `rules/encounters/*.json`, with encounters merged by
  encounter ID (plan D7).
- Move `src/core/report.ts` to `src/specs/deep-sub/report.ts` as
  `buildReport(facts, guid, rules)`, same keys as today. The report's `player` is
  `facts.players.get(guid)`.
- `scripts/oracle.ts`: stream the fixture with `createReadStream(…, 'utf8')` into the parser
  (no line array, no readline), then `findPlayer` → `buildReport`.
- Tests `src/core/parse.test.ts`, with fake names only: chunks split mid-line and between `\r`
  and `\n` give the same facts as one chunk; a header with `ADVANCED_LOG_ENABLED,0` on line 3
  throws code `advanced-logging-off`, line 3; a malformed line throws `bad-line`; slicing of two
  encounters plus an unmatched `ENCOUNTER_START`; `detectRogues` finds the Death Mark caster
  and not a mage; `findPlayer` on an unknown name throws `player-not-found`.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0.
2. `npx vitest run --root . src/core/parse.test.ts` passes, with at least 6 tests covering the
   cases listed under Changes.
3. `npm run oracle`: exits 0 and prints `mismatches 0 · … · unexpected 0`.
4. `test -e src/core/report.ts; echo $?` prints `1`. `grep -rn "readline" scripts/oracle.ts`
   prints no hits.
5. `grep -rnE "from '\.\./\.\./(app|main)|document\.|window\." src/core src/specs` prints no
   hits.
6. `git ls-files fixtures` prints nothing.

## Verify (human)

none

## As built

- `LogError(code, {line?, pull?, detail?})` instead of a positional line.
- The rules JSON shapes live in `src/specs/deep-sub/rules.ts` (types only).
- `buildReport` takes `_rules` with an eslint-disable until T04 reads it.

## Verification log

- 2026-12-15 task-verifier: PASS (6/6).
