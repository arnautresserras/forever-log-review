---
id: T05
title: GitHub repo, Pages deploy, live page shows its commit
status: done
size: S
depends_on: [T04]
---

# T05 — GitHub repo, Pages deploy, live page shows its commit

## Outcome

The public repo `github.com/arnautresserras/forever-log-review` exists, CI is green on
`main`, and `https://arnautresserras.github.io/forever-log-review/` serves the build of the
latest `main` commit, showing that commit's 7-char SHA.

## Context files

- `.github/workflows/ci.yml` — from T04; the deploy job goes here (plan D6).
- `vite.config.ts` — `base` and `__COMMIT__` from T01.
- `docs/research/environment.md` — two `gh` hosts.

## Changes

- **Ask Arnau before creating the repo or pushing** — both publish the repo. Before the push,
  run `git ls-files fixtures` and confirm it prints nothing.
- Create with `GH_HOST=github.com gh repo create arnautresserras/forever-log-review --public
  --source . --remote origin`. Never the `itequia.ghe.com` host.
- Set the Pages source to GitHub Actions:
  `GH_HOST=github.com gh api -X POST repos/arnautresserras/forever-log-review/pages -f build_type=workflow`
  (use `PUT` with the same field if Pages already exists).
- `ci.yml`: add job `deploy`, `if: github.ref == 'refs/heads/main' && github.event_name == 'push'`,
  `needs: check`, `permissions: pages: write, id-token: write`, `environment: github-pages`.
  It builds (or downloads the `check` job's `dist` artifact), then
  `actions/upload-pages-artifact@v3` with `path: dist` and `actions/deploy-pages@v4`.
  `GITHUB_SHA` reaches the build so `__COMMIT__` is the pushed commit.
- Push `main`.

## Verify (agent)

1. `git remote get-url origin` — contains `github.com/arnautresserras/forever-log-review`
   and not `itequia`.
2. `GH_HOST=github.com gh run list --repo arnautresserras/forever-log-review --branch main --limit 1 --json conclusion,headSha`
   — `conclusion` is `success` and `headSha` equals `git rev-parse HEAD`.
3. `curl -s https://arnautresserras.github.io/forever-log-review/ | grep -o 'assets/[^"]*\.js' | head -1`
   then fetch that asset and grep it for `$(git rev-parse --short=7 HEAD)` — found.
4. `GH_HOST=github.com gh api repos/arnautresserras/forever-log-review/contents/fixtures` —
   fails with 404.
5. `GH_HOST=github.com gh repo view arnautresserras/forever-log-review --json visibility`
   — `PUBLIC`.

## Verify (human)

- Open `https://arnautresserras.github.io/forever-log-review/` in your browser. Pass: the
  page shows "Forever Log Review" and a footer `v0.0.1 · <sha>` where `<sha>` matches the
  latest commit on GitHub's `main`.

## As built

## Verification log

- 2026-12-15 task-verifier: PASS (5/5) on `b304de3`; human check pending.
- 2026-12-15 human: live page footer shows `v0.0.1 · 1ff3991`, matching `main`. PASS.
