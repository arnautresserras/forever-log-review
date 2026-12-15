---
id: T06
title: CLAUDE.md with commands, layout and rules
status: done
size: S
depends_on: [T03, T05]
---

# T06 — CLAUDE.md with commands, layout and rules

## Outcome

A short `CLAUDE.md` at the repo root tells a new session how to run every check, where code
lives, which rules are non-negotiable, and how to execute plan tasks, and links to the
roadmap and brief instead of copying them.

## Context files

- `package.json` — the actual script names.
- `docs/plans/ROADMAP.md` — Project decisions table (link it; do not copy rows).
- `.claude/agents/task-verifier.md` — already installed; must stay.

## Changes

- `CLAUDE.md` (under 80 lines) with:
  - **Commands:** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
    `npm run oracle` (local only, needs `fixtures/`; `--strict` fails on unimplemented keys),
    `npm run dev`. Note: Python runs as `python` on this PC.
  - **Layout:** `src/core/` (pure TS core), `src/` UI, `scripts/` (Node scripts),
    `oracle/` (Python oracle), `fixtures/` (private, gitignored), `docs/` (brief, research,
    plans).
  - **Rules** (one line each, citing the roadmap ID): `fixtures/` is never committed and real
    player names never appear in tests (D1, D2); the oracle is the source of truth, and a
    disagreement is fixed in Python first (D3); `src/core/` imports nothing from the UI and no
    DOM (D4); relative imports end in `.ts`, erasable syntax only (D11); no network calls
    carrying log data (D12); spec rules and thresholds live only in the spec's rules config
    (D5, D7); remote git work targets github.com, never the work GHE host.
  - **Links:** `docs/BRIEF.md`, `docs/plans/ROADMAP.md`, `docs/HANDOFF.md` (domain facts).
  - The plans snippet below, verbatim:

    ```
    ## Plans

    Plans live in `docs/plans/<NNN>-<slug>/` as `plan.md` plus `tasks/T##-*.md`.
    To implement a task: read `plan.md` and that one task file, then its Context
    files. After building, run the `task-verifier` subagent with only the task
    path and base ref; do not summarise your work to it. Record the verdict in
    the task's Verification log, keep As built to deviations only, and log
    anything outside the task under plan.md "Found while working". Body text is
    current truth only; superseded text moves to plan.md "Changes".
    ```

## Verify (agent)

1. `test -f CLAUDE.md && test -f .claude/agents/task-verifier.md && echo ok` — prints `ok`.
2. `wc -l < CLAUDE.md` — under 80.
3. `node -e "const p=require('./package.json').scripts,c=require('fs').readFileSync('CLAUDE.md','utf8');for(const s of ['test','typecheck','lint','build','oracle','dev']){if(!p[s]||!c.includes(s))process.exit(1)}"`
   — exits 0.
4. `grep -c "^## Plans" CLAUDE.md` — prints `1`.
5. `grep -cE "ROADMAP.md|BRIEF.md|HANDOFF.md" CLAUDE.md` — at least 3.
6. `grep -c "fixtures" CLAUDE.md` — at least 1.

## Verify (human)

none

## As built

## Verification log
- 2026-12-15: task-verifier PASS (6/6) against b304de3, working tree uncommitted.
