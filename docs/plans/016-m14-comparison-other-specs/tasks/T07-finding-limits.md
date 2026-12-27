---
id: T07
title: Looser finding limits, and mana never below 0%
status: done
size: S
depends_on: [T06]
verifier: default
---

# T07 — Looser finding limits, and mana never below 0%

## Outcome

Three findings stop firing on what many of the best kills do too, and no mana % is shown below 0.

## Context files

- `src/specs/enhancement/rules.json`, `src/specs/beast-mastery/rules.json`: `findings`
- `src/specs/enhancement/card.ts`: the Mana rows; `src/specs/enhancement/index.ts`: `extras`
- `scripts/enhancement-findings.test.ts`, `scripts/beast-mastery-findings.test.ts`: the limit tables
- `scripts/enhancement-card.test.tsx`, `scripts/enhancement-timeline.test.tsx`, `scripts/beast-mastery-card.test.tsx`: cases that use these limits
- `docs/HANDOFF.md`: the two "Score and findings" paragraphs of Enhancement and Beast Mastery

## Changes

- Limits (D9), tiers unchanged:

  | Finding | Limit | Was |
  |---|---|---|
  | `stormstrike-held` | `min_s` 10 | 5 |
  | `maelstrom-held` | `min_s` 8 | 5 |
  | `aimed-idle` | `min_s_per_min` 40 | 30 |

- Findings are computed from stored pulls, so nights in History follow the new limits. No stored data changes: no `HISTORY_SCHEMA` bump.
- Enhancement's "Lowest" and "At the end" on the card, and `mana_end_pct` in the comparison on both sides, show at least 0%. The log lists a spell's base
  cost, not the lower one paid, so the value can dip below. The stored metric and the oracle stay as they are.
- `docs/HANDOFF.md` gets the new limits. Its "Aimed Shot idle as long" refers to the hawk slot's 30 s, which stays: reword it.
- Goldens: the Enhancement and Beast Mastery pages change where these findings or their timeline keys are drawn. Update them, and read the diff.

## Verify (agent)

1. The limits hold at their edges: `npx vitest run --root . scripts/enhancement-findings.test.ts scripts/beast-mastery-findings.test.ts --reporter=verbose` —
   passes, with each of the three firing exactly at its new limit and not 0.1 under it.
2. Mana never shows below 0%: `npx vitest run --root . scripts/enhancement-card.test.tsx scripts/wcl-compare.test.ts --reporter=verbose` — passes, with a case
   of a last cast that costs more than the mana left, on the card and in the comparison, and one of unknown mana still shown as unknown.
3. Only intended pages changed: `git diff --stat <base> -- test-logs` — only `.html` files in `test-logs/golden/enhancement/` and
   `test-logs/golden/beast-mastery/`; no `.records.json`, no `.oracle.json`. Every changed line is one of these findings, a count or tier chip it moves, or a
   mana %.
4. The oracle still agrees: `npm run oracle` — no mismatch.
5. The docs say the new limits: a read of both "Score and findings" paragraphs in `docs/HANDOFF.md` — 10 s, 8 s and 40 s, and the hawk slot still 30 s.
6. `npm run typecheck`, `npm run lint` and `npm test` — all pass.

## Verify (human)

- none

## As built

- The card already showed at least 0% (plan 013 T10), so only the comparison's `mana_end_pct` changed; the card got the missing test.

## Verification log

- 2026-12-27 BLOCKED (default): criterion 4, `npm run oracle` needs the log in `fixtures/`, only on Arnau's PC. The other five pass
- 2026-12-27 criterion 4 in part: with a copy of a test log as `FIXTURE`, all test logs give 0 mismatches. The private log is pending
- 2026-12-27 criterion 4 passed: Arnau ran it on his PC
