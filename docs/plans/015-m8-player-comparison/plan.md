# 015 Player comparison — see where the best similar kills beat your pull

Links: [ROADMAP](../ROADMAP.md) M8 · [WCL API facts](reference/wcl-api.md)

## Goal and done means

- On any Deep Sub pull card on the live site, "Compare with similar kills" logs in to Warcraft Logs (WCL) once, then shows the
  pull's numbers against the median and range of the 5 best similar kills, and one of their timelines under the pull's own.
- Gaps show in a "Best similar kills" card of their own, as INFO, or WATCH when far behind (D8, D9). The existing findings do not change.
- While the tab stays open, a compared pull shows its comparison again without a new WCL request. Nothing from WCL is saved or exported (D6).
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
| D1 | The browser fetches live, through PKCE login with one shared public client (Arnau). Its ID is added at build time from a GitHub Actions variable, and is never in the repo | Fresh, and guildmates use their own limit; not a prebuilt reference file, nor a client per user. The API terms bar credentials in open-source projects | Yes |
| D2 | WCL events become `Facts`, and the app's own code measures both sides | Same rules on both; WCL's totals can't give Death Mark timing or a timeline | Costly: every number shown rests on it |
| D3 | The reference is the 5 best-ranked kills within 15% of the pull's length, searched down to rank 2,000. Fewer: use them and say so (Arnau) | The top 100 are much shorter kills, which skews uptimes; not widening the range | Yes |
| D4 | A wipe is compared with the best-ranked kills at least as long, cut to the wipe's length (Arnau) | WCL ranks no wipes; not leaving wipes out | Yes |
| D5 | Shown: score items, casts per minute, boss DPS, item level, consumables and cooldown items (Arnau) | — | Yes |
| D6 | Comparisons live in memory only: gone when the tab closes, never in History or an export (Arnau) | The API terms bar stored copies; not the IndexedDB store planned first, unless RPGLogs permits it | Yes |
| D7 | Names, ranks and report links are shown (Arnau), if RPGLogs permits it | Not anonymous | Yes |
| D8 | Comparison results have their own card, apart from the findings, tier counts and night summary (Arnau) | The app's verdicts and other players' numbers are different claims; not lines or WATCHes among the findings | Yes |
| D9 | A gap is INFO, and WATCH only when far behind the median. Boss DPS and item level are shown, never judged (Arnau) | Buffs, luck, enchants and consumables move DPS: the comparison is about gameplay | Yes |
| D10 | Racials (Blood Fury, Eureka!, Elune's Light) share one slot under cooldowns (Arnau) | Not one row per race | Yes |
| D11 | The pull's own item level is read from the log and stored (Arnau) | Not an empty value; it needs a History migration | Costly once stored |
| D12 | Each gap has an INFO and a WATCH step, listed below (Arnau) | WATCH only when far behind | Yes |

Steps for D12, as the distance behind the median (INFO, WATCH):

- Points of uptime: Garrote and Rupture 5, 10; Hemorrhage 3, 6; Death Mark 10, 20; Deadly at 5 stacks 20, 40.
- Points of casts vs possible: Death Mark 10, 20; Shank 4, 15.
- Death Mark held 2, 5 s a minute; Ruptures while it was ready 0.5, 1 a minute; first Death Mark 2, 5 s.
- Energy capped 3, 6 points; wasted CP 1, 2 a minute. Casts a minute: Hemorrhage 1.5, 3; Ghostly Strike 0.5, 1.
- Premeditation, when most kills cast it: INFO at half their median or less, WATCH at none.
- Restore Energy, any frenzy potion, Goblin Sapper Charge: INFO when most kills used it and the pull did not. Every other row only shows.

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [WCL queries and a cached local fetch](tasks/T01-wcl-fetch.md) | S | done | — | no |
| T02 | [WCL events to Facts, checked against the 14 December log](tasks/T02-wcl-facts.md) | M | done | T01 | no |
| T03 | [Pick the kills and compute the gaps](tasks/T03-compare.md) | M | done | T02 | no |
| T04 | [Gap table, mock and gate](tasks/T04-gate.md) | S | agent-verified | T03 | human (gate): Arnau |
| T05 | [Softer Rupture line and Death Mark holds](tasks/T05-softer-verdicts.md) | M | todo | — | no |

## After the gate

**On hold** until RPGLogs answers on [its API terms](reference/wcl-api-terms.md): whether the app may show this data (D7), and whether it may save it (D6).
T05 does not depend on it. Written once that is settled:

- WCL login in the app: PKCE, the client ID set at build time (D1), token kept in the browser, log out, and every failure state (refused, expired, limit reached,
  offline).
- Own item level: read from the log's gear and stored. This adds a `PullRecord` field, so it bumps `HISTORY_SCHEMA` with a
  migration (old pulls read "unknown").
- Comparisons kept in memory for the session (D6), with "Compare" shown again after a reload.
- A short privacy page (what stays in the browser, what goes to WCL), and a credit and link to WCL on the card that suggests no endorsement.
- Onyxia's encounter ID mapped from the log's to WCL's (251084), for the rankings and in `toFacts`.
- "Best similar kills" card on the pull card, with loading, few-matches and no-match states.
- Gap notes in that card: INFO and WATCH (D9); both thresholds of each row in `src/specs/deep-sub/rules.json`.
- Their timeline under the pull's own, on one time scale, with a switch between the five.
- Docs, the wording of the roadmap's D12, live check on the site, close-out.

## Risks to watch

- T02's table shows a metric off by more than its tolerance: the conversion is wrong or WCL lacks the data. Fix it, or leave
  that metric out of the comparison and say so at the gate.
- `forever.warcraftlogs.com/api/v2` returns 404: it did for some minutes on 2026-12-24, cause unknown. Retry later; the app must
  show it as "Warcraft Logs is not answering".

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| Link to the 14 December WCL report, as `WCL_REPORT=<code>` in `.env.local` | Arnau | T02 |
| May the app show names, timelines and medians from public ranked kills? May it save a comparison in the user's browser? Until they permit it, [the terms](reference/wcl-api-terms.md) forbid saving | Arnau asks support@rpglogs.com | the tasks after the gate |
| Can one public client hold both redirect URLs, `http://localhost:…` and the GitHub Pages one, or are two clients needed? | Arnau | the login task |
