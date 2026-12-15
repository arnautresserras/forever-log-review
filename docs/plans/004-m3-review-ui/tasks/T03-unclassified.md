---
id: T03
title: Unclassified abilities
status: done
size: S
depends_on: []
---

# T03 — Unclassified abilities

## Outcome

`unclassifiedAbilities(facts, encounters)` lists, per encounter, the creature spells that hit raid
members but have no entry in that encounter's rules. Each comes with a paste-ready JSON line.

## Context files

- `src/core/parse.ts`: `Facts`, `Ev`, `Encounter`.
- `src/core/pull.ts`: `pullEvents`, `raidMembers`.
- `src/specs/deep-sub/rules.ts`: the `EncounterRules` shape. Don't import it into the core;
  declare the minimal shape needed.
- `rules/encounters/barrow-deeps.json`.
- `scripts/make-test-logs.ts`: `S.frostBreath` (1300001) already hits the rogue in some
  scenarios and is unlisted.
- `scripts/test-logs.test.ts`: the pattern for tests over `test-logs/`.

## Changes

- New `src/core/unclassified.ts` exporting `unclassifiedAbilities(facts, encounters)`:
  - **Input:** `encounters` is `Record<string, {abilities: Record<string, unknown>}>`.
  - **Output:** `{encounterId, encounter, spells: [{spellId, name, hits, pulls}]}[]`.
    - It holds encounters that have at least one such spell, in first-pull order.
    - `spells` is sorted by `hits` descending.
    - `pulls` counts the distinct pulls in which the spell hit.
  - **What counts as a hit** (plan D8): a `SPELL_DAMAGE` or `SPELL_PERIODIC_DAMAGE` event that
    meets all of these:
    - it is inside a pull;
    - its source GUID starts with `Creature-` or `Vehicle-`;
    - its destination is among the pull's raid members (`COMBATANT_INFO`);
    - its spell ID is not a key in `encounters[enc.id].abilities`.

    An encounter with no rules at all lists every such spell.
  - Export `snippetLine(spell)`. It returns `"<id>": { "name": "<name>", "tag": "unavoidable" }`,
    valid inside the `abilities` object of `rules/encounters/*.json`.
- New `scripts/unclassified.test.ts`. On the synthetic logs that use `frostBreath`, assert:
  - Frost Breath is listed with its hit count;
  - no listed spell ID is in `barrow-deeps.json`;
  - `snippetLine` output, wrapped in `{}`, parses as JSON.

## Verify (agent)

1. `npm test -- scripts/unclassified.test.ts` exits 0.
2. `grep -rnE "from '\.\./specs|from '\.\./\.\./src/specs|document|window" src/core/unclassified.ts`
   prints no hits (roadmap D4).
3. On the fixture, run the function through a throwaway Node script. Parse with `createParser`,
   load rules with `scripts/rules.ts`, call it, and print the number of listed spells. It prints
   `0`: every creature spell hitting the raid in the fixture is classified, which was checked
   during planning. Delete the script afterwards.
4. `npm run typecheck && npm run lint && npm test` exits 0, and `git ls-files fixtures` prints
   nothing.

## Verify (human)

none

## As built

## Verification log

- 2026-12-15, task-verifier vs ebcc544: PASS (criteria 1–4; fixture prints 0, 7 with empty rules).
  It noted that encounters were ordered by their first unclassified hit, not their first pull.
  Fixed afterwards; typecheck, lint and test are green again.
