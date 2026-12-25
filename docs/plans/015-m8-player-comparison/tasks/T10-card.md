---
id: T10
title: The "Best similar kills" card
status: done
size: M
depends_on: [T09]
verifier: default
---

# T10 — The "Best similar kills" card

## Outcome

A Deep Sub pull card ends with the approved "Best similar kills" card, working from login to result.

## Context files

- `reference/design-similar-kills.html`: the approved mock. Open it in a browser, its top bar switches the states; don't read its source
- `src/pull.tsx`: `PullCard`; `src/icon.tsx`; `src/styles.css`: "Pull card"
- `src/app.tsx`: `card`, `storedCard` and where `PullCard` is drawn
- `src/wcl/session.ts`, `src/wcl/auth.ts`: exports
- `src/specs/spec.ts`: `CardContent.scoreFormats`
- `scripts/golden.test.tsx`: `pages`

## Changes

- New `src/similar.tsx`, drawn at the end of `PullCard`, full width, on both a dropped log's cards and a stored night's.
- Only for a spec whose rules have `compare`. Other specs' cards do not change.
- Copy and order as in the mock: heading, one sentence, kills table (rank, player, length, date, report link), "Where you differ", "Everything compared".
  Values use the spec's `scoreFormats`; casts and DPS one decimal; uses as whole numbers.
- "You" is orange only on a score item worse than every kill. Boss DPS and item level sit under "Context, not judged", with the mock's note.
- The findings, tier counts, score and night summary do not change (D8).
- States in the mock: before the login, reading rankings, loading kills, 5 kills, fewer, none, limit reached.
- States not in the mock, same layout, plain sentence and one button:
  - logged in, not compared: the button alone, without the login sentence
  - waiting for the login window: "Finish the login in the Warcraft Logs window." and Cancel
  - popup blocked: "Your browser blocked the login window. Allow it for this page, then try again."
  - login refused or expired: "Warcraft Logs did not accept the login." and "Log in again"
  - not answering or offline: "Warcraft Logs is not answering. Try again in a few minutes." and "Try again"
  - a stored pull without a timeline: "Drop this night's log to compare this pull."
- A wipe reads "at least as long as your 208.6 s pull, cut to its length" instead of "within 15% of your 167.4 s".
- Once logged in, a small "Log out of Warcraft Logs" button at the card's end.
- Report links open in a new tab with `rel="noreferrer"`. The card credits and links Warcraft Logs, and suggests no endorsement.

## Verify (agent)

1. Every state draws: `npx vitest run --root . scripts/similar.test.tsx --reporter=verbose` — passes, with a case for each state above, for a wipe, for a
   null value shown as "—", and one that compares the notes and rows drawn with the session's.
2. Nothing else on the card moves: for every log, the golden HTML of a Deep Sub pull card differs from the base only by the new card; the other specs'
   golden files, and all `.records.json`, are unchanged.
3. It fits a phone: at 390 px wide the page does not scroll sideways, checked in a headless browser on the drawn page.
4. `npm run typecheck`, `npm run lint` and `npm test` — all pass, and `npm run build` passes.
5. No real player is in the tests: a read of the diff — names and report codes are invented.
6. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (live)

1. On `npm run dev`, logged in, the Chillhowl kill of `fixtures/merged-raid.txt` finds 5 kills and shows its rows (needs T08's setup).

## Verify (human)

- Arnau compares the live card with the mock on that pull, and reads the states that are not in the mock. Pass: he accepts the layout and the new copy.

## As built

- A build without a client ID says "The Warcraft Logs login is not set up in this build." when the button is clicked.
- The credit line shows in every state: "Rankings and kills come from Warcraft Logs, which has no part in this app."
- A median between two whole uses is rounded, so with 2 or 4 kills 0.5 reads as 1.
- `PullCard` takes the pull to compare as `similar`, from `similarPull` in `src/similar.tsx`; T11 can read its state with `session.state(similar.key)`.

## Verification log

- 2026-12-25 PASS (default model), 2 gaps fixed. The live and human checks wait for Arnau. The flow ran in a headless browser on the Chillhowl kill with a
  simulated login and cached answers: 5 kills, 30 rows, 9 notes.
- 2026-12-25 live and human checks passed (Arnau)
