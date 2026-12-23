import { floorDiv, round1 } from '../../core/num.ts'
import { inWindow, overlap, sameLife } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

export function castMetrics({ enc, casts, segs, adds, bossSegs, bossTime, spec }: PullCtx) {
  const stormstrikes = casts.filter((c) => c.spell === 'Stormstrike').map((c) => c.t)
  const cd = spec.cooldowns_s.Stormstrike
  const holds: { ready_s: number; held_s: number }[] = []
  for (let i = 1; i < stormstrikes.length; i++) {
    const [a, b] = [stormstrikes[i - 1], stormstrikes[i]]
    if (sameLife(segs, a, b)) holds.push({ ready_s: round1(a + cd - enc.start), held_s: round1(overlap(a + cd, b, bossSegs)) })
  }

  return {
    stormstrike_holds: holds,
    shocks: {
      casts: casts.filter((c) => spec.shocks.spells.includes(c.spell) && !inWindow(adds, c.t)).length,
      possible: floorDiv(bossTime, spec.shocks.cooldown_s) + 1,
    },
  }
}
