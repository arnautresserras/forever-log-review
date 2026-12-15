import { overlap } from '../../core/pull.ts'
import { round1, round2 } from './num.ts'
import type { PullCtx } from './report.ts'

interface Drop {
  at: number
  off_s: number
  cause: 'movement' | 'in_melee'
}

// One pass in log order, as the oracle: the bleed context of a Death Mark is the auras open when
// it is cast, and a Deadly drop's cause looks at the swings seen so far.
export function auraMetrics({ events, guid, boss, enc, segs, alive, spec }: PullCtx) {
  const { deadly } = spec
  const open = new Map<string, number>()
  const up = new Map<string, number>()
  const swings: number[] = []
  const bleedCtx: Record<string, number> = {}
  let stacks = 0
  let last = enc.start
  let area = 0
  let atMax = 0
  let removedAt: number | null = null
  const drops: Drop[] = []

  for (const e of events) {
    if (e.src !== guid) continue
    if ((e.kind === 'SWING_DAMAGE' || e.kind === 'SWING_MISSED') && e.dst === boss) swings.push(e.t)
    if (e.kind === 'SPELL_CAST_SUCCESS' && e.spell === 'Death Mark') {
      const key = spec.bleed_context_auras.filter((a) => open.has(a)).sort().join('+')
      bleedCtx[key] = (bleedCtx[key] ?? 0) + 1
    }
    if (!e.kind.startsWith('SPELL_AURA') || e.dst !== boss) continue
    const name = e.spell as string
    if (e.kind === 'SPELL_AURA_APPLIED') {
      open.set(name, e.t)
    } else if (e.kind === 'SPELL_AURA_REMOVED' && open.has(name)) {
      up.set(name, (up.get(name) ?? 0) + overlap(open.get(name) as number, e.t, segs))
      open.delete(name)
    }
    if (name !== deadly.aura) continue
    const span = overlap(last, e.t, segs)
    area += stacks * span
    if (stacks >= deadly.max_stacks) atMax += span
    last = e.t
    if (e.kind === 'SPELL_AURA_APPLIED') {
      if (removedAt !== null) {
        const from = removedAt - deadly.swing_window_s
        const pts = [from, ...swings.filter((s) => from <= s && s <= (removedAt as number)), removedAt]
        let gap = -Infinity
        for (let i = 1; i < pts.length; i++) gap = Math.max(gap, pts[i] - pts[i - 1])
        drops.push({
          at: round1(removedAt - enc.start),
          off_s: round1(e.t - removedAt),
          cause: gap > deadly.movement_gap_s ? 'movement' : 'in_melee',
        })
      }
      stacks = 1
      removedAt = null
    } else if (e.kind === 'SPELL_AURA_APPLIED_DOSE') {
      stacks = e.stacks as number
    } else if (e.kind === 'SPELL_AURA_REMOVED') {
      stacks = 0
      removedAt = e.t
    }
  }
  for (const [name, a] of open) up.set(name, (up.get(name) ?? 0) + overlap(a, enc.end, segs))
  const tail = overlap(last, enc.end, segs)
  area += stacks * tail
  if (stacks >= deadly.max_stacks) atMax += tail

  return {
    uptime_pct: Object.fromEntries(spec.uptime_auras.map((a) => [a, round1(((up.get(a) ?? 0) / alive) * 100)])),
    death_mark_bleed_ctx: bleedCtx,
    deadly: { avg_stacks: round2(area / alive), pct_at_5: round1((atMax / alive) * 100), drops },
  }
}
