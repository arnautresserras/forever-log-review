import { floorDiv, round2 } from './num.ts'
import type { Ev } from './parse.ts'
import { inWindow, sameLife } from './pull.ts'
import type { SharedCtx } from './shared.ts'

export interface Cast {
  t: number
  spell: string
  id: number
  // The log event, for what only one spec reads of a cast.
  ev: Ev
}

export const playerCasts = (events: Ev[], guid: string): Cast[] =>
  events
    .filter((e) => e.kind === 'SPELL_CAST_SUCCESS' && e.src === guid)
    .map((e) => ({ t: e.t, spell: e.spell as string, id: e.spellId as number, ev: e }))

// Like Python's dict(Counter(...)); a number key becomes a string, as in the oracle's JSON.
export function count(items: (string | number)[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const k of items) out[String(k)] = (out[String(k)] ?? 0) + 1
  return out
}

type CastIds = Record<string, Record<string, number>>

export function castMetrics({ casts, segs, adds, bossTime, spec }: SharedCtx) {
  const times = (spell: string) => casts.filter((c) => c.spell === spell).map((c) => c.t)
  const lateness = (spell: string, cd: number) => {
    const ts = times(spell)
    const out: number[] = []
    for (let i = 1; i < ts.length; i++) if (sameLife(segs, ts[i - 1], ts[i])) out.push(round2(ts[i] - ts[i - 1] - cd))
    return out
  }
  const cds = Object.entries(spec.cooldowns_s)
  const castIds: CastIds = Object.fromEntries(
    [...new Set(casts.map((c) => c.spell))].map((s) => [s, count(casts.filter((c) => c.spell === s).map((c) => c.id))]),
  )

  return {
    casts: count(casts.map((c) => c.spell)),
    // Of the spells in `possible`, the casts made on boss time.
    casts_on_boss: Object.fromEntries(cds.map(([s]) => [s, times(s).filter((t) => !inWindow(adds, t)).length])),
    // Null on a pull stored before schema 3 (plan 008 D8): it reads as unknown, not as no casts.
    cast_ids: castIds as CastIds | null,
    possible: Object.fromEntries(cds.map(([s, cd]) => [s, floorDiv(bossTime, cd) + 1])),
    lateness_s: Object.fromEntries(cds.map(([s, cd]) => [s, lateness(s, cd)])),
  }
}
