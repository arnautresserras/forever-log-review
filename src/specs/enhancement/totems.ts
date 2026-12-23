import { round1 } from '../../core/num.ts'
import { overlap } from '../../core/pull.ts'
import type { PullCtx } from './report.ts'

// The totems the player summoned in the pull, after the last one of each spell from before it, unless a
// Totemic Recall took those back.
export function totems({ own, enc, spec }: PullCtx) {
  const { before_pull_s, recall } = spec.totems
  const before = new Map<string, number>()
  const during: [spell: string, t: number][] = []
  for (const e of own) {
    if (e.t < enc.start - before_pull_s) continue
    if (e.kind === 'SPELL_CAST_SUCCESS' && e.spell === recall && e.t < enc.start) before.clear()
    if (e.kind !== 'SPELL_SUMMON') continue
    const spell = e.spell as string
    if (e.t < enc.start) {
      // Deleted first so the map keeps log order.
      before.delete(spell)
      before.set(spell, e.t)
    } else during.push([spell, e.t])
  }
  return [...before, ...during].map(([spell, t]) => ({ t, spell }))
}

// Plan 013 D5: Windfury Totem is judged by its procs, on any raid member.
export const windfuryProcs = ({ events, raid, spec }: PullCtx): number[] =>
  events
    .filter((e) => (e.kind === 'SPELL_DAMAGE' || e.kind === 'SPELL_MISSED') && e.spellId === spec.windfury_proc_id && raid.includes(e.src))
    .map((e) => e.t)

export function totemMetrics(ctx: PullCtx) {
  const { enc, bossSegs } = ctx
  const procs = windfuryProcs(ctx)
  const ends = [enc.start, ...procs, enc.end]
  const gaps = ends.slice(1).map((b, i) => overlap(ends[i], b, bossSegs))
  return {
    windfury: { procs: procs.length, longest_gap_s: round1(Math.max(...gaps)) },
    totems: totems(ctx).map(({ t, spell }) => ({ at_s: round1(t - enc.start), spell })),
  }
}
