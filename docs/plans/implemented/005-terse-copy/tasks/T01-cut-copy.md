---
id: T01
title: Cut the summary and card copy
status: done
size: M
depends_on: []
---

# T01 — Cut the summary and card copy

## Outcome

The night summary and the pull card show labels, numbers and evidence only. The one caveat left
is "≤" in front of possible cast counts. HANDOFF §7 and BRIEF match.

## Context files

- `docs/plans/005-terse-copy/plan.md`: decisions D1–D3.
- `src/summary.ts`, `src/night.tsx`: night summary.
- `src/card.ts`, `src/pull.tsx`: pull card.
- `src/styles.css`: `.kpi-sub`, `.label-sub`.
- `docs/HANDOFF.md` §7, `docs/BRIEF.md` line 40, `docs/plans/ROADMAP.md` Changes.

## Changes

- `src/summary.ts`:
  - Remove `Kpi.sub` and every KPI `sub`, and `median` if it becomes unused.
  - Remove `FindingRow.sub`, `KindView.sub` and every `views[kind].sub`.
  - Evidence keeps its numbers only. `ghostly-strike-late` drops the "Pressing it late…"
    sentence. `casts-vs-possible` becomes `${casts} of ≤${possible}`.
  - Remove `BossSection.chartNote` and `uptimeNote`, and `Summary.footer`.
  - The intro `sub` drops "Advanced Combat Logging on".
  - `PullRow.possible` gets the "≤" prefix.
- `src/night.tsx`:
  - Remove the `kpi-sub` and `label-sub` spans.
  - Remove the chart hint, the chart note, `tierNote` and its hint, the pulls hint, the
    unclassified "Creature spells…" hint and the footer.
  - Keep `legend` (D3) and the unclassified paste line, shortened to "Paste into
    `{target}`, then fix wrong tags."
- `src/card.ts`:
  - Remove `CardKpi.sub`. The Death Mark casts KPI `of` becomes ` / ≤${possible}`.
  - Remove `Article.notes`, `DeathEvidence.note`, `Card.uptimeNote` and `Card.cpCheck`.
  - Article bodies keep evidence only:
    - Waits: no body; the wait table is the evidence.
    - `late-first-dm`: "Late in N of M pulls on {boss} ({range} s)."
    - Death: the killing blow line without "It is tagged …".
    - Tank hit: the hit list only.
    - Deadly: "N of M drops in melee: {list}."
    - Energy: "X s capped of Y s alive.", plus " N energy wasted." when above 0.
    - Bleed: no body.
    - `dm-wait-near`: the wait list without "Under the … FIX limit."
    - Shank: "N gaps; worst X s."
    - `casts-vs-possible`: each count shown as `casts/≤possible`.
  - `passedLines` returns the `label` from `rules.spec.findings` for each non-INFO kind that did
    not fire (D1).
  - `aliveNote` becomes `{alive}/{duration} s`.
- `src/pull.tsx`: remove the `kpi-sub` span, the notes, the death note, the uptime note and the
  CP check line, and the M5 timeline placeholder with its `.placeholder` style (D1).
- `src/styles.css`: remove `.kpi-sub` and `.label-sub`, and any other rule left unused.
- `docs/HANDOFF.md` §7: the heading drops "put them in the UI, don't hide them". A line says the
  UI shows only "≤" on possible casts (plan 005 D2). The caveats stay listed.
- `docs/BRIEF.md` line 40: caveats are documented in HANDOFF §7; the UI marks possible casts
  with "≤".
- `docs/plans/ROADMAP.md` Changes: one line recording D2.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.
2. `grep -nE "kpi-sub|label-sub|chartNote|uptimeNote|cpCheck|notes:|footer" src/summary.ts src/card.ts src/night.tsx src/pull.tsx`
   prints no hits, and `grep -nE "kpi-sub|label-sub" src/styles.css` prints none either. (`src/app.tsx` keeps its version · commit footer.)
3. `grep -rnE "goes here|upper bound|ceiling|Advanced Combat Logging on|inferred|clipped|procs included|guides disagree" src/summary.ts src/card.ts src/night.tsx src/pull.tsx`
   prints no hits.
4. `grep -c "≤" src/summary.ts src/card.ts` prints at least 1 for each file.
5. `grep -n "don't hide them" docs/HANDOFF.md` prints nothing.
6. `git diff --stat <base> -- src/core src/specs oracle rules scripts` prints nothing.

## Verify (human)

- Run `npm run dev`, drop the fixture and pick Karg. Pass:
  - the summary KPIs show label and value only;
  - the finding tables show no line under each label;
  - pull 14's findings show title and evidence only, and possible counts read "≤N";
  - nothing reads as wordy any more.

## As built

- `passedLines` still leaves out energy and bleed uptime in a pull with no alive time, as before:
  those rules are not checked there, so listing them as passed would be a new claim, not a cut.
- HANDOFF §7's first caveat also drops "Show it next to time spent not hitting the boss", which
  told the UI to show it.

## Verification log

- 2026-12-15, task-verifier against main (uncommitted tree): PASS. Agent criteria 1-6 pass; human check pending.
- 2026-12-15, Arnau: human check accepted (PR #2 merged, plan moved to implemented).
