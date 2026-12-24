import { bossAuraSpans } from '../../core/auras.ts'
import { manaSamples, pctAfter, type ManaSample } from '../../core/mana.ts'
import { round1 } from '../../core/num.ts'
import { clip, overlap, without, type Segment } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

const length = (spans: Segment[], segs: Segment[]): number => spans.reduce((sum, [a, b]) => sum + overlap(a, b, segs), 0)

// Boss time during which the last known mana covers the cost (plan 014 D3).
const affordable = ({ enc, bossSegs }: PullCtx, samples: ManaSample[], cost: number): Segment[] =>
  samples.flatMap((s, i) => (s.mana - s.cost >= cost ? clip(bossSegs, s.t, samples[i + 1]?.t ?? enc.end) : []))

interface Ready { from: number; to: number; used: boolean }

// From ready to the next cast, or to the pull's end. A cast before the pull still has its cooldown running,
// and one before its cooldown ended was ready when cast.
function readySpans({ own, enc }: PullCtx, spells: string[], cd: number): Ready[] {
  const out: Ready[] = []
  let ready = enc.start
  for (const e of own) {
    if (e.kind !== 'SPELL_CAST_SUCCESS' || !spells.includes(e.spell as string)) continue
    if (e.t >= enc.start) out.push({ from: Math.min(ready, e.t), to: e.t, used: true })
    ready = Math.max(enc.start, e.t + cd)
  }
  if (ready < enc.end) out.push({ from: ready, to: enc.end, used: false })
  return out
}

export function cooldownMetrics(ctx: PullCtx) {
  const { enc, bossSegs, spec } = ctx
  const { cooldowns_s, mana_costs, sting, held_cooldowns, hawk_slot, aimed_shot } = spec
  const samples = manaSamples(ctx.own)
  const down = without(bossSegs, bossAuraSpans(ctx).get(sting) ?? [])

  const holds = (spell: string) => {
    const paid = affordable(ctx, samples, mana_costs[spell])
    return readySpans(ctx, [spell], cooldowns_s[spell]).map(({ from, to, used }) => ({
      ready_s: round1(from - enc.start),
      held_s: round1(overlap(from, to, bossSegs)),
      affordable_s: round1(overlap(from, to, paid)),
      used,
    }))
  }
  const idle = (spells: string[], cost: number) => {
    const ready = readySpans(ctx, spells, cooldowns_s[spells[0]]).map(({ from, to }): Segment => [from, to])
    return round1(length(ready, affordable(ctx, samples, cost)))
  }

  const pcts = samples.filter((s) => s.t >= enc.start).map(pctAfter)
  return {
    sting: {
      down_s: round1(length(down, bossSegs)),
      down_affordable_s: round1(length(down, affordable(ctx, samples, mana_costs[sting]))),
    },
    cooldown_holds: Object.fromEntries(held_cooldowns.map((spell) => [spell, holds(spell)])),
    hawk_idle_s: idle(hawk_slot, mana_costs[hawk_slot[0]]),
    aimed_idle_s: Object.fromEntries(
      [aimed_shot.low_mana, aimed_shot.top_mana].map((cost) => [String(cost), idle([aimed_shot.spell], cost)]),
    ),
    mana: {
      min_pct: pcts.length ? round1(Math.min(...pcts)) : null,
      end_pct: pcts.length ? round1(pcts[pcts.length - 1]) : null,
    },
  }
}
