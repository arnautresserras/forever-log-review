---
id: T06
title: Enhancement metrics in TS
status: done
size: M
depends_on: [T05]
verifier: default
---

# T06 — Enhancement metrics in TS

## Outcome

The TS core reports every Enhancement metric, equal to the oracle's.

## Context files

- `oracle/specs/enhancement.py`: the definition to port
- `docs/HANDOFF.md`: §5, "Enhancement metrics"
- `src/core/parse.ts`: `BASE`, `toEvent`; `src/core/shared.ts`: `SharedCtx`, `buildShared`
- `src/specs/deep-sub/report.ts` and `resources.ts`: the pattern
- `src/specs/enhancement/rules.json`
- `scripts/oracle.ts`, `scripts/rules.ts`, `scripts/test-logs.test.ts`
- `scripts/make-test-logs.ts`: the end, where the sim logs are written; `scripts/testlog.ts`

## Changes

- Parser: keep `SPELL_SUMMON` and `SPELL_MISSED`, and max power on casts and swings.
- `rules.json` `cooldowns_s`: add Blackhand's Breadth and Lucky Shovelnose Snout, 300 each. The log names the second one
  "Snout"; its item is Lucky Shovelnose Tuft.
- New `src/specs/enhancement/report.ts` and `rules.ts` (types), plus metric modules, giving `stormstrike_holds`,
  `maelstrom_holds`, `shocks`, `shock_idle_s`, `windfury`, `totems`, `mana` and `self_uptime_pct`. Auras and mana are read
  from the whole log, as the oracle does. A pull in another build gets the shared keys only (D3).
- Not registered in `src/specs/index.ts` yet: T10 does that.
- New synthetic logs in `test-logs/enhancement/` for `Testshaman-Realm-EU`: `edges.txt` (a death between two Stormstrikes,
  a Maelstrom hold open at the end, a buff put on before the pull, no Windfury proc, totems before and after Totemic
  Recall) and `other-build.txt` (one Enhancement and one Restoration pull on the same boss, with an avoidable hit).
- `npm run oracle` and `test-logs.test.ts` also compare `test-logs/enhancement/*.txt` as Enhancement, and `oracle` writes
  their `.oracle.json`. The oracle runs the fixtures for Gebe when `PLAYER` and a new `SPEC=enhancement` are set; the
  Deep Sub timeline check is skipped for them.

## Verify (agent)

1. The sim and synthetic logs match: `npm run oracle -- --strict` — exits 0 and lists the three Enhancement logs with 0
   mismatches and 0 not implemented.
2. The real logs match: the same command with `SPEC=enhancement`, `PLAYER` set to Gebe and `FIXTURE` set to
   `fixtures/WoWCombatLog-121426_211114.txt`, then `fixtures/merged-raid.txt` — exits 0 for both.
3. CI covers it without fixtures: `npx vitest run --root . --reporter=verbose scripts/test-logs.test.ts` — lists the three
   Enhancement logs, all passing.
4. Another build has no spec keys: `other-build.oracle.json` has `stormstrike_holds` on the first pull only.
5. Deep Sub did not move: `git status --short test-logs` — nothing outside `test-logs/enhancement`.
6. `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- None.

## As built

- Oracle fixed first (roadmap D3): a refresh or stack change before the first removal hid a self buff that was up when
  the log began. No number changes on the two real logs.
- `Facts` gained `start`, the first line's time, for a buff that was up when the log began.
- A swing's mana cost is not read: it is 0 on every swing of Gebe's in both real logs.

## Verification log

- 2026-12-23 PASS (default model), 1 gap fixed
