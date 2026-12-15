---
id: T06
title: Pull card
status: done
size: M
depends_on: [T05]
---

# T06 — Pull card

## Outcome

`#pull-<n>` shows that pull's card as in the canvas: KPIs, the alive-segments bar with death and
rez markers, one article per fired finding with its evidence, and a side column with uptimes,
damage share and passed checks. Prev/next and back links move around the night.

## Context files

- `docs/plans/implemented/004-m3-review-ui/reference/design-pull-card.html`: the layout to follow.
- `src/app.tsx`, the stylesheet, `src/summary.ts` (T05).
- `src/specs/deep-sub/report.ts` (`Pull`), `src/specs/deep-sub/findings.ts`,
  `src/specs/deep-sub/rules.json`.
- `docs/HANDOFF.md` §5 (what each key means) and §7 (caveats).

## Changes

- **Routing:** hash routing (plan "Routing and storage"). `#pull-<n>` renders the card;
  `← Night summary` clears the hash; prev/next links go to the neighbouring pulls; an unknown
  pull number falls back to the summary. Browser back works.
- **Card header:** pull number and boss, the outcome line (kill or wipe at `duration_s`, deaths
  and rez), and the tier chips with counts.
- **KPI tiles:** DPS while alive, raid rank, first Death Mark (with the rule's limit and guide
  value from `rules.json`), and Death Mark casts / possible with the upper-bound caveat and the
  time dead.
- **Alive bar:** drawn from `alive_segments`. A death marker sits at each `deaths[].at_s`,
  labelled with its killing blow; a rez marker sits at each later segment's start, labelled with
  the time dead. Under it, keep the canvas's dashed "Cast timeline … (M5)" placeholder.
- **One article per finding,** FIX first, then WATCH, then INFO, each with the evidence from
  the report:
  - `dm-wait` and `rupture-while-dm-ready` share one article when both fire. It has a wait
    table with columns #, waited, at ≥4 CP (`ready_4cp_s`), CP at ready, Rupture and casts
    while ready. The values that trip a rule are highlighted.
  - `avoidable-death`: the killing blow, the recap, and the `avoidable_hits` table (you, raid
    median, raid max) with the "each tick counts; zeros included" note. When `at_s` is under
    the recap window, add the HANDOFF §7 note that the recap starts at the pull.
  - `deadly-drop-in-melee`: each drop with its time, cause and time off, plus the average
    stacks and % at 5.
  - The others give a one-line explanation using values from the report and thresholds from
    `rules.json`. The Ghostly Strike and casts-vs-possible INFO articles carry their HANDOFF §7
    caveats.
- **Side column:**
  - uptime bars with the 90% line on the bleed auras (from `rules.json`);
  - damage share bars;
  - a "Passed" list: each checked rule that did not fire, with its value and limit, plus
    `cp_check` matched/total for the pull.
- **Zero alive time:** a pull with `alive_s == 0` shows "—" for rates and no uptime bars.

## Verify (agent)

1. `npm run build` exits 0.
2. `grep -rnE "\b(90|1\.5)\b|≥ ?3 s|>6 s|> ?5%" src/*.tsx src/summary.ts` prints no hits for
   rule thresholds typed into copy. Inspect any hits.
3. `grep -rn "alive_segments\|ready_4cp_s" src/*.tsx` finds both keys used in the card.
4. `npm run typecheck && npm run lint && npm test` exits 0, and `git ls-files fixtures` prints
   nothing.

## Verify (human)

- Run `npm run dev`, drop the fixture and open pull 14, with the canvas's *Pull 14 card* next
  to it. Pass on these points:
  - The layout matches.
  - The alive bar shows the death at 66.1 s and the rez at the second segment's start.
  - The wait table has the `ready_4cp_s` column.
  - Every number equals `fixtures/oracle.json` pull 14.
- Open pull 6 (no death) and pull 1 (died to Rime Slam). Pass:
  - pull 6 shows "survived" and no death article;
  - pull 1 shows no `avoidable-death` article (plan D6).
- Use prev/next through all pulls, then the browser back button. Pass: each step lands where
  expected.

## As built

- The card's copy lives in a pure `src/card.ts` (like `summary.ts`). `src/pull.tsx` renders it and reads `alive_segments` and `ready_4cp_s` from the pull directly. `summary.ts` now exports its `sum`, `f1`, `plural`, `range` and `and` helpers.
- The `avoidable-death` article also shows each qualifying death's recap as a table (time before death, ability, damage, tag).
- When `dm-wait-near` fires but neither FIX wait finding does, its article carries the wait table.
- The canvas's Passed line "Every Death Mark at 5 CP with bleeds up" is left out because it is not a finding rule.

## Verification log

- 2026-12-15 task-verifier against c3fc91d (uncommitted working tree): PASS, criteria 1–4. Human checks pending.
- 2026-12-15, human (Arnau): PASS on the live site at f1254b8. Pull 14 layout and numbers, pulls 6 and 1, navigation.
