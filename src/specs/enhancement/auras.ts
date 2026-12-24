import { auraSpans } from '../../core/auras.ts'
import { round1 } from '../../core/num.ts'
import { overlap } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

export function auraMetrics(ctx: PullCtx) {
  const { enc, casts, bossSegs, bossTime, spec } = ctx
  const { aura_id, spender, spend_window_s } = spec.maelstrom
  const spends = casts.filter((c) => c.spell === spender).map((c) => c.t)
  const uptime = (name: string) =>
    auraSpans(ctx, (e) => e.spell === name).reduce((sum, { from, to }) => sum + overlap(from, to, bossSegs), 0)

  return {
    maelstrom_holds: auraSpans(ctx, (e) => e.spellId === aura_id).map(({ from, to, removed }) => ({
      from_s: round1(from - enc.start),
      held_s: round1(overlap(from, to, bossSegs)),
      used: removed && spends.some((t) => Math.abs(t - to) <= spend_window_s),
    })),
    self_uptime_pct: Object.fromEntries(
      spec.self_auras.map((name) => [name, bossTime ? round1((uptime(name) / bossTime) * 100) : 0]),
    ),
  }
}
