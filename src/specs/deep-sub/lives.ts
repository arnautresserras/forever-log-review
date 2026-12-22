import { hostile } from '../../core/pull.ts'
import { round1 } from './num.ts'
import type { PullCtx } from './report.ts'

export interface RecapHit {
  dt: number
  ability: string
  spell_id: number | null
  amount: number
}

export interface Death {
  at_s: number
  killing_blow: Omit<RecapHit, 'dt'> | null
  recap: RecapHit[]
}

// Recap hits come from the pull's events only (plan 003 D9).
export function lives({ events, guid, enc, segs, alive, spec }: PullCtx) {
  const taken: { t: number; ability: string; spellId: number | null; amount: number }[] = []
  const deathTimes: number[] = []
  for (const e of events) {
    if (e.dst !== guid) continue
    if (e.kind === 'UNIT_DIED') deathTimes.push(e.t)
    else if (!hostile(e.src)) continue
    else if (e.kind === 'SPELL_DAMAGE' || e.kind === 'SPELL_PERIODIC_DAMAGE') {
      taken.push({ t: e.t, ability: e.spell as string, spellId: e.spellId as number, amount: e.amount as number })
    } else if (e.kind === 'SWING_DAMAGE') {
      taken.push({ t: e.t, ability: 'Melee', spellId: null, amount: e.amount as number })
    }
  }

  const deaths: Death[] = deathTimes.map((d) => {
    const recap = taken
      .filter((h) => d - spec.death_recap_s <= h.t && h.t <= d)
      .map((h) => ({ dt: round1(h.t - d), ability: h.ability, spell_id: h.spellId, amount: Math.trunc(h.amount) }))
    const last = recap.at(-1)
    return {
      at_s: round1(d - enc.start),
      killing_blow: last ? { ability: last.ability, spell_id: last.spell_id, amount: last.amount } : null,
      recap,
    }
  })

  return {
    alive_s: round1(alive),
    alive_segments: segs.map(([a, b]) => [round1(a - enc.start), round1(b - enc.start)]),
    died_at_s: deathTimes.length ? round1(deathTimes[0] - enc.start) : null,
    deaths,
  }
}
