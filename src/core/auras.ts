import { BossAuras } from './boss-auras.ts'
import { round1 } from './num.ts'
import type { Encounter, Ev } from './parse.ts'
import { overlap, type Segment } from './pull.ts'
import type { SharedCtx } from './shared.ts'

// By name, the spans of the player's auras on the pull's boss units, in time order.
export function bossAuraSpans({ events, guid, bosses, enc }: SharedCtx): Map<string, Segment[]> {
  const spans = new Map<string, Segment[]>()
  const add = (name: string, from: number, to: number) => {
    if (!spans.has(name)) spans.set(name, [])
    spans.get(name)?.push([from, to])
  }
  const auras = new BossAuras(bosses, add)
  for (const e of events) {
    auras.died(e)
    if (e.src !== guid || !bosses.has(e.dst)) continue
    if (e.kind === 'SPELL_AURA_APPLIED') auras.apply(e.spell as string, e.dst, e.t)
    else if (e.kind === 'SPELL_AURA_REMOVED') auras.remove(e.spell as string, e.dst, e.t)
  }
  for (const [name, from] of auras.open) add(name, from, enc.end)
  return spans
}

export function uptimeMetrics(ctx: SharedCtx) {
  const { bossSegs, bossTime, spec } = ctx
  const spans = bossAuraSpans(ctx)
  const up = (name: string) => (spans.get(name) ?? []).reduce((sum, [a, b]) => sum + overlap(a, b, bossSegs), 0)
  return {
    uptime_pct: Object.fromEntries(spec.uptime_auras.map((a) => [a, round1((bossTime > 0 ? up(a) / bossTime : 0) * 100)])),
  }
}

// The player's events from the log's start to the pull's end.
interface OwnEvents { own: Ev[]; guid: string; enc: Encounter; logStart: number }

interface Span { from: number; to: number; removed: boolean }

// The spans of one of the player's own auras that reach into the pull. One removed before it was ever
// applied was up when the log began; one still up at the pull's end closes there, not `removed`.
export function auraSpans({ own, guid, enc, logStart }: OwnEvents, matches: (e: Ev) => boolean): Span[] {
  const spans: Span[] = []
  let on: number | null = null
  let seen = false
  for (const e of own) {
    if ((e.kind !== 'SPELL_AURA_APPLIED' && e.kind !== 'SPELL_AURA_REMOVED') || e.dst !== guid || !matches(e)) continue
    if (e.kind === 'SPELL_AURA_APPLIED') on ??= e.t
    else {
      const from: number | null = on ?? (seen ? null : logStart)
      if (from !== null && e.t > enc.start) spans.push({ from, to: e.t, removed: true })
      on = null
    }
    seen = true
  }
  if (on !== null) spans.push({ from: on, to: enc.end, removed: false })
  return spans
}
