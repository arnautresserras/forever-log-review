import { pyRound, round1 } from '../../core/num.ts'
import type { Encounter, Ev } from '../../core/parse.ts'
import { overlap, without, type Segment } from '../../core/pull.ts'
import type { EncounterRules } from '../../core/rules.ts'
import type { PullCtx } from './report.ts'

export const ENERGY = 3
const COMBO_POINTS = 4

// As the oracle: while an aura that makes every ability free is on the player, whoever put it there, full
// energy wastes nothing. Outside add windows, whose time is already left out.
export function freeWindows(events: Ev[], enc: Encounter, guid: string, adds: Segment[], encRules: EncounterRules | undefined): Segment[] {
  const auras = encRules?.free_cast_auras ?? {}
  const windows: Segment[] = []
  let on: number | null = null
  for (const e of events) {
    if (e.dst !== guid || e.spellId === undefined || !(e.spellId in auras)) continue
    if (e.kind === 'SPELL_AURA_APPLIED') on = e.t
    else if (e.kind === 'SPELL_AURA_REMOVED' && on !== null) {
      windows.push([on, e.t])
      on = null
    }
  }
  if (on !== null) windows.push([on, enc.end])
  return without(windows, adds)
}

export function resourceMetrics({ events, enc, guid, segs, adds, bossSegs, encRules, spec }: PullCtx) {
  const samples: [t: number, energy: number][] = []
  let energyWasted = 0
  const cpWasted: Record<string, number> = {}
  for (const e of events) {
    if (e.src !== guid) continue
    // The advanced block describes the caster on these two kinds; its first power is the sample.
    if ((e.kind === 'SPELL_CAST_SUCCESS' || e.kind === 'SWING_DAMAGE') && (e.powerTypes as number[])[0] === ENERGY) {
      samples.push([e.t, (e.curPower as number[])[0]])
    }
    if (e.kind !== 'SPELL_ENERGIZE' || !((e.over as number) > 0)) continue
    if (e.powerType === COMBO_POINTS) cpWasted[e.spell as string] = (cpWasted[e.spell as string] ?? 0) + (e.over as number)
    if (e.powerType === ENERGY) energyWasted += e.over as number
  }

  // As the oracle: the whole interval between two capped samples counts if it touches alive time,
  // minus its part on adds (plan 011 D4) and its part with free casts.
  const free = freeWindows(events, enc, guid, adds, encRules)
  let capped = 0
  for (let i = 1; i < samples.length; i++) {
    const [t1, e1] = samples[i - 1]
    const [t2, e2] = samples[i]
    if (e1 >= spec.energy_cap && e2 >= spec.energy_cap && overlap(t1, t2, segs) > 0) {
      capped += t2 - t1 - overlap(t1, t2, adds) - overlap(t1, t2, free)
    }
  }

  return {
    energy_capped_s: round1(capped),
    // Boss time with free casts, which energy capped % leaves out.
    free_casts_s: round1(free.reduce((sum, [a, b]) => sum + overlap(a, b, bossSegs), 0)),
    energy_wasted: pyRound(energyWasted, 0),
    cp_wasted: cpWasted,
  }
}
