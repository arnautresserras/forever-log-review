# 001 M0 Foundation — commands, CI and a live page before any metric exists

Links: [ROADMAP.md](../../ROADMAP.md) (M0) · [BRIEF.md](../../../BRIEF.md) · [HANDOFF.md](../../../HANDOFF.md)

## Goal and done means

Every later task can be verified by running commands. Done means: in
`C:\Users\Arnau\forever-log-review`, `npm test`, `npm run typecheck`, `npm run lint`,
`npm run build` and `npm run oracle` all exit 0; the oracle gate compares the TS core with
the Python oracle on the fixture for the few keys M0 implements; CI runs the first four on
every push and PR; `https://arnautresserras.github.io/forever-log-review/` shows the commit
it was built from; CLAUDE.md lists the commands and rules.

## Non-goals

- Any metric beyond pull identity (`pull`, `encounter`, `kill`, `duration_s`) and
  `player`/`guid`: M2.
- Oracle fixes: M1.
- Streaming parse, Web Worker, drop zone, any review UI: M2–M3.

## Current state

- Folder `C:\Users\Arnau\forever-log-review` exists, **not yet a git repo**, no package.json.
- `docs/` holds HANDOFF.md, BRIEF.md, research/, plans/ (this plan).
- `oracle/reference_metrics.py` — the Python oracle, copied unchanged from the handoff. It
  prints JSON `{player, guid, pulls: [...]}` to stdout. Runs in 2.3 s on the fixture.
- `fixtures/WoWCombatLog-121426_211114.txt` — the private 36.5 MB fixture.
  `.gitignore` already contains `fixtures/`.
- `.claude/agents/task-verifier.md` installed.

## Constraints

| Constraint | Consequence |
|---|---|
| Repo is public (roadmap D1); fixture holds other players' names | `fixtures/` ignored before the first commit; verify nothing under it is ever tracked |
| `python3` is a Store stub on this PC | Oracle runner uses `$PYTHON`, else `python` on win32, else `python3` |
| `gh` logged in to work GHE and github.com | Remote work targets `github.com` explicitly (`GH_HOST=github.com`) |
| Oracle gate needs the private fixture | `npm run oracle` is never in CI; CI runs test/typecheck/lint/build |

## Decisions

Roadmap decisions D1–D12 apply; the ones this plan builds on:

| # | Decision | Instead of | Why | Reversible? |
|---|---|---|---|---|
| D1 | Scaffold from `npm create vite@latest` `preact-ts` template, demo code removed (roadmap D6) | Hand-written config | Known-good Vite/Preact/TS wiring | Yes |
| D2 | Core code in `src/core/`, pure TS, no DOM or Preact imports; relative imports end in `.ts`; `erasableSyntaxOnly` (roadmap D4, D11) | Extensionless imports + `tsx` | Node runs the core and scripts with no extra dependency | Yes, but every import changes |
| D3 | Oracle comparison: a number written with a decimal point in `oracle.json` is a float, matched ±0.5; otherwise an integer, matched exactly. Read via the `JSON.parse` reviver's `context.source` (Node ≥22). Strings/booleans/null exact | Per-key tolerance table | Python's JSON already says which is which; no list to maintain | Yes |
| D4 | Keys in the oracle that the TS output lacks are "not implemented": reported, not failed. `--strict` fails on them too. Keys the TS output has but the oracle lacks always fail | Fail on everything | Gate works from M0 while metrics land one by one; M2 done = `--strict` green | Yes |
| D5 | Page shows `v<package version> · <7-char commit>`, injected at build with Vite `define` (`GITHUB_SHA` in CI, `git rev-parse` locally) | Version file committed | Proves which build is live without manual steps | Yes |
| D6 | One workflow file: `check` job (npm ci, typecheck, lint, test, build) on push and PR; `build` job on push to `main` only, needs `check`, builds and runs `actions/upload-pages-artifact`; `deploy` job needs `build`, runs `actions/deploy-pages` | Separate CI and deploy workflows | Deploy can never skip checks | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Human check |
|---|---|---|---|---|---|
| T01 | [Git repo and trimmed Vite/Preact scaffold showing build info](tasks/T01-scaffold.md) | S | done | — | no |
| T02 | [Test, typecheck and lint commands with a real core test](tasks/T02-commands.md) | S | done | T01 | no |
| T03 | [Oracle gate: `npm run oracle` compares TS core with the Python oracle](tasks/T03-oracle-gate.md) | M | done | T02 | no |
| T04 | [CI workflow running checks on push and PR](tasks/T04-ci.md) | S | done | T02 | no |
| T05 | [GitHub repo, Pages deploy, live page shows its commit](tasks/T05-pages-deploy.md) | S | done | T04 | yes |
| T06 | [CLAUDE.md with commands, layout and rules](tasks/T06-claude-md.md) | S | done | T03, T05 | no |

Status values: `todo`, `in-progress`, `agent-verified` (agent checks pass, human
checks pending), `done`, `dropped`.

## Cross-cutting checklist

- Before every commit: `git ls-files fixtures` prints nothing.
- No dependency beyond the scaffold's plus `vitest`, `eslint`, `typescript-eslint`,
  `@eslint/js`, `globals` without asking.
- Commit messages end with the attribution line from the session; prose goes via
  `git commit -F <file>` (user CLAUDE.md).

## Risks to watch

| Risk | Tripwire | Response |
|---|---|---|
| Fixture gets committed to a public repo | `git ls-files fixtures` non-empty, or a push contains a 36 MB file | Stop, rewrite history before pushing; if already pushed, delete the repo and tell Arnau |
| Repo created on the work GHE host | `git remote -v` shows `itequia.ghe.com` | Remove the remote; recreate with `GH_HOST=github.com` |
| `context.source` reviver unavailable | Oracle runner throws on `context` undefined | Fall back to a regex scan of the oracle text for decimals; log in Changes |

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| ±0.5 is loose for `deadly.avg_stacks` (rounded to 0.01). Tighten for that key in M2? | user | M2 |

## Found while working

- `npm audit`: 5 moderate, all via `css-what` under `@preact/preset-vite`; the offered fix is
  a downgrade to 2.9.4 (breaking). Build-time only, not shipped. (T01, won't fix)
- `.claude/agents/task-verifier.md` loads only when the Claude session starts in this folder;
  started from `C:\Users\Arnau` it is not offered. (T01, won't fix)
- Vitest 5.1.2 on Windows breaks when the cwd's drive letter is lowercase (`c:\` vs real
  `C:\`): two runner copies, every suite fails with `Cannot read properties of undefined
  (reading 'config')`. Worked around with `--root .` in the test script; the real fix is
  upstream. T06 should note it so nobody drops the flag. (T02, fixed)
- typescript-eslint does not yet support TypeScript 7; TS pinned to `~6.0.3`. Move back to 7
  once typescript-eslint's peer range allows it. (T02, won't fix)
- `splitLine` strips no line ending. The oracle reads in universal-newline mode, so the
  T03 line reader must split on `\r?\n`, or `\r` ends up in the last field. (T02, moved to T03)
- CI annotation: `actions/checkout@v4` and `actions/setup-node@v4` target the deprecated
  Node 20 runtime and are forced onto Node 24. Bump them when v5 majors are adopted. (T05, won't fix)
- Deploys of `1ff3991` and `b73ca4b` failed: `deploy-pages` found 0 artifacts under a second
  after `upload-pages-artifact` finalized in the same job; a re-run then found 2 and failed
  again. Fixed by moving the upload into its own `build` job (D6). (T05, fixed)

## Changes

- 2026-12-15: Plan created.
- 2026-12-15: TypeScript pinned from `~7.0.2` (scaffold default) to `~6.0.3`, because
  typescript-eslint (roadmap D6) supports only `<6.1.0`. Arnau's choice, over forcing peer
  deps or aliasing TS 6 for ESLint only. (T02)
- 2026-12-15: D6 was "`deploy` job on push to `main` only, needs `check`, uses
  `actions/upload-pages-artifact` + `actions/deploy-pages`". Split into `build` and `deploy`
  jobs because the artifact list lagged the upload and the deploy step found 0 artifacts.
