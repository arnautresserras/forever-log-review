import { round1 } from '../../core/num.ts'
import { gaps } from './gaps.ts'
import type { PullCtx } from './report.ts'

export function castMetrics(ctx: PullCtx) {
  const { enc, casts, segs, spec } = ctx
  const { auto_shot, aimed_shot, mana_items } = spec
  const shots = casts.filter((c) => c.spell === auto_shot.spell).map((c) => c.t)
  const aimed = (id: number) => casts.filter((c) => c.spell === aimed_shot.spell && c.id === id)
  const top = aimed(aimed_shot.top_id)

  return {
    auto_shot_gaps: segs.flatMap(([a, b]) => gaps(ctx, shots, a, b, auto_shot.min_gap_s)),
    aimed: {
      top: top.length,
      low: aimed(aimed_shot.low_id).length,
      top_mana: top.reduce((sum, c) => sum + (c.ev.powerCost as number[])[0], 0),
    },
    mana_items: casts.filter((c) => mana_items.includes(c.spell)).map((c) => ({ at_s: round1(c.t - enc.start), spell: c.spell })),
  }
}
