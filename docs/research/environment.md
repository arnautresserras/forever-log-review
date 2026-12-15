# Local environment and hosting — facts

Observed 2026-12-15.

| Fact | Confidence |
|---|---|
| Windows 11 PC; Git Bash and PowerShell available | verified |
| Node v24.14.0, npm 11.9.0 | verified |
| Python 3.10.11 runs as `python`; `python3` is the Microsoft Store stub and fails | verified |
| git 2.55, global user.name `arnautresserras` | verified |
| `gh` is logged in to **two** hosts: `itequia.ghe.com` (work, `arnau-tresserras`) and `github.com` (`arnautresserras`, scopes repo + workflow) | verified |
| Node 24 runs `.ts` files directly when they use erasable syntax only (no enums, namespaces, parameter properties) | docs |
| A GitHub Pages project site is served at `https://<user>.github.io/<repo>/`, so Vite needs `base: '/<repo>/'` | docs |
| GitHub Pages from a private repo needs a paid plan (Pro or above) | secondary — not re-checked; irrelevant while the repo is public |
| `File.stream()` and `TextDecoderStream` are available in Web Workers in current Chromium and Firefox | docs |

Consequence of the two `gh` hosts: the repo must be created with `gh repo create` against
`github.com` explicitly (`GH_HOST=github.com` or `--hostname`), never the work host.
