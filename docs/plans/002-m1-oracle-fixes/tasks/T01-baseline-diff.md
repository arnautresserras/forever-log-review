---
id: T01
title: Baseline snapshot and oracle diff script
status: done
size: S
depends_on: []
---

# T01 — Baseline snapshot and oracle diff script

## Outcome

Today's oracle output is frozen in `fixtures/oracle.baseline.json`, and
`oracle/diff_oracle.py` lists every value that differs between two oracle outputs, so every
later task and Arnau's review (T06) see exactly what moved.

## Context files

- `oracle/reference_metrics.py` — output shape (`{player, guid, pulls: [...]}`); do not edit.
- `scripts/oracle.ts` — regenerates `fixtures/oracle.json` by mtime.
- `.gitignore` — `fixtures/` is ignored.

## Changes

- Regenerate `fixtures/oracle.json` from the **unmodified** oracle (`npm run oracle`), then copy
  it to `fixtures/oracle.baseline.json`. Never regenerate the baseline after this task (D8).
- New `oracle/diff_oracle.py`, stdlib only, run as `python -I oracle/diff_oracle.py <old> <new>`:
  walks both JSON trees and prints one line per difference, sorted by path:
  `changed $.pulls[0].uptime_pct.Garrote: 81.9 -> 82.0`, `added $.pulls[0].cp_check: {...}`,
  `removed $.pulls[0].death_recap`. Lists compared index by index; length change printed as
  `changed <path>.length`. Ends with a count line `N changed · N added · N removed`. Exit 0
  always (it is a report, not a gate).
- Does not print raw log lines; values only.

## Verify (agent)

1. `test -f fixtures/oracle.baseline.json && git ls-files fixtures` — file exists; `git ls-files`
   prints nothing.
2. `python -I -c "import json; d=json.load(open('fixtures/oracle.baseline.json')); print(len(d['pulls']), sum(len(p['death_mark_waits']) for p in d['pulls']), 'death_recap' in d['pulls'][0], 'Rime Slam' in json.dumps(d))"`
   — prints `14 63 True True` (the pre-M1 oracle).
3. `python -I oracle/diff_oracle.py fixtures/oracle.baseline.json fixtures/oracle.baseline.json`
   — last line is `0 changed · 0 added · 0 removed`.
4. `python -I -c` (copy with one value changed, one key added, one removed):
   `python -I -c "import json; d=json.load(open('fixtures/oracle.baseline.json')); p=d['pulls'][0]; p['alive_s']+=1; p['x']=1; del p['kill']; json.dump(d, open('fixtures/tmp.json','w'))"`,
   then `python -I oracle/diff_oracle.py fixtures/oracle.baseline.json fixtures/tmp.json` —
   prints exactly one `changed $.pulls[0].alive_s`, one `added $.pulls[0].x`, one
   `removed $.pulls[0].kill`, and `1 changed · 1 added · 1 removed`. Delete `fixtures/tmp.json`.
5. `git diff --stat main -- oracle/reference_metrics.py src` — empty.

## Verify (human)

none

## As built

- "Sorted by path" is walk order: dict keys sorted, list indices numeric (`[9]` before `[10]`),
  a `.length` line before that list's elements.
- On a list length change, the extra indices are also printed as `added`/`removed` with their
  values, so new list entries are visible, not only the length.

## Verification log

- 2026-12-15 task-verifier vs main (working tree): PASS, criteria 1–5.
