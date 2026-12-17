# Calibration against the sim baseline (T07)

Baseline: `test-logs/sim/deep-sub-baseline.csv`, one 175.7 s run on one target, captured 2026-12-16 with
Arnau's gear and talents `005320011-320003-035220231301101151`. Arnau confirmed on 2026-12-17 that the T02
sample is that run. Fixture: the private log, Karg, 14 Chillhowl wipes. Fixture numbers come from a scratch
script and are not reproduced in CI (roadmap D2).

Arnau ruled on every row on 2026-12-17 (roadmap D14), and the rulings are in `rules.json`. Each ruling that
settles a sim/guide disagreement is also a line in `rules.json` `sim_rulings`.

## 1. D7 thresholds against the baseline

"Sim trips it" means the sim's own run raises the finding. That is a disagreement between the guide rule
and the sim's ideal play.

| Finding (tier) | Threshold now | Sim's value | Sim trips it? | Fixture pulls flagged | Proposal | Arnau's ruling |
|---|---|---|---|---|---|---|
| `dm-wait` (FIX) | held at 4+ CP ≥ 3 s | longest hold 1.9 s | no | 14/14 (3.1–17.4 s) | keep 3 s | keep 3 s |
| `dm-wait-near` (WATCH) | held 1.5–3 s | one hold of 1.9 s (5 CP when Death Mark came ready) | **yes**, once | 7/14 | raise `min_s` to 2, so the sim's hold stays clean | `min_s` 2 s; in `sim_rulings` |
| `rupture-while-dm-ready` (FIX) | any | 0 | no | 13/14 | keep | keep |
| `late-first-dm` (FIX) | > 6 s (guide 4 s) | 2.0 s | no | 14/14 (10.0–13.6 s) | keep 6 s. Every pull trips it: is the gap the opener, or the walk in before the boss is reachable? | keep 6 s |
| `energy-capped` (FIX) | > 5% of alive time | 0% | no | 4/14 (5.5–25.2%) | keep 5% | keep 5% |
| `bleed-uptime` (FIX) | Garrote or Rupture < 90% | Garrote 97.6%, Rupture 90.2% | no, but Rupture clears by 0.2 | 6/14 (71.1–88.8%) | keep 90%: the sim can reach it, just | keep 90% |
| `shank-late` (WATCH) | mean lateness > 2 s | mean 0.57 s | no | 14/14 (2.2–6.3 s) | keep 2 s | keep 2 s |
| `deadly-drop-in-melee` (FIX) | any drop in melee | 3 drops (2.4, 6.9, 6.0 s off) | **yes**, 3 | 11/14 | WATCH instead of FIX: ideal play drops it too, so a drop alone is not a mistake | WATCH; in `sim_rulings` |
| `wasted-cp` (WATCH) | any wasted CP | 2 CP | **yes**, once | 14/14 (1–14 CP) | keep. The Waste score item weighs the amount | keep as WATCH; in `sim_rulings` |
| `ghostly-strike-late` (INFO) | any late cast | 5 of 6 casts late | **yes**, 5 | 14/14 | keep as INFO. The sim casts it only before a Garrote refresh, so lateness is not a mistake | remove the finding (code change, moved to T08); in `sim_rulings` |
| `casts-vs-possible` (INFO) | always shown | Death Mark 16 of 18 | shown | 14/14 | keep | keep |
| `low-rank` (FIX) | ID not in `top_rank` | 0 | no | 14/14 (3–10 casts) | keep | keep |
| `avoidable-death` (FIX) | any | n/a: the sim has no mechanics | no | 11/14 | keep, not checkable against the sim | keep |
| `tank-hit-while-tank-alive` (FIX) | any | n/a: the sim has no mechanics | no | 0/14 | keep, not checkable against the sim | keep |

## 2. Score items

Points use plan D2: `of × clamp((v − zero) / (baseline − zero), 0, 1)`. For a lower-is-better item the
fixture's min earns the most. "Points now" uses the current provisional zero; "points proposed" uses the
proposed zero. Each column gives the points at the fixture's min / median / max value.

| Item (of) | Baseline | Fixture min / median / max | Zero now → points now | Proposed zero → points proposed | Arnau's zero |
|---|---|---|---|---|---|
| Garrote uptime % (5) | 97.6 | 81.9 / 95.9 / 98.4 | 50 → 3.4 / 4.8 / 5.0 | 70 → 2.2 / 4.7 / 5.0 | 70 |
| Rupture uptime % (5) | 90.2 | 71.1 / 91.2 / 97.3 | 50 → 2.6 / 5.0 / 5.0 | 70 → 0.3 / 5.0 / 5.0 | 70 |
| Hemorrhage uptime % (5) | 97.7 | 69.9 / 94.0 / 97.0 | 50 → 2.1 / 4.6 / 4.9 | 70 → 0.0 / 4.3 / 4.9 | 70 |
| Death Mark uptime % (5) | 53.8 | 22.4 / 28.6 / 34.6 | 50 → 0.0 / 0.0 / 0.0 | 10 → 1.4 / 2.1 / 2.8 | 10 |
| Deadly at 5 stacks % (5) | 43.0 | 0.0 / 20.4 / 47.7 | 0 → 0.0 / 2.4 / 5.0 | 0 → 0.0 / 2.4 / 5.0 | 0 |
| Death Mark casts ÷ possible (12.5) | 0.89 | 0.38 / 0.48 / 0.59 | 0.5 → 0.0 / 0.0 / 2.8 | 0.25 → 2.4 / 4.4 / 6.6 | 0.25 |
| Shank casts ÷ possible (12.5) | 0.94 | 0.56 / 0.71 / 0.76 | 0.5 → 1.6 / 5.9 / 7.5 | 0.25 → 5.5 / 8.3 / 9.3 | 0.25 |
| Held at 4+ CP, s per min (8.3) | 2.01 | 3.83 / 9.83 / 18.22 | 10 → 6.4 / 0.2 / 0.0 | 20 → 7.5 / 4.7 / 0.8 | 20 |
| Ruptures while DM ready, per min (8.3) | 0 | 0.00 / 1.14 / 1.65 | 1 → 8.3 / 0.0 / 0.0 | 2 → 8.3 / 3.6 / 1.5 | 2 |
| First Death Mark, s (8.3) | 2.0 | 10.0 / 11.8 / 13.6 | 10 → 0.0 / 0.0 / 0.0 | 20 → 4.6 / 3.8 / 3.0 | 20 |
| Energy capped, % of alive (12.5) | 0 | 0.19 / 1.94 / 25.21 | 20 → 12.4 / 11.3 / 0.0 | 20 → 12.4 / 11.3 / 0.0 | 20 |
| Wasted CP per min (12.5) | 0.68 | 0.40 / 1.65 / 5.34 | 3 → 12.5 / 7.3 / 0.0 | 3 → 12.5 / 7.3 / 0.0 | 3 |

Why the proposals move: under the current zeros, Death Mark uptime and first Death Mark give 0 on every
pull, and DM timing gives 0 on 7 of 14 pulls. An item every pull scores 0 on cannot separate a good pull
from a bad one. Each proposed zero sits a little beyond the fixture's worst value.

Arnau took the proposed zeros, so "now" is the provisional set they replaced. Pull scores, best first, under
Arnau's zeros (provisional zeros in brackets):

| Pull | Alive s | Score proposed (now) | Uptimes | Cooldowns | DM timing | Waste |
|---|---|---|---|---|---|---|
| 14 | 139.0 | 72 (52) | 18.9 | 14.7 | 14.3 | 23.8 |
| 6 | 157.8 | 66 (49) | 16.5 | 11.6 | 14.3 | 23.7 |
| 9 | 156.8 | 65 (52) | 13.9 | 15.2 | 17.2 | 18.4 |
| 13 | 150.7 | 64 (47) | 19.2 | 11.6 | 8.5 | 24.7 |
| 12 | 160.0 | 63 (46) | 22.6 | 15.9 | 9.3 | 15.4 |
| 4 | 150.5 | 62 (43) | 17.1 | 13.9 | 12.1 | 18.7 |
| 10 | 196.9 | 62 (43) | 19.1 | 13.0 | 9.9 | 20.1 |
| 11 | 143.3 | 62 (41) | 19.7 | 14.3 | 12.0 | 15.9 |
| 3 | 113.7 | 56 (38) | 14.5 | 10.8 | 11.4 | 19.5 |
| 8 | 105.3 | 56 (35) | 18.5 | 12.8 | 12.6 | 12.6 |
| 5 | 157.2 | 52 (37) | 20.4 | 10.4 | 8.8 | 12.4 |
| 7 | 109.0 | 49 (35) | 17.0 | 12.6 | 6.9 | 12.7 |
| 2 | 67.8 | 44 (35) | 11.0 | 11.9 | 19.0 | 1.8 |
| 1 | 83.3 | 37 (23) | 6.6 | 9.3 | 16.5 | 4.5 |

Group points are under Arnau's zeros.

## 3. min_alive_s

Fixture alive times, s: 67.8, 83.3, 105.3, 109.0, 113.7, 139.0, 143.3, 150.5, 150.7, 156.8, 157.2, 157.8,
160.0, 196.9. The shortest is 67.8 s, so 30 s and 60 s both score every fixture pull.

| Setting | Now | Proposed | Why | Arnau's ruling |
|---|---|---|---|---|
| `min_alive_s` | 30 | 60 | Below a minute, one Rupture while DM is ready reads as more than 2 per minute and empties its item. No fixture pull is excluded | 60 |
