---
id: T10
title: Night summary and History
status: done
size: S
depends_on: [T09]
verifier: default
---

# T10 — Night summary and History

## Outcome

The night summary and History read right for a hunter: the same DPS as the card, one casts column for the shared slot, and no red
number without a finding.

## Context files

- `src/summary.ts`: `PullRow`, `BossSection`, `pullRow`, `section`
- `src/night.tsx`: `ReviewedRow`, `NotReviewedRow`, `Pulls`
- `src/specs/spec.ts`: `SummaryContent`
- `src/specs/beast-mastery/index.ts`, `findings.ts`; `src/specs/enhancement/index.ts`: `summary`
- `scripts/golden.test.tsx`

## Changes

- The DPS column shows the card's number, pet and hawks included (D12), through the same contract part as the card.
- The casts column (Arnau): Summon Hawk plus Arcane Shot over the one slot's possible count, headed "Hawk + Arcane casts" with the
  Summon Hawk icon. The contract lets a spec name the column and give its two counts; the other specs' column is unchanged.
- The Serpent Sting column shows the real %, red only when `sting-uptime` fires in that pull (D18).
- The boss tile (Arnau): "Auto Shot gaps", the gap seconds of all the boss's pulls over their boss minutes, as "19.2 s/min"; "—" with
  no boss time.
- History lists the hunter's own findings with the Hunter crest. Change code only if it does not already.

## Verify (agent)

1. The table agrees with the card: a test on `sim-beast-mastery.txt` — DPS 764.3 in both, and a casts column of 20/≤30.
2. Red follows the finding: a test with a real uptime under 80% and a judged one over it — not red; and with both under — red.
3. The tile weighs pulls by boss time: a test with two pulls of different length.
4. Another build is never judged: the `other-build` golden shows "Marksmanship · not reviewed" with its avoidable hits, no link to
   that pull, and score, tile and strips from the other pull alone.
5. Real data holds together: a script or test run for the player who casts "Bestial Wrath" in `fixtures/split-raid.txt` (keep the name
   out of the report) — 10 pulls, 4 kills, 4 bosses, no `NaN`.
6. The other specs did not move: `git status --short test-logs/golden` — nothing outside `golden/beast-mastery/`.
7. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- Arnau drops both raid logs as the hunter in `npm run dev` and looks at the night summary and History. Pass: a feign in the alive
  bar is not read as a death, and every red number has a finding behind it.

## As built

- The gap tile (T09) and History needed no code change; both got tests.

## Verification log

- 2026-12-24 PASS (default model), 1 gap fixed
- 2026-12-25 closed by Arnau; no separate result of the open checks was given
