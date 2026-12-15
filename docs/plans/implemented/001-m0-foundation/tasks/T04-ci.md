---
id: T04
title: CI workflow running checks on push and PR
status: done
size: S
depends_on: [T02]
---

# T04 — CI workflow running checks on push and PR

## Outcome

`.github/workflows/ci.yml` has a `check` job that runs `npm ci`, typecheck, lint, test and
build on Node 24 for every push and pull request, and the same sequence passes locally from
a clean install.

## Context files

- `package.json` — script names from T02.
- `.nvmrc` — Node version from T01.

## Changes

- `.github/workflows/ci.yml`:
  - `on: push` (all branches) and `pull_request`.
  - Job `check` on `ubuntu-latest`: `actions/checkout@v4`, `actions/setup-node@v4` with
    `node-version-file: .nvmrc` and `cache: npm`, then `npm ci`, `npm run typecheck`,
    `npm run lint`, `npm test`, `npm run build`.
  - Never runs `npm run oracle` — the fixture is not in the repo (roadmap D2).
  - Top-level `permissions: contents: read`.
- The deploy job is added in T05, in this same file (plan D6).

## Verify (agent)

1. `test -f .github/workflows/ci.yml && echo ok` — prints `ok`.
2. `grep -c "npm run oracle" .github/workflows/ci.yml` — prints `0`.
3. `grep -cE "npm ci|npm run typecheck|npm run lint|npm test|npm run build" .github/workflows/ci.yml`
   — prints `5`.
4. `rm -rf node_modules && npm ci && npm run typecheck && npm run lint && npm test && npm run build`
   — exits 0.
5. `node -e "const y=require('fs').readFileSync('.github/workflows/ci.yml','utf8'); if(!/pull_request/.test(y)||!/push/.test(y)) process.exit(1)"`
   — exits 0.

## Verify (human)

none (CI running green on GitHub is checked in T05)

## As built

## Verification log

- 2026-12-15 task-verifier vs 3bf0d63: PASS (5/5). RTK hook rewrote `npm run lint` to `rtk lint` during criterion 4; same `eslint .` run.
