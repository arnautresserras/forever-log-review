import { auraSpans } from '../../core/auras.ts'
import { round1 } from '../../core/num.ts'
import { overlap, type Segment } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

// Hunter's Mark from any raid member on any boss unit, from before the pull too.
function markSpans({ log, enc, bosses, raid, spec }: PullCtx): Segment[] {
  const spans: Segment[] = []
  // Boss unit → the members whose mark it has.
  const marks = new Map<string, Set<string>>()
  const dead = new Set<string>()
  let on: number | null = null
  for (const e of log) {
    if (e.t > enc.end) break
    if (!bosses.has(e.dst)) continue
    if (e.kind === 'UNIT_DIED') {
      // As for the other boss auras: they end with the unit, unless it was the last one.
      dead.add(e.dst)
      if (dead.size < bosses.size) marks.delete(e.dst)
    } else if (e.spell === spec.support.mark && raid.includes(e.src)) {
      if (e.kind === 'SPELL_AURA_APPLIED') marks.set(e.dst, (marks.get(e.dst) ?? new Set()).add(e.src))
      else if (e.kind === 'SPELL_AURA_REMOVED') marks.get(e.dst)?.delete(e.src)
    }
    const up = [...marks.values()].some((by) => by.size > 0)
    if (up) on ??= e.t
    else if (on !== null) {
      spans.push([on, e.t])
      on = null
    }
  }
  if (on !== null) spans.push([on, enc.end])
  return spans
}

export function supportMetrics(ctx: PullCtx) {
  const { mine, guid, enc, bossSegs, bossTime, spec } = ctx
  const { trueshot, aspect_prefix } = spec.support
  const selfAuras = mine.filter((e) => e.kind.startsWith('SPELL_AURA_') && e.dst === guid)

  // auraSpans sees an aura that was up when the log began only once it is removed. In a pull before that, the
  // first event of the whole log tells: anything but an APPLIED means it was up.
  const ownAura = (name: string): Segment[] => {
    const events = selfAuras.filter((e) => e.spell === name)
    if (events.length && events[0].kind !== 'SPELL_AURA_APPLIED' && !events.some((e) => e.kind === 'SPELL_AURA_REMOVED' && e.t <= enc.end)) {
      return [[enc.start, enc.end]]
    }
    return auraSpans(ctx, (e) => e.spell === name).map(({ from, to }): Segment => [from, to])
  }
  const pct = (spans: Segment[]) =>
    bossTime ? round1((spans.reduce((sum, [a, b]) => sum + overlap(a, b, bossSegs), 0) / bossTime) * 100) : 0

  const aspects = [...new Set(selfAuras.map((e) => e.spell as string))].filter((name) => name.startsWith(aspect_prefix)).sort()
  return {
    support: {
      hunters_mark_pct: pct(markSpans(ctx)),
      trueshot_pct: pct(ownAura(trueshot)),
      aspects: Object.fromEntries(aspects.map((name) => [name, pct(ownAura(name))] as const).filter(([, v]) => v)),
    },
  }
}
