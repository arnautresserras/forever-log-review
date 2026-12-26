---
id: T04
title: Extra rows
status: done
size: M
depends_on: [T03]
verifier: default
---

# T04 — Extra rows

## Outcome

The comparison of an Enhancement or Beast Mastery pull has its four extra rows (D3), in the data and on the card.

## Context files

- `src/wcl/compare.ts`
- `src/similar.tsx`: `formatOf`, `nameOf`, `GROUPS`, `Rows`, `worseThanAll`
- `src/specs/spec.ts`: `SpecModule`
- `src/specs/enhancement/`: `index.ts`, `findings.ts`; `src/specs/beast-mastery/`: `index.ts`, `findings.ts`, `score.ts`
- `scripts/wcl-compare.test.ts`, `scripts/similar.test.tsx`

## Changes

- `CompareRules` gains `extras: Record<string, { label: string; icon: string; unit: string; better: 'up' | 'down'; judged: boolean }>`, and `steps` gains
  `extra`. Only a judged row may have a step.
- `SpecModule` gains an optional hook that gives a pull's value for each extra, or null when unknown. It is told whether the pull is the player's
  own or a kill, for D4. Deep Sub has neither hook nor extras.

| Spec | Row | Value | Judged |
|---|---|---|---|
| Enhancement | Longest Stormstrike hold, s | greatest `held_s` in `stormstrike_holds` | yes |
| Enhancement | Longest Windfury gap, s | `windfury.longest_gap_s`; null for a kill with 0 procs (D4) | yes |
| Enhancement | Flurry uptime, % | `self_uptime_pct.Flurry` | no |
| Enhancement | Mana at the end, % | `mana.end_pct` | no |
| Beast Mastery | Pet idle, s per minute | sum of `pet.idle_gaps` over boss minutes | yes |
| Beast Mastery | Aimed Shot unused, s per minute | as the `aimed-idle` finding measures it: share its function | yes |
| Beast Mastery | Pet and hawk damage, % | `pet.damage_pct` + `pet.hawk_damage_pct` | no |
| Beast Mastery | Hunter's Mark uptime, % | `support.hunters_mark_pct`; null for a kill with no mark event | no |

- A kill with no Hunter's Mark event may have been marked throughout, so it is unknown, not 0%.
- On the card, judged extras are in "Gameplay" after the score items, and can be marked worse than every kill. The others are in "Context, not
  judged", never marked. An extra resting on fewer kills than were compared says so under "Used by", as "3 of 5".
- `wcl-gaps.ts` takes `SPEC`. Until T05's ruling the steps stay empty, so no extra gives a note.

## Verify (agent)

1. Nothing else broke: `npm test`, `npm run typecheck`, `npm run lint` — all pass.
2. Rows are right: `scripts/wcl-compare.test.ts` has a case for each of the eight, and for a kill without procs left out of the median while
   the pull's own gap shows.
3. Only judged rows can give a note: a test puts the pull far behind on every extra, with steps for the judged ones, and gets notes for those alone.
4. The card says how many kills a row rests on, and shows both groups: cases in `scripts/similar.test.tsx`.
5. Every extra has a real icon: a test that each `extras` icon is a key of `src/icons.json`.
6. Deep Sub is unchanged: `git status --short test-logs/golden` lists no Deep Sub file; those are at the top level.
7. The script runs for both: `npm run wcl-gaps` with `SPEC=enhancement` on `fixtures/merged-raid.txt`, pull 1, and `SPEC=beast-mastery` on
   `fixtures/split-raid.txt`, pull 1 — each prints the four extra rows and at most one dropped kill. Needs `.env.local`.

## Verify (human)

- none

## As built

- A Beast Mastery pull with no pet out has no idle gaps, so Pet idle is unknown there, not 0. Its own pull shows "—" too.
- A unit other than % is in the row's label, as for the score items; % is on the value.
- `gaps-*.json` names the spec for all but Deep Sub, so two specs do not overwrite each other.

## Verification log

- 2026-12-26 PASS (default), 0 gaps fixed
