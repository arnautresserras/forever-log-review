# Lessons for the next plan

## Commands and environment

- Cloud sessions have no `fixtures/`: a criterion that needs it is blocked there. Say where the task runs (007).
- `npm test` prints only totals when not in a terminal. To see case names: `npx vitest run --root . --reporter=verbose` (007).
- Git Bash's grep rejects `\(` inside `-E "..."`: write `[(]` in single quotes (004).
- `git mv` of a whole plan folder can fail on Windows with "Permission denied": move its files one by one (007).
- `task-verifier` is offered only when Claude starts in this repo's folder (001).
- `python -I` does not import from the script's own folder: insert it into `sys.path` first (012).
- Outside CI, Vitest writes a missing golden instead of failing: pair `npm test` with `git status --short test-logs` (012).
- RTK's rewritten `grep -l` can report 0 hits for a pattern that matches: check with `command grep` (012).

## Data and outside services

- A cached oracle file is per fixture and player. A shared cache once gave 914 false mismatches (009).
- Two log times can collide when rounded: keep the log's 0.0001 s in anything stored (007).
- A player's GUID or name can sit in an unexpected field, such as a melee `SPELL_ABSORBED`. Check before printing raw log
  fields (011).
- Synthetic logs cast placeholder or rank-1 spell IDs, so rank checks fire on them (008).
- Guide ability names and tags are unconfirmed until a log shows them (011).
- One player can change build between pulls of one night: check talents per pull, not per log (012).
- Moving metrics between modules reorders a stored pull's keys: promise the same keys and values, not the same bytes (012).
- Reincarnation has no event in the log: the player just casts again after the death (013).
- An aura can be up before the log starts: its first event is then a refresh, a stack change or a removal (013).
- Read a service's terms before planning what to store or show: the ban on stored copies came after the gate and rewrote two decisions (015).
- A boss can have another name in the log than in the guides, or another encounter ID on Warcraft Logs. Its rules then silently don't apply (015).
- An aura can make abilities free, so resource metrics read as waste. Only "Energy capped" knows this; `energy_wasted` and Beast
  Mastery's affordable time do not (015).
- The rogue talent node 105708 is not counted in any tree, so a build near a tie could be named wrongly (015).

## What the verifier keeps finding

- Regex criteria fail on their own wording: a pattern matched a field the task itself required (007, 008).
- A close-out criterion that says "every task is done" includes the close-out itself (007).
- A pull that is left out needs a test for each place it must not appear, such as the unclassified panel (009).
- "The other specs' goldens do not change" fails on a schema bump: every stored record carries the schema number (015).
- A privacy sentence that says "nothing is sent" when one field is: name the exception (015).

## What the owner sends back

- Data the log already holds, left off a screen without asking: the energy lane was added back mid-plan (007).
- Penalising a call made for the team, such as killing totems or using Crippling Poison: show the cost, never as a mistake
  (011).
