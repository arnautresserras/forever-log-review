---
id: T08
title: Guide tags for the rest of the tier
status: done
size: S
depends_on: [T07]
---

# T08 — Guide tags for the rest of the tier

## Outcome

Every Barrow Deeps, Hyjal Summit and Onyxia boss with a described damage ability has tags approved by
Arnau, marked as coming from a guide.

## Context files

- `docs/plans/implemented/011-m9-encounter-coverage/reference/guide-tags.md`: the drafts and the boss units.
- `rules/encounters/barrow-deeps.json`.
- `src/specs/deep-sub/rules.ts` (the format), `scripts/rules.ts`.

## Changes

- First, show Arnau the draft tables and settle every **ask** row. Update `guide-tags.md` with his
  answers, so no row says "ask".
- `barrow-deeps.json`: add Well of Sorrow, Del'lynar Songwood, Ravus and Darlissa (`bosses`: Ravus,
  Darlissa), Sonya Darkhallow and Umbrinoth, keyed by name.
- New `rules/encounters/hyjal-summit.json` (`instance.name` "Hyjal Summit") and
  `rules/encounters/onyxias-lair.json` ("Onyxia's Lair"), encounters keyed by name. Leave `instance.id`
  out while no log shows it, and make it optional in the loader types.
- Tags go under `guide` with the boss page as `source`; `abilities` stays `{}` (D7). Time-Lost Battalion
  gets `bosses`: Vaelorian, Basaltus, Astraea.
- New `scripts/encounters.test.ts`: every tag in every rules file is `avoidable`, `tank` or
  `unavoidable`; every `guide` entry has an `https://` source; every `abilities` key is numeric.

## Verify (agent)

1. `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`: all exit 0.
2. `grep -c "ask" docs/plans/implemented/011-m9-encounter-coverage/reference/guide-tags.md`: only the legend line is
   left.
3. `npx vitest run --root . scripts/encounters.test.ts`: passes, and covers the three rules above.
4. A script or test lists every row of `guide-tags.md` and finds the same boss, ability and tag in the
   JSON files.
5. `npm run oracle -- --strict` with `FIXTURE=$F17`: exits 0, and `diff_oracle.py` reports 0 changed.

## Verify (human)

- Arnau reads the final tables in `guide-tags.md`. Pass: he agrees with every tag for a rogue.

## As built

- Rotting Spit and Detonate stay untagged, as Arnau agreed, so Gharalis the Abyssal has no entry.
- `scripts/encounters.test.ts` also asserts that a name key equals the encounter's `name`, and that no key is
  in two files.

## Verification log

- 2026-12-22 task-verifier: PASS against e65a13b, all 5 agent criteria (48 table rows, 48 `guide` entries).
- 2026-12-22 human check: PASS. Arnau read the tables in `guide-tags.md` and agrees with every tag.
