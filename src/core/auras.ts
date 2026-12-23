import { BossAuras } from './boss-auras.ts'
import { round1 } from './num.ts'
import { overlap } from './pull.ts'
import type { SharedCtx } from './shared.ts'

export function uptimeMetrics({ events, guid, bosses, enc, bossSegs, bossTime, spec }: SharedCtx) {
  const up = new Map<string, number>()
  const count = (name: string, from: number, to: number) => up.set(name, (up.get(name) ?? 0) + overlap(from, to, bossSegs))
  const auras = new BossAuras(bosses, count)
  for (const e of events) {
    auras.died(e)
    if (e.src !== guid || !bosses.has(e.dst)) continue
    if (e.kind === 'SPELL_AURA_APPLIED') auras.apply(e.spell as string, e.dst, e.t)
    else if (e.kind === 'SPELL_AURA_REMOVED') auras.remove(e.spell as string, e.dst, e.t)
  }
  for (const [name, from] of auras.open) count(name, from, enc.end)
  return {
    uptime_pct: Object.fromEntries(spec.uptime_auras.map((a) => [a, round1((bossTime > 0 ? (up.get(a) ?? 0) / bossTime : 0) * 100)])),
  }
}
