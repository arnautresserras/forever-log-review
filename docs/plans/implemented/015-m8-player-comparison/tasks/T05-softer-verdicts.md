---
id: T05
title: Softer Rupture line and Death Mark holds
status: done
size: M
depends_on: []
verifier: opus
---

# T05 — Softer Rupture line and Death Mark holds

## Outcome

Rupture uptime is a FIX only under 85%, and a Death Mark hold is a FIX only for 3 s or more at 5 CP. A long hold at 4 CP is a WATCH.

Why (Arnau, 2026-12-24): waiting at 4 CP for a 5 CP Death Mark is often the fight's flow, not a mistake. Of 27 well-ranked kills, 19 are
under 90% Rupture uptime and 9 under 85%; 20 hold Death Mark 3 s or more at 4+ CP and 8 at 5 CP.

## Context files

- `oracle/specs/deep_sub.py`: `dm_waits`
- `src/specs/deep-sub/cp.ts`: `cpMetrics`
- `src/specs/deep-sub/timeline.ts`: `readyWindows`
- `src/specs/deep-sub/rules.json`, `rules.ts`: `findings`
- `src/specs/deep-sub/findings.ts`: `dm-wait`, `dm-wait-near`, `bleed-uptime`, `lowBleed`
- `src/specs/deep-sub/card.ts`: `waitsTable`, `waitsArticle`, `dm-wait-near`, `bleed-uptime`, `uptimeLine`
- `src/specs/deep-sub/timeline-view.ts`: `windows`, `legend`
- `src/specs/spec.ts`, `src/card.ts`: `UptimeLimit`, `uptimeLine`, `lineAt`
- `src/history.ts`: `HISTORY_SCHEMA`, `migrate`
- `scripts/findings.test.ts`, `scripts/history.test.ts`, `scripts/timeline-check.ts`

## Changes

- Python first (D3 of the roadmap), then `cpMetrics`: each wait also has `ready_5cp_s`, its seconds at `cp_cap`, computed as
  `ready_4cp_s` is.
- `dm-wait` (FIX): `ready_5cp_s` of at least `min_s` (3).
- `dm-wait-near` (WATCH): `ready_4cp_s` of at least `min_s` (2), when the wait is not a `dm-wait`. Its `max_s` goes. One wait is never both.
- `bleed-uptime`: a line per aura, Garrote 90 and Rupture 85, in `rules.json`. The card's uptime meters draw each aura's own line. The
  shared `UptimeLimit` still serves the other specs unchanged.
- Titles, table colours, timeline colours and legend say which CP they mean.
- Stored pulls: bump `HISTORY_SCHEMA` to 8. The migration fills `ready_5cp_s` from the stored timeline. A pull without a
  timeline cannot tell 4 CP from 5 CP: its holds of 2 s or more show as WATCH until its log is dropped again (Arnau).
- The score does not change: `held_4cp_per_min` keeps counting 4+ CP, and the baselines stay.
- Update D7 in `docs/plans/ROADMAP.md`, `docs/HANDOFF.md` where it states these limits, and the golden files.

## Verify (agent)

1. Both cores agree: `npm run oracle -- --strict` (needs `fixtures/`) — no difference, and the output has `ready_5cp_s`.
2. The rules hold: `npx vitest run --root . scripts/findings.test.ts --reporter=verbose` — passes, with cases for: 3 s at 5 CP; 4 s at 4 CP
   and 2 s at 5 CP; 2 s at 4 CP; Rupture at 84.9 and 85; Garrote at 89.9.
3. Old pulls load: `npx vitest run --root . scripts/history.test.ts --reporter=verbose` — passes, with a schema 7 record with a timeline and
   one without, whose 3 s hold is a WATCH.
4. No score moved: `npm test`, then `git diff test-logs/golden` — tests pass, and no score value or `Points` cell changed. For
   the other specs, `git diff cf109b7 -U0 -- test-logs/golden/enhancement test-logs/golden/beast-mastery | grep -E '^[-+] ' | grep -vcE '"schema": [78],'`
   prints 0: only the schema number changed.
5. Types and lint: `npm run typecheck` and `npm run lint` — both pass.
6. Nothing private is tracked: `git ls-files fixtures` — prints nothing.

## Verify (human)

none

## As built

- The other specs' `.records.json` golden files change in one line each, `"schema": 7` to `8`: every record carries the shared schema number.
- With a line per aura, the "Low bleed uptime" evidence and trend follow the bleed furthest under its own line, so the evidence says "worst", not "lowest".
- A pull without a timeline, or whose timeline has other waits than the pull, stores `ready_5cp_s: null`, shown as "—" in the waits table.
- `night-a`, `night-b` and `merged` hold Death Mark at 4 CP, so they now raise the WATCH; their logs are unchanged.

## Verification log

2026-12-25 PASS (opus), 0 gaps fixed; criterion 4 was misworded and is corrected
