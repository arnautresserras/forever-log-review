---
id: T09
title: Confirm the two bosses in Gebe's log
status: dropped
size: S
depends_on: [T08]
---

# T09 — Confirm the two bosses in Gebe's log

## Outcome

Arnau's fifth and sixth Barrow Deeps kills are keyed by encounter ID, with their damage spell IDs
confirmed from a log.

## Context files

- `rules/encounters/barrow-deeps.json`: the two bosses' name-keyed entries.
- `docs/plans/implemented/011-m9-encounter-coverage/reference/guide-tags.md`: their draft tags.
- `scripts/survey.ts`, `scripts/survey-core.ts`, `docs/research/encounter-survey.md`.

## Changes

- Needs the combat log `.txt` Arnau is asking Gebe for, placed in `fixtures/`. Without it the task waits.
- `npm run survey -- fixtures` with all three logs, and commit the regenerated survey.
- For both bosses: replace the name key with the ID, and move each `guide` entry the log confirms to
  `abilities` under its damage ID. An entry the log does not show stays in `guide`.
- Tag every other damaging spell in the survey for these bosses, and ask Arnau about unclear ones.
- Check the unit names. For a multi-boss fight, `bosses` lists the names as the log writes them. Ask
  Arnau whether the raid has priority adds there, and list them in `adds`.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. `npm run oracle -- --strict` with `FIXTURE` set to the new log: exits 0.
3. The survey has a section for six encounters, and `grep -cE "Player-|-EU" docs/research/encounter-survey.md`
   prints 0.
4. In `fixtures/<new log>.<player>.oracle.json`, both bosses' kills have `uptime_pct.Garrote` above 0.
5. A script lists the two bosses' spells with hits in the survey and finds each ID in `abilities`.

## Verify (human)

- Drop the new log on the dev server and open both kills. Pass: uptimes and findings match how Arnau
  remembers the fights, and the Unclassified panel is absent for both.

## As built

Dropped on 2026-12-23: the log has not arrived. Both bosses keep their `guide` tags, or none, until a log
confirms them; see ROADMAP Open questions. The steps above still apply when it does.

## Verification log
