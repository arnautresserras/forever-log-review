# 015 Player comparison — see where the best similar kills beat your pull

Links: [ROADMAP](../ROADMAP.md) M8 · [WCL API facts](reference/wcl-api.md)

## Goal and done means

- On any Deep Sub pull card on the live site, "Compare with top players" logs in to Warcraft Logs (WCL) once, then shows the
  pull's numbers against the median and range of 5 top kills, and one of their timelines under the pull's own.
- A gap adds a line to the finding that already covers it, or shows as a new WATCH on the card.
- Reopening the night shows the comparison without a new WCL request.
- The score, night summary and trends of every pull are unchanged.

## Non-goals

- Enhancement and Beast Mastery: a later milestone, same pattern (Arnau).
- Comparison findings in the night summary or trends (Arnau).
- Any effect on the 0–100 score (Arnau).

## Current state

- At `a447761`: 437 tests, typecheck and lint pass. No code calls WCL.
- Browser login without a secret, rankings and events all worked against `forever.warcraftlogs.com` on 2026-12-24.
- The app's metrics read `Facts` (`src/core/parse.ts`), which only a combat log produces. WCL events hold
  everything the compared metrics need (T02).

## Constraints

- `fixtures/` and `.env.local` exist only on Arnau's PC: T01–T04 run there. Raw WCL answers are cached in `fixtures/wcl/`.
- The repo is public: no player name, report code, token or client secret in code, tests, docs or commits.
- WCL allows 1,000 points an hour per account. Scripts read the cache first.
- `src/icons.json` has an uncommitted change that is not this plan's: leave it out of every commit.
- Built after [014](../014-m13-beast-mastery-hunter/) closes: both change the pull card.

## Decisions

| # | Decision | Why, instead of | Reversible? |
|---|---|---|---|
| D1 | The browser fetches live, through PKCE login with a public client (Arnau) | Fresh, and guildmates use their own limit; not a prebuilt reference file | Yes |
| D2 | WCL events become `Facts`, and the app's own code measures both sides | Same rules on both; WCL's totals can't give Death Mark timing or a timeline | Costly: every number shown rests on it |
| D3 | The reference is the 5 best-ranked kills within 15% of the pull's length, searched down to rank 2,000. Fewer: use them and say so (Arnau) | The top 100 are much shorter kills, which skews uptimes; not widening the range | Yes |
| D4 | A wipe is compared with the best-ranked kills at least as long, cut to the wipe's length (Arnau) | WCL ranks no wipes; not leaving wipes out | Yes |
| D5 | Shown: score items, casts per minute, boss DPS, item level, consumables and cooldown items (Arnau) | — | Yes |
| D6 | Comparisons live in their own versioned IndexedDB store, keyed by pull key | Not a `PullRecord` field, which would load every timeline with History | **No** once stored |
| D7 | Names, ranks and report links are shown, stored and exported (Arnau) | Not anonymous; an export therefore carries other players' names | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [WCL queries and a cached local fetch](tasks/T01-wcl-fetch.md) | S | done | — | no |
| T02 | [WCL events to Facts, checked against the 14 December log](tasks/T02-wcl-facts.md) | M | done | T01 | no |
| T03 | [Pick the kills and compute the gaps](tasks/T03-compare.md) | M | done | T02 | no |
| T04 | [Gap table, mock and gate](tasks/T04-gate.md) | S | agent-verified | T03 | human (gate): Arnau |

## After the gate

Written once Arnau has ruled on T04:

- WCL login in the app: PKCE, token kept in the browser, log out, and every failure state (refused, expired, limit reached,
  offline).
- Own item level: read from the log's gear and stored. This adds a `PullRecord` field, so it bumps `HISTORY_SCHEMA` with a
  migration (old pulls read "unknown").
- Comparison store (D6): save, load, delete with the pull, export and import. Stronger verifier.
- Onyxia's encounter ID mapped from the log's to WCL's (251084), for the rankings and in `toFacts`.
- "Top players" section on the pull card, with loading, few-matches and no-match states.
- Gap findings: a line on the existing finding, else a WATCH; thresholds in `src/specs/deep-sub/rules.json`.
- Their timeline under the pull's own, on one time scale, with a switch between the five.
- Docs, D12's wording, live check on the site, close-out.

## Risks to watch

- T02's table shows a metric off by more than its tolerance: the conversion is wrong or WCL lacks the data. Fix it, or leave
  that metric out of the comparison and say so at the gate.
- `forever.warcraftlogs.com/api/v2` returns 404: it did for some minutes on 2026-12-24, cause unknown. Retry later; the app must
  show it as "Warcraft Logs is not answering".

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| Link to the 14 December WCL report, as `WCL_REPORT=<code>` in `.env.local` | Arnau | T02 |
| Do WCL's API terms allow storing and showing this data? Their site refuses automated reading | Arnau | T04 |
| Can one public client hold both redirect URLs, `http://localhost:…` and the GitHub Pages one, or are two clients needed? | Arnau | the login task |
