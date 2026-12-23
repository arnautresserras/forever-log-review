import { round1 } from '../../core/num.ts'
import type { Ev } from '../../core/parse.ts'
import { overlap, type Segment } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

const MANA = 0

interface Sample { t: number; pct: number }

// Mana after the cost, as a % of max, at each of the player's casts and swings.
function manaSamples(own: Ev[]): Sample[] {
  const out: Sample[] = []
  for (const e of own) {
    if (e.kind !== 'SPELL_CAST_SUCCESS' && e.kind !== 'SWING_DAMAGE') continue
    const types = e.powerTypes as number[]
    if (types.length !== 1 || types[0] !== MANA) continue
    const cur = (e.curPower as number[])[0] - (e.powerCost?.[0] ?? 0)
    out.push({ t: e.t, pct: (cur / (e.maxPower as number[])[0]) * 100 })
  }
  return out
}

// Plan 013 D6: the shock slot is free from its cooldown after a shock or a Fire Nova to the next one.
function shockIdle({ own, enc, bossSegs, spec }: PullCtx, samples: Sample[]): Record<string, number> {
  const { spells, slot_spells, cooldown_s, idle_mana_pcts } = spec.shocks
  const free: Segment[] = []
  let start = enc.start
  for (const e of own) {
    if (e.kind !== 'SPELL_CAST_SUCCESS' || !(spells.includes(e.spell as string) || slot_spells.includes(e.spell as string))) continue
    if (e.t > start) free.push([start, e.t])
    start = Math.max(start, e.t + cooldown_s)
  }
  if (enc.end > start) free.push([start, enc.end])

  const ready = free.flatMap(([a, b]) =>
    bossSegs.map(([x, y]): Segment => [Math.max(a, x), Math.min(b, y)]).filter(([x, y]) => x < y))
  // Each sample's mana holds until the next one.
  const idle = samples.map(({ t, pct }, i) => ({ pct, s: overlap(t, samples[i + 1]?.t ?? enc.end, ready) }))
  return Object.fromEntries(
    idle_mana_pcts.map((min) => [min, round1(idle.reduce((sum, { pct, s }) => sum + (pct >= min ? s : 0), 0))]),
  )
}

export function manaMetrics(ctx: PullCtx) {
  const samples = manaSamples(ctx.own)
  const inPull = samples.filter((s) => s.t >= ctx.enc.start).map((s) => s.pct)
  return {
    shock_idle_s: shockIdle(ctx, samples),
    mana: {
      min_pct: inPull.length ? round1(Math.min(...inPull)) : null,
      end_pct: inPull.length ? round1(inPull[inPull.length - 1]) : null,
    },
  }
}
