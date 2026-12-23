import { round1 } from '../../core/num.ts'
import type { Ev } from '../../core/parse.ts'
import { overlap } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

interface Span { from: number; to: number; removed: boolean }

// The spans of one of the player's own auras that reach into the pull. One removed before it was ever
// applied was up when the log began; one still up at the pull's end closes there, not `removed`.
export function auraSpans({ own, guid, enc, logStart }: PullCtx, matches: (e: Ev) => boolean): Span[] {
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
