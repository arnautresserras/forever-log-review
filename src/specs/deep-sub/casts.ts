import type { Ev } from '../../core/parse.ts'
import { sameLife } from '../../core/pull.ts'
import { floorDiv, round1, round2 } from './num.ts'
import type { PullCtx } from './report.ts'

export interface Cast {
  t: number
  spell: string
  cpSpent: number
}

// The CP element of a finisher's powerCost; a builder (power type 3 only) spends none.
export const cpSpent = (e: Ev): number => ((e.powerTypes as number[]).length > 1 ? Math.trunc((e.powerCost as number[])[1]) : 0)

export const playerCasts = (events: Ev[], guid: string): Cast[] =>
  events
    .filter((e) => e.kind === 'SPELL_CAST_SUCCESS' && e.src === guid)
    .map((e) => ({ t: e.t, spell: e.spell as string, cpSpent: cpSpent(e) }))

// Like Python's dict(Counter(...)); a number key becomes a string, as in the oracle's JSON.
function count(items: (string | number)[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const k of items) out[String(k)] = (out[String(k)] ?? 0) + 1
  return out
}

export function castMetrics({ casts, segs, alive, enc, spec }: PullCtx) {
  const times = (spell: string) => casts.filter((c) => c.spell === spell).map((c) => c.t)
  const lateness = (spell: string, cd: number) => {
    const ts = times(spell)
    const out: number[] = []
    for (let i = 1; i < ts.length; i++) if (sameLife(segs, ts[i - 1], ts[i])) out.push(round2(ts[i] - ts[i - 1] - cd))
    return out
  }
  const cds = Object.entries(spec.cooldowns_s)
  const firstDeathMark = casts.find((c) => c.spell === 'Death Mark')?.t ?? enc.end

  return {
    casts: count(casts.map((c) => c.spell)),
    possible: Object.fromEntries(cds.map(([s, cd]) => [s, floorDiv(alive, cd) + 1])),
    lateness_s: Object.fromEntries(cds.map(([s, cd]) => [s, lateness(s, cd)])),
    finisher_cp: Object.fromEntries(spec.tracked_finishers.map((s) => [s, count(casts.filter((c) => c.spell === s).map((c) => c.cpSpent))])),
    first_death_mark_s: round1(firstDeathMark - enc.start),
  }
}
