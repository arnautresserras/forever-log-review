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

- `fixtures/` and `.env.local` exist only on Arnau's PC: T01–T07 run there, and every live check. Raw WCL answers are cached in `fixtures/wcl/`.
- The repo is public: no player name, report code, token or client secret in code, tests, docs or commits.
- WCL allows 1,000 points an hour per account. Scripts read the cache first.
- [014](../014-m13-beast-mastery-hunter/) also changed the pull card. Its code is in; some of its human checks are open.

## Decisions

| # | Decision | Why, instead of | Reversible? |
|---|---|---|---|
| D1 | The browser fetches live, through PKCE login with one shared public client (Arnau). Its ID is added at build time from a GitHub Actions variable, and is never in the repo | Fresh, and guildmates use their own limit; not a prebuilt reference file, nor a client per user. The API terms bar credentials in open-source projects | Yes |
| D2 | WCL events become `Facts`, and the app's own code measures both sides | Same rules on both; WCL's totals can't give Death Mark timing or a timeline | Costly: every number shown rests on it |
| D3 | The reference is the 5 best-ranked kills within 15% of the pull's length, searched down to rank 2,000. Fewer: use them and say so (Arnau) | The top 100 are much shorter kills, which skews uptimes; not widening the range | Yes |
| D4 | A wipe is compared with the best-ranked kills at least as long, cut to the wipe's length (Arnau) | WCL ranks no wipes; not leaving wipes out | Yes |
| D5 | Shown: score items, casts per minute, boss DPS, item level, consumables and cooldown items (Arnau) | — | Yes |
| D6 | Comparisons live in memory only: gone when the tab closes, never in History or an export (Arnau) | The API terms bar stored copies; not the IndexedDB store planned first, unless RPGLogs permits it | Yes |
| D7 | Names, ranks and report links are shown (Arnau) | Not anonymous: the terms ask to keep the source visible. A "no" from RPGLogs would remove them | Yes |
| D8 | Comparison results have their own card, apart from the findings, tier counts and night summary (Arnau) | The app's verdicts and other players' numbers are different claims; not lines or WATCHes among the findings | Yes |
| D9 | A gap is INFO, and WATCH only when far behind the median. Boss DPS and item level are shown, never judged (Arnau) | Buffs, luck, enchants and consumables move DPS: the comparison is about gameplay | Yes |
| D10 | Racials (Blood Fury, Eureka!, Elune's Light) share one slot under cooldowns (Arnau) | Not one row per race | Yes |
| D11 | The pull's own item level is read from the log and stored (Arnau) | Not an empty value; it needs a History migration | Costly once stored |
| D12 | Each gap has an INFO and a WATCH step, in T07 (Arnau) | WATCH only when far behind | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [WCL queries and a cached local fetch](tasks/T01-wcl-fetch.md) | S | done | — | no |
| T02 | [WCL events to Facts, checked against the 14 December log](tasks/T02-wcl-facts.md) | M | done | T01 | no |
| T03 | [Pick the kills and compute the gaps](tasks/T03-compare.md) | M | done | T02 | no |
| T04 | [Gap table, mock and gate](tasks/T04-gate.md) | S | done | T03 | human (gate): Arnau |
| T05 | [Softer Rupture line and Death Mark holds](tasks/T05-softer-verdicts.md) | M | done | — | no |
| T06 | [Own item level](tasks/T06-item-level.md) | M | done | T05 | no |
| T07 | [Rows and notes as approved](tasks/T07-rows-and-notes.md) | M | done | T06 | no |
| T08 | [Warcraft Logs login](tasks/T08-login.md) | M | agent-verified | — | live |
| T09 | [Fetch and keep a comparison for the session](tasks/T09-session.md) | M | done | T07, T08 | no |
| T10 | [The "Best similar kills" card](tasks/T10-card.md) | M | agent-verified | T09 | live, human: Arnau |
| T11 | [Their timeline under the pull's own](tasks/T11-their-timeline.md) | S | todo | T10 | human: Arnau |
| T12 | [Privacy page, docs, live check and close-out](tasks/T12-close-out.md) | S | todo | T05, T10, T11 | live, human: Arnau |

## Risks to watch

- RPGLogs answers "no" on showing the data: stop before T12 and ask Arnau what the card keeps.
- `forever.warcraftlogs.com/api/v2` returns 404: it did for some minutes on 2026-12-24, cause unknown. Retry later; the app must
  show it as "Warcraft Logs is not answering".

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| May the app show names, timelines and medians from public ranked kills? May it save a comparison in the user's browser? Until they permit it, [the terms](reference/wcl-api-terms.md) forbid saving | Arnau asked support@rpglogs.com on 2026-12-25 | no task waits for it; checked in T12 |
| Register `http://localhost:5173/forever-log-review/`, the dev server's address, on the public client. It holds several URLs; the Pages one is registered, and `http://localhost:8765/` does not match the dev server | Arnau | T08's live check |
