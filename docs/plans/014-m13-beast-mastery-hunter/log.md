# 014 Beast Mastery Hunter — log

History for this plan. Agents add to it; nobody reads it to do a task.

## Found while working

- `aura_spans` misses a self buff that was up when the log began, in the pulls before its first removal. Enhancement's
  `self_uptime_pct` has the same blind spot, in Python and in TypeScript. (T03, won't fix here: this plan leaves
  Enhancement's numbers alone)
- Timeline marker labels have two rows: with three markers close together, such as a feign, a death and a res, the first and
  third can overlap. Not seen in a browser. (T07, won't fix here: the limit was there before; look for it in T09's human
  check)
- `src/timeline.ts` named Feign Death in shared code, against plan 012 D3; the text is now the spec's. (T11, fixed)

## Changes

- 2026-12-24, T01: a timed cast ends at `Cast Time`, not `Effective Time`: the sim spends Aimed Shot's mana then.
- 2026-12-24, T01: `SPELL_SUMMON` is written when the hawk arrives, not at the cast: the raid logs do so.
- 2026-12-24, T01: 17531 and 27869 are in the raid logs, so they carry no "not confirmed by a log" mark.
- 2026-12-24: "After the gate" became T05–T11, after a second interview. Dropped from that outline: showing pet damage share,
  cast counts, Hunter's Mark, Trueshot Aura, aspects and mana on the card. Arnau: what is judged is shown, the rest is too much
  on screen (D16).
- 2026-12-24: D12 covered only the card's DPS; it now covers the night table and the damage share bars too (Arnau).
