---
id: T01
title: Git repo and trimmed Vite/Preact scaffold showing build info
status: done
size: S
depends_on: []
---

# T01 — Git repo and trimmed Vite/Preact scaffold showing build info

## Outcome

The folder is a git repo on `main` with one local commit: a Preact + TS + Vite app with no
template demo code that builds and renders "Forever Log Review" plus `v<version> · <commit>`,
with the fixture never tracked.

## Context files

- `.gitignore` — already ignores `fixtures/`; extend, never drop that line.
- `docs/research/environment.md` — Node 24, Pages base path, type stripping.

## Changes

- `git init -b main`. Confirm `git check-ignore fixtures/WoWCombatLog-121426_211114.txt`
  succeeds **before** any `git add`.
- Scaffold with `npm create vite@latest` (template `preact-ts`) in a scratch folder and copy
  the files in (the target folder is not empty). Delete demo code: counter, logos, `assets/`
  SVGs, demo CSS. Keep `src/main.tsx`, a minimal `src/app.tsx`, `index.html`.
- `vite.config.ts`: `base: '/forever-log-review/'`; `define` `__APP_VERSION__` from
  package.json and `__COMMIT__` = first 7 chars of `process.env.GITHUB_SHA` if set, else
  `git rev-parse --short=7 HEAD`, else `"dev"` (plan D5). Declare both in `src/env.d.ts`.
- `src/app.tsx` renders an `<h1>Forever Log Review</h1>` and a footer
  `v{__APP_VERSION__} · {__COMMIT__}`.
- `tsconfig` (app config): add `"allowImportingTsExtensions": true`,
  `"erasableSyntaxOnly": true`, keep `noEmit` (plan D2).
- `package.json`: name `forever-log-review`, version `0.0.1`, `"engines": {"node": ">=24"}`;
  add `.nvmrc` with `24`.
- `.gitignore`: add `node_modules/`, `dist/`, `*.local`.
- Commit locally. No remote yet (T05).

## Verify (agent)

1. `git rev-parse --abbrev-ref HEAD` — prints `main`.
2. `git ls-files | grep -ci combatlog` — prints `0`.
3. `git check-ignore -q fixtures/WoWCombatLog-121426_211114.txt && echo ignored` — prints `ignored`.
4. `npm run build` — exits 0.
5. `grep -c '/forever-log-review/assets/' dist/index.html` — at least 1.
6. `grep -l "$(git rev-parse --short=7 HEAD)" dist/assets/*.js` — lists a file (the commit is
   baked in; run after `npm run build` on the committed tree).
7. `grep -rniE "count is|vite\.svg|preact\.svg|logo" src index.html` — no hits.
8. `grep -c erasableSyntaxOnly tsconfig*.json` — at least 1 match in total.

## Verify (human)

none

## As built

- Template's `public/` (Vite-logo favicon, icons sprite) dropped with the demo code; no favicon yet.
- Template tsconfigs already carried `allowImportingTsExtensions`, `erasableSyntaxOnly`, `noEmit`.

## Verification log

- 2026-12-15: PASS, 8/8 agent criteria, commit 658586d (task-verifier).
