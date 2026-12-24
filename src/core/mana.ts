import type { Ev } from './parse.ts'

const MANA = 0

export interface ManaSample { t: number; mana: number; max: number; cost: number }

// Mana before the cost at each of the player's casts and swings.
export function manaSamples(own: Ev[]): ManaSample[] {
  const out: ManaSample[] = []
  for (const e of own) {
    if (e.kind !== 'SPELL_CAST_SUCCESS' && e.kind !== 'SWING_DAMAGE') continue
    const types = e.powerTypes as number[]
    if (types.length !== 1 || types[0] !== MANA) continue
    out.push({ t: e.t, mana: (e.curPower as number[])[0], max: (e.maxPower as number[])[0], cost: e.powerCost?.[0] ?? 0 })
  }
  return out
}

// Mana after the cost, as a % of max.
export const pctAfter = ({ mana, max, cost }: Omit<ManaSample, 't'>) => ((mana - cost) / max) * 100
