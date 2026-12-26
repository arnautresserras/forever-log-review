# 016 Player comparison for Enhancement and Beast Mastery

Links: [ROADMAP](../ROADMAP.md) M14 · pattern: [015](../implemented/015-m8-player-comparison/plan.md) · [WCL facts for these specs](reference/wcl-shaman-hunter.md) ·
[WCL API facts](../implemented/015-m8-player-comparison/reference/wcl-api.md)

## Goal and done means

- On any Enhancement or Beast Mastery pull card on the live site, "Compare with similar kills" works as it does for Deep Sub: 5 best similar kills,
  notes, full table, and a kill's timeline under the pull's own.
- The table also has each spec's extra rows (D3).
- Arnau has read real gap tables for both specs and ruled on every row and threshold.
- Deep Sub's comparison is unchanged.

## Non-goals

- Any change to a pull's score, night summary or trends (Arnau).
- Confirming the two specs' provisional sim baselines (Arnau).
- Specs the app does not review (Arnau).

Changing a finding's threshold is **not** a non-goal: Arnau left it open, and the gate decides.

## Current state

- At `042214c`: tests, typecheck and lint pass. `npm run wcl-check` for Deep Sub on 14 December: 14 pulls, 550 values, 0 not explained.
- Login (`auth.ts`), kill picking (`pick.ts`), session and card (`similar.tsx`) name no spec. A spec gets the card once its `rules.json` has `compare`.
- Three things are Deep Sub only: the rankings query in `api.ts`, the event conversion in `facts.ts`, and the scripts `wcl-check` and `wcl-gaps`.
- The top 2,000 holds 88–570 similar Enhancement kills per boss and 298–1,011 Beast Mastery ones, on four bosses.

## Constraints

- `fixtures/` and `.env.local` exist only on Arnau's PC: every task here runs there.
- The repo is public: no player name, report code, token or client secret in code, tests, docs or commits. Pass names and codes through the environment.
- `main` deploys on push, and `compare` in a spec's rules turns its card on: **push nothing of this plan before the release task** (D5).
- WCL allows 1,000 points an hour per account. Scripts read `fixtures/wcl/` first.
- Enhancement can be checked against a log only on 10 Chillhowl wipes (14 December, pulls 1–8, 13 and 14). In the 23 December report the shaman was Restoration.

## Decisions

| # | Decision | Why, instead of | Reversible? |
|---|---|---|---|
| D1 | The card, picking, wipes, login and in-memory storage are Deep Sub's (015 D1–D10) (Arnau) | One feature to learn; not a card per spec | Yes |
| D2 | WCL events become `Facts` for these specs too, checked against the 14 December log | Same rules on both sides; not WCL's totals | Costly: every number shown rests on it |
| D3 | Extra rows. Judged: longest Stormstrike hold, longest Windfury gap; pet idle, Aimed Shot unused. Context, never judged: Flurry uptime, mana at the end; pet and hawk damage %, Hunter's Mark uptime (Arnau) | Judge only what the player controls; not all eight, not none | Yes |
| D4 | A kill without Windfury procs is left out of the Windfury row, and the row says how many kills it rests on. The pull's own gap still shows (Arnau) | One such kill would stretch the range to its whole length | Yes |
| D5 | Both specs go live together, after one gate that Arnau reads alone (Arnau) | Not two gates and two live checks | Yes |
| D6 | A spec's `compare` rules name its WCL class and spec, the raid-wide spell IDs it needs, and the casts that summon a real pet. The raid-wide events come from one more request per kill | Not the whole raid's events; not spec names in shared code | Yes |
| D7 | Everything read from WCL is cached per spec and encounter | Keyed by encounter alone, two specs would share rankings | Yes |

## Tasks

| ID | Task | Size | Status | Depends on | Live / human check |
|---|---|---|---|---|---|
| T01 | [Rankings and raid-wide events per spec](tasks/T01-queries-per-spec.md) | M | done | — | no |
| T02 | [Enhancement events to Facts, checked against the log](tasks/T02-enhancement-facts.md) | M | done | T01 | no |
| T03 | [Beast Mastery events to Facts, checked against the log](tasks/T03-beast-mastery-facts.md) | M | done | T02 | no |
| T04 | [Extra rows](tasks/T04-extra-rows.md) | M | done | T03 | no |
| T05 | [Gap tables and gate](tasks/T05-gate.md) | S | agent-verified | T04 | human (gate): Arnau |

## After the gate

Written as task files once Arnau has ruled:

- Rows, consumables, slots and note thresholds as ruled, for both specs.
- Findings whose threshold the ruling changes, if any. A change to stored data needs a `HISTORY_SCHEMA` bump.
- Release: goldens, `CLAUDE.md`, privacy page if what is sent changed, push, live check on one pull of each spec, close-out.

## Risks to watch

- RPGLogs answers "no" on showing the data: stop and ask Arnau what the card keeps, for all three specs.
- Many kills "dropped" in `wcl-gaps` output: the conversion throws on something these classes do. Fix it before the gate; do not let the median rest on 2 kills.

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| Is there a WCL report of a night with other bosses where the shaman played Enhancement? It would widen T02's check beyond Chillhowl | Arnau | T05, not blocking |
| May the app show names, ranks and timelines of public kills? Asked on 2026-12-25, no reply yet (roadmap) | Arnau | release |
