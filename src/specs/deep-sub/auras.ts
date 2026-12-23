import { BossAuras } from '../../core/boss-auras.ts'
import { round1, round2 } from '../../core/num.ts'
import { overlap } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

// Deadly Poison stacks per boss unit; the pull's stacks are the highest of them.
export class DeadlyStacks {
  private on = new Map<string, number>()
  get max(): number {
    return Math.max(0, ...this.on.values())
  }
  of(unit: string): number {
    return this.on.get(unit) ?? 0
  }
  set(unit: string, stacks: number): void {
    this.on.set(unit, stacks)
  }
}

interface Drop {
  at: number
  off_s: number
  cause: 'movement' | 'in_melee'
}

// One pass in log order, as the oracle: the bleed context of a Death Mark is the auras open when
// it is cast, and a Deadly drop's cause looks at the swings its unit has taken so far.
export function auraMetrics({ events, guid, bosses, enc, bossSegs, bossTime, spec }: PullCtx) {
  const { deadly } = spec
  const auras = new BossAuras(bosses, () => {})
  const stacks = new DeadlyStacks()
  const swings = new Map<string, number[]>([...bosses].map((b) => [b, []]))
  const removedAt = new Map<string, number>()
  const applied = new Set<string>()
  const bleedCtx: Record<string, number> = {}
  let last = enc.start
  let area = 0
  let atMax = 0
  const drops: Drop[] = []
  const advance = (t: number) => {
    const span = overlap(last, t, bossSegs)
    area += stacks.max * span
    if (stacks.max >= deadly.max_stacks) atMax += span
    last = t
  }

  for (const e of events) {
    if (auras.died(e) && stacks.of(e.dst) > 0) {
      advance(e.t)
      stacks.set(e.dst, 0)
    }
    if (e.src !== guid) continue
    if (e.kind === 'SWING_DAMAGE' || e.kind === 'SWING_MISSED') swings.get(e.dst)?.push(e.t)
    if (e.kind === 'SPELL_CAST_SUCCESS' && e.spell === 'Death Mark') {
      const key = spec.bleed_context_auras.filter((a) => auras.open.has(a)).sort().join('+')
      bleedCtx[key] = (bleedCtx[key] ?? 0) + 1
    }
    if (!e.kind.startsWith('SPELL_AURA') || !bosses.has(e.dst)) continue
    const name = e.spell as string
    if (e.kind === 'SPELL_AURA_APPLIED') {
      applied.add(name)
      auras.apply(name, e.dst, e.t)
    } else if (e.kind === 'SPELL_AURA_REMOVED') auras.remove(name, e.dst, e.t)
    if (name !== deadly.aura) continue
    advance(e.t)
    if (e.kind === 'SPELL_AURA_APPLIED') {
      const removed = removedAt.get(e.dst)
      if (removed !== undefined) {
        const from = removed - deadly.swing_window_s
        const pts = [from, ...(swings.get(e.dst) as number[]).filter((s) => from <= s && s <= removed), removed]
        let gap = -Infinity
        for (let i = 1; i < pts.length; i++) gap = Math.max(gap, pts[i] - pts[i - 1])
        drops.push({
          at: round1(removed - enc.start),
          off_s: round1(e.t - removed),
          cause: gap > deadly.movement_gap_s ? 'movement' : 'in_melee',
        })
        removedAt.delete(e.dst)
      }
      stacks.set(e.dst, 1)
    } else if (e.kind === 'SPELL_AURA_APPLIED_DOSE') {
      stacks.set(e.dst, e.stacks as number)
    } else if (e.kind === 'SPELL_AURA_REMOVED') {
      stacks.set(e.dst, 0)
      removedAt.set(e.dst, e.t)
    }
  }
  advance(enc.end)

  const perBossTime = (x: number) => (bossTime > 0 ? x / bossTime : 0)
  return {
    death_mark_bleed_ctx: bleedCtx,
    deadly: { avg_stacks: round2(perBossTime(area)), pct_at_5: round1(perBossTime(atMax) * 100), drops },
    // Played with Crippling Poison on the boss and no Deadly Poison at all (plan 011 D6).
    crippling_only: applied.has(deadly.crippling_aura) && !applied.has(deadly.aura),
  }
}
