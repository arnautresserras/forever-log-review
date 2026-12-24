---
id: T04
title: Gap table, mock and gate
status: todo
size: S
depends_on: [T03]
verifier: default
---

# T04 — Gap table, mock and gate

## Outcome

Arnau has seen real gaps on his own pulls and a mock of the card section, and has ruled on both. The remaining tasks are written.

## Context files

- `fixtures/wcl/gaps-*.json`: T03's output
- `src/pull.tsx`: `PullCard` and `Finding`, for the structure and class names the mock must match
- `src/specs/deep-sub/rules.json`: `findings`
- `docs/plans/015-m8-player-comparison/plan.md`: "After the gate"

## Changes

- Run `npm run wcl-gaps` for the four boss kills in `fixtures/merged-raid.txt`, its longest Khalith wipe, and one Chillhowl wipe of 14
  December.
- Write `fixtures/wcl/gate.md` (local, never committed): one table per pull with every row, and for each row the existing finding
  that covers it, if any. List: T02's explained differences, how deep each search went and what it cost, and proposed WATCH
  thresholds with how often each would fire on these six pulls.
- Build the mock as one HTML file, `fixtures/wcl/mock.html`, with the Chillhowl kill's real numbers: the "Top players" section below the
  findings, and their timeline under the pull's own with a switch between the five. Also show: before the first login, loading,
  3 kills found, none found, limit reached.
- After the ruling, copy the approved mock to `docs/plans/015-m8-player-comparison/reference/` with invented names and report codes,
  record the rulings in `plan.md`, and write the remaining task files.

## Verify (agent)

1. The gate material is complete: `ls fixtures/wcl/gate.md fixtures/wcl/mock.html` — both exist; `gate.md` has six pull tables and a
   proposed threshold for each row that no finding covers.
2. The numbers shown are the computed ones: five values picked from `mock.html` equal the Chillhowl gaps JSON, rounded.
3. No real data is committed: `git ls-files fixtures` prints nothing, and no name or report code from the gaps JSON files appears in
   `docs/`.

## Verify (human)

- Arnau reads `fixtures/wcl/gate.md` and opens `fixtures/wcl/mock.html`. Pass: he has ruled on
  - rows that look wrong or are not worth showing;
  - the WATCH threshold of each row, or none;
  - whether item level needs the History format change listed under "After the gate";
  - the layout and each state in the mock;
  - WCL's API terms (plan, Open questions).

## As built

## Verification log
