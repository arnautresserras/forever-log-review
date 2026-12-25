---
id: T09
title: Pull card and registration
status: done
size: M
depends_on: [T08]
verifier: default
---

# T09 — Pull card and registration

## Outcome

Dropping the hunter's log in the app reviews, saves and shows the Beast Mastery pulls, each with its card.

## Context files

- `src/specs/enhancement/card.ts` and `index.ts`: the pattern; `src/specs/index.ts`
- `src/specs/spec.ts`: `SpecModule`, `SummaryContent`, `CardContent`; `src/specs/shared-articles.ts`: `castsArticle`
- `src/card.ts`: `buildCard`
- `src/pull.tsx`: `Side`
- `src/specs/beast-mastery/`
- `scripts/golden.test.tsx`; `scripts/fetch-icons.ts`; `scripts/icons.test.ts`; `scripts/enhancement-card.test.tsx`; `scripts/bench.ts`

## Changes

- `beast-mastery/card.ts` and `index.ts`, registered as `beast-mastery` (D1: **not reversible** once stored).
- "DPS while alive" is `pet.dps_alive`, and the damage share bars are % of that same total: each ability's share times
  `1 − (damage_pct + hawk_damage_pct) / 100`, plus a "Pet" and a "Hawks" bar, largest first (D12). Add an optional part to
  the contract for it; the other specs pass none. A pull with no pet damage shows no such bar.
- Tiles after DPS and raid rank (Arnau): Auto Shot gaps in s/min, hawk slot idle in s/min, Serpent Sting %.
- Uptime bar: the real Serpent Sting %, red only when `sting-uptime` fires, with no limit line (D18).
- No "Not judged" table (D16).
- Articles, one per kind:
  - `auto-shot-gaps`: the five longest gaps, with start and length, and how many there were in all (Arnau).
  - `sting-uptime`: judged and real %, and the time down without the mana for it.
  - `cooldown-held`: each hold at the limit or over, with spell, ready time, affordable seconds and whether it was used at all.
  - `hawk-idle` and `aimed-idle`: idle seconds with the mana for it, of the boss time.
  - `pet-death`: each death's time, its killing hit and when the pet came back, if it did (D13).
  - `pet-idle`: each gap at the limit or over.
  - `aimed-mana`: top-rank casts and the mana they cost. The rank 1 tip (75 mana) shows only when
    `aimed_idle_s["75"] − aimed_idle_s["310"]` is 5 s or more, and names those seconds (D15, Arnau).
  - `casts-vs-possible`: Summon Hawk + Arcane Shot as one entry, Aimed Shot, Bestial Wrath, Rapid Fire, Blood Fury, and
    Blackhand's Breadth only if used in any pull of the night (Arnau).
- `unchecked`: `sting-uptime` when `judgedStingPct` is undefined.
- `newLife`: "Battle-rez" and "battle-rezzed", as Deep Sub.
- `summary` gets what the type needs, with the Auto Shot gap tile; T10 finishes the night summary.
- Icons: `fetch-icons.ts` also reads the hunter's rules, and names Hunter, Beast Mastery, Pet, Hawks, Auto Shot, Trueshot Aura, each
  Aspect, Feign Death, Dismiss Pet, Dark Rune, and the other spells the hunter casts in the two raid logs. Run
  `npm run icons` (network: spell IDs only) and commit the result.
- Goldens for `test-logs/beast-mastery/*.txt`, in `test-logs/golden/beast-mastery/`.

## Verify (agent)

1. Players are listed right: tests for a Beast Mastery hunter, one with a Beast Mastery and a Marksmanship pull (listed), one with
   only Marksmanship pulls (not listed), and a hunter with no talents in the log who casts Bestial Wrath (listed).
2. Pages render for every Beast Mastery log: `npm test` — exits 0; the new goldens hold no `NaN` or `undefined`, and `other-build`
   has no card for its Marksmanship pull.
3. DPS and shares agree: on the sim, DPS 764.3 and bars that add up to 100 ±0.5, with Pet 28.8 and Hawks 5.6.
4. The rank 1 tip and the trinket show only when they should: tests with the difference at 5.0 and 4.9 s, and with the trinket used
   in one of two pulls and in none.
5. A stored hunter night shows as the dropped log did: a test that builds the card from `toRecords` output.
6. No name falls back to the question mark: a test that every icon name the hunter's rules and card use is in `src/icons.json`.
7. The other specs did not move: `git status --short test-logs/golden` — only new files under `golden/beast-mastery/`.
8. `npm run typecheck`, `npm run lint`, `npm run build`, `npm run oracle -- --strict` — each exits 0.

## Verify (human)

- **Before any push.** With `npm run dev`, Arnau drops `fixtures/WoWCombatLog-121426_211114.txt`, picks the hunter and opens pulls
  5, 10 and 12, then `fixtures/split-raid.txt`, pulls 4 and 7. Pass: the numbers match `fixtures/beast-mastery-review.md`, the
  feign in pull 5 reads as a feign, the pet lane and the holds read clearly, and nothing looks like a mistake that isn't one.
  Then a rogue's card from the same log looks as before.

## As built

- With no boss time, `unchecked` also lists the hold, gap and idle kinds, as Enhancement's card does.
- The 5 s of the rank 1 tip and the trinket list are in the rules config (`tip_min_s`, `trinkets`).
- First Aid now has an icon, so it no longer shows the question mark on a rogue's card in the raid log; the private golden was updated for that alone.

## Verification log

- 2026-12-24 PASS (default model), 0 gaps
- 2026-12-25 closed by Arnau; no separate result of the open checks was given
