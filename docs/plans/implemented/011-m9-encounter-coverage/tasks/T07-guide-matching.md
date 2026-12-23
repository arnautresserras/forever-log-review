---
id: T07
title: Match guide abilities by name
status: done
size: M
depends_on: [T03, T06]
---

# T07 — Match guide abilities by name

## Outcome

An encounter without a known ID, and an ability without a confirmed spell ID, still get a guide's tag by
name, and the Unclassified panel turns such a match into a confirmed entry with one paste.

## Context files

- `oracle/reference_metrics.py`: `RULES`, `avoidable`, the `tank_hits` call.
- `src/specs/deep-sub/rules.ts`, `src/rules.ts` (`encounterSource`), `scripts/rules.ts`.
- `src/specs/deep-sub/damage.ts`, `findings.ts` (`avoidable-death`), `report.ts`, `timeline.ts`.
- `src/card.ts` (`deathEvidence`), `src/summary.ts` (`avoidableAbility`, `unclassifiedOf`).
- `src/core/unclassified.ts` (`unclassifiedAbilities`, `snippetLine`), `src/review.ts`.
- `scripts/unclassified.test.ts`, `scripts/make-test-logs.ts`.

## Changes

- File format (D7): an encounter's key is its ID, or its name when the ID is unknown. An encounter may
  have `guide: { "<spell name>": { "tag": …, "source": "<url>" } }` next to `abilities`.
- `rules.ts` gains `encounterRules(rules, id, name)` (ID, then name) and
  `tagOf(encounterRules, spellId, spellName)` (`abilities` by ID, then `guide` by name, else undefined).
  Every direct `rules.encounters[…]` and `abilities[…]?.tag` lookup goes through them. The oracle gets
  the same two functions.
- `avoidable_hits` merges by ability name as today, whether the match was by ID or by name.
- D8: `unclassifiedAbilities` still lists a spell that only `guide` matches. `UnclassifiedSpell` gains
  optional `tag`, and `snippetLine` writes it instead of `unavoidable`. `src/core/` stays free of spec
  imports: pass it the lookup as an argument.
- `encounterSource` finds an encounter by ID or name. For one keyed by name, the panel's target line also
  says to replace the name key with the ID.
- `make-test-logs.ts`: scenario `guide-tags`, encounter 9002 "Testguide", with a name-keyed rules entry in
  `rules/encounters/test-guide.json`: "Test Pool" `avoidable` and "Test Slam" `tank`, with test URLs.
  Its names start with "Test", so no real encounter can match it.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. `npm run test-logs`, then `npm run oracle -- --strict` with `FIXTURE=$F14` and with `FIXTURE=$F17`:
   both exit 0. `diff_oracle.py` before and after: 0 changed on both.
3. `test-logs/guide-tags.oracle.json` has "Test Pool" in `avoidable_hits` and one "Test Slam" in
   `tank_hits`.
4. Tests assert that an ID entry wins over a `guide` entry of the same name, that the panel lists "Test
   Pool" with tag `avoidable`, and that its snippet parses as JSON.
5. `grep -rnE "rules\.encounters\[" src`: hits only in `src/specs/deep-sub/rules.ts`.

## Verify (human)

None.

## As built

- `test-guide.json` also lists a second "Test Pool" ID as `unavoidable`, so the oracle comparison covers an
  ID entry winning over `guide`.
- `encounterSource` calls the pure `sourceIn` in `src/summary.ts`, because Node tests cannot import
  `src/rules.ts` (`import.meta.glob`).
- `nightName`, `reviewNights` and their callers pass the encounter's name too.

## Verification log

- 2026-12-22 task-verifier: PASS against 701afa4, all 5 agent criteria. The implementer also opened the
  panel in Chromium on a scratch copy of `guide-tags` with a Garrote cast added (the scenario's rogue
  casts no detect spell): the tags and the key to replace show, with no console errors. Bench median 704 ms.
