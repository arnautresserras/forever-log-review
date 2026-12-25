---
id: T08
title: Warcraft Logs login
status: done
size: M
depends_on: []
verifier: opus
---

# T08 — Warcraft Logs login

## Outcome

The page can log in to Warcraft Logs, keep the login, log out, and say what went wrong when it can't.

## Context files

- `src/wcl/api.ts`: `WCL_HOST`, `WclError`, `query`
- `reference/wcl-api.md`: "Login"
- `src/main.tsx`, `src/env.d.ts`, `vite.config.ts`: `base`
- `.github/workflows/`: the `build` job

## Changes

- New `src/wcl/auth.ts`, no Preact. PKCE with S256, authorize at `/oauth/authorize`, token at `/oauth/token`, with `accept: application/json`.
- **The login opens in a popup**, because leaving the page would lose the dropped log. Open the window in the click itself, before any `await`, or
  the browser blocks it.
- The redirect URL is the page's own address without query or hash. When `main.tsx` starts with `code` and `state`, or `error` and `state`, in the query,
  it sends them on a `BroadcastChannel` and closes the window, and does not draw the app. Do not rely on `window.opener` or `popup.closed`: the login
  page may cut the link between the windows.
- The page checks `state`, then exchanges the code. The verifier and `state` stay in memory.
- The token and its expiry go in `localStorage` under `flr.wcl`. An expired token counts as logged out. No refresh token is kept. Log out deletes
  the entry.
- A 401 from `query` (`auth`) deletes the stored login.
- `VITE_WCL_CLIENT_ID` holds the public client's ID (D1). The workflow reads it from the repository variable `WCL_CLIENT_ID`, and the `build` job fails
  when it is empty. The ID is in no tracked file. Locally it is in `.env.local`; without it, login reports that it is not set up.
- Failures the caller can tell apart: popup blocked, refused by the user, wrong `state`, exchange refused, WCL not answering, cancelled.

## Verify (agent)

1. The login works against a fake WCL: `npx vitest run --root . src/wcl/auth.test.ts --reporter=verbose` — passes, with cases for: success; each failure
   listed above; an expired token; a 401 deleting the login; log out; the code challenge of a known verifier.
2. No secret or ID is in the repo: `git grep -nE "client_secret" -- src .github` — no hits, and the diff holds no client ID.
3. A normal start is unchanged: `npm test` and `git status --short test-logs` — tests pass, no golden changed.
4. `npm run typecheck`, `npm run lint` and `npm test` — all pass, and `npm run build` passes.
5. Nothing private is tracked: `git ls-files fixtures .env.local` — prints nothing.

## Verify (live)

1. With `VITE_WCL_CLIENT_ID` in `.env.local` and the localhost redirect URL registered (Arnau): on `npm run dev`, log in, reload, and be
   logged in still; log out and be logged out.

## Verify (human)

none

## As built

- Cancelling is the caller's: `login` takes an `AbortSignal`, because a closed popup can't be seen from the page.
- `client()` returns an `api.ts` client whose `fetch` deletes the login on a 401, so `api.ts` is unchanged.
- If the browser refuses to close the popup, it shows "You can close this window."
- Nothing draws a login button before T10, so the live check calls `login` from the console.

## Verification log

- 2026-12-25 PASS (opus), 0 gaps fixed; the live check waits for Arnau
- 2026-12-25 live check passed (Arnau), with T10's card
