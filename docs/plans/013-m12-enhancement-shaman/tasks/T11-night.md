---
id: T11
title: Night summary and History
status: done
size: S
depends_on: [T10]
verifier: default
---

# T11 — Night summary and History

## Outcome

The night summary and History read right for a shaman, including the pulls played in another build.

## Context files

- `src/summary.ts`: `PullRow`, `pullRow`, `section`, `outcome`
- `src/night.tsx`: `Pulls`, `Chart`, `Spark`, `Overview`
- `src/history-view.tsx`; `scripts/golden.test.tsx`

## Changes

- An other-build pull is a row in its boss's pull table: its number, "Restoration · not reviewed", what it died to, and its
  avoidable hits (the sum of `me` over `avoidable_hits`). No DPS, rank, uptime, casts, tier counts or "Open" link. The same
  for a rogue in another build (Arnau).
- It counts in "14 pulls, 14 wipes" and in the overview's pulls and kills, and nowhere else (D12). The per-pull chart, the
  finding strips and the score line leave it out, keeping real pull numbers.
- A boss played only in another build shows its rows, "—" for the score, and no finding tables (Arnau).
- Flame Shock is red below its limit in the pull table; Stormstrike casts are the casts column.
- History lists Enhancement's own findings, with the shaman crest.

## Verify (agent)

1. The row is right: the `other-build` golden shows "Restoration · not reviewed" with its avoidable hits and no link to that
   pull.
2. Counts are right on real data: a script or test run on `fixtures/WoWCombatLog-121426_211114.txt` for Gebe — 14 pulls and
   14 wipes, 10 of them scored, Died out of 10, and rows 9–12 "Restoration · not reviewed".
3. A boss with no pull in the spec renders: a test — rows, "—", no tables, no `NaN`.
4. Deep Sub is unchanged: `git status --short test-logs/golden` — nothing outside `golden/enhancement/`.
5. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- Arnau drops `fixtures/WoWCombatLog-121426_211114.txt` as Gebe in `npm run dev`. Pass: the four Restoration rows are clear
  at a glance and nobody would take them for bad pulls.

## As built

- A boss with no pull in the spec also drops the KPI tiles, the score table and the per-pull chart, and shows "—" for the tier
  counts in the overview: zeros there would read as a clean night.
- History and the Flame Shock and Stormstrike columns were right already; no code changed for them.

## Verification log

- 2026-12-23 PASS (default model), 0 gaps
- 2026-12-23 human check PASS (Arnau), with a Gebe log
