import { auraSpans } from '../../core/auras.ts'
import { BossAuras } from '../../core/boss-auras.ts'
import { isOwnBuild, pullBuilds } from '../../core/build.ts'
import { manaSamples } from '../../core/mana.ts'
import { round1, round4 } from '../../core/num.ts'
import type { Facts } from '../../core/parse.ts'
import { aliveTime, clip, sameLife, selectPulls, without, type Segment } from '../../core/pull.ts'
import { buildShared } from '../../core/shared.ts'
import type { SharedTimeline } from '../spec.ts'
import { pullCtx, type PullCtx } from './report.ts'
import type { Rules, SpecRules } from './rules.ts'
import { totems, windfuryProcs } from './totems.ts'

// Rule-free primitives of one pull (plan 007 D2), stored with the pull in History. Times are
// seconds from pull start, rounded to 0.0001. Changing this shape bumps HISTORY_SCHEMA.
export interface Timeline extends SharedTimeline {
  casts: { t: number; spell: string }[]
  // On the boss.
  auras: { aura: string; from: number; to: number }[]
  // On the player: the self buffs and the ready Maelstrom. One from before the pull starts at 0.
  buffs: { aura: string; from: number; to: number }[]
  // The first point is the stacks carried into the pull, at 0.
  maelstrom: { t: number; stacks: number }[]
  // Mana before paying `cost`.
  mana: { t: number; mana: number; max: number; cost: number }[]
  // A totem from before the pull has a negative `t`.
  totems: { t: number; spell: string }[]
  // Windfury Totem's, on any raid member.
  procs: number[]
}

// The array keys an import checks, next to the shared `alive` and `adds`.
export const timelineKeys = ['casts', 'auras', 'buffs', 'maelstrom', 'mana', 'totems', 'procs'] satisfies (keyof Timeline)[]

function maelstromStacks({ own, guid, enc, spec }: PullCtx, at: (t: number) => number): Timeline['maelstrom'] {
  let carried = 0
  const points: Timeline['maelstrom'] = []
  for (const e of own) {
    if (e.dst !== guid || e.spellId !== spec.maelstrom.stacks_id) continue
    const stacks =
      e.kind === 'SPELL_AURA_APPLIED' ? 1 : e.kind === 'SPELL_AURA_APPLIED_DOSE' ? (e.stacks as number) : e.kind === 'SPELL_AURA_REMOVED' ? 0 : undefined
    if (stacks === undefined) continue
    if (e.t < enc.start) carried = stacks
    else points.push({ t: at(e.t), stacks })
  }
  return [{ t: 0, stacks: carried }, ...points]
}

function bossAuras({ events, guid, bosses, enc, spec }: PullCtx, at: (t: number) => number): Timeline['auras'] {
  const out: Timeline['auras'] = []
  const add = (aura: string, from: number, to: number) => {
    if (spec.uptime_auras.includes(aura)) out.push({ aura, from: at(from), to: at(to) })
  }
  const onBoss = new BossAuras(bosses, add)
  for (const e of events) {
    onBoss.died(e)
    if (e.src !== guid || !bosses.has(e.dst)) continue
    if (e.kind === 'SPELL_AURA_APPLIED') onBoss.apply(e.spell as string, e.dst, e.t)
    else if (e.kind === 'SPELL_AURA_REMOVED') onBoss.remove(e.spell as string, e.dst, e.t)
  }
  for (const [aura, from] of onBoss.open) add(aura, from, enc.end)
  return out
}

// One timeline per pull, in buildReport's order; none for a pull in another build (plan 013 D3).
export function buildTimelines(facts: Facts, guid: string, rules: Rules): (Timeline | undefined)[] {
  const minRaidSize = rules.spec.pulls.min_raid_size
  const builds = pullBuilds(facts, guid, minRaidSize)
  const mine = facts.events.filter((e) => e.src === guid)
  return selectPulls(facts, guid, minRaidSize).pulls.map((enc, i) => {
    if (!isOwnBuild(builds[i], rules.spec)) return undefined
    const ctx = pullCtx(buildShared(facts, enc, i + 1, guid, rules).ctx, facts, rules, mine)
    const at = (t: number) => round4(t - enc.start)
    const segments = (segs: Segment[]) => segs.map(([a, b]): Segment => [at(a), at(b)])
    const { self_auras, maelstrom } = rules.spec
    const buffs = (aura: string, spans: ReturnType<typeof auraSpans>) =>
      spans.map(({ from, to }) => ({ aura, from: Math.max(0, at(from)), to: at(to) }))
    return {
      alive: segments(ctx.segs),
      adds: segments(ctx.adds),
      casts: ctx.casts.map((c) => ({ t: at(c.t), spell: c.spell })),
      auras: bossAuras(ctx, at),
      buffs: [
        ...self_auras.flatMap((aura) => buffs(aura, auraSpans(ctx, (e) => e.spell === aura))),
        ...buffs(maelstrom.aura, auraSpans(ctx, (e) => e.spellId === maelstrom.aura_id)),
      ],
      maelstrom: maelstromStacks(ctx, at),
      mana: manaSamples(ctx.own).filter((s) => s.t >= enc.start).map((s) => ({ ...s, t: at(s.t) })),
      totems: totems(ctx).map(({ t, spell }) => ({ t: at(t), spell })),
      procs: windfuryProcs(ctx).map(at),
    }
  })
}

// A stretch from `from` to `to`; `held` is its boss time (plan 013 D7), and `held_s` that time rounded
// as the report rounds it, so a limit falls the same way in both.
export interface Hold { from: number; to: number; held: Segment[]; held_s: number }

const holdOf = (tl: Timeline, from: number, to: number): Hold => {
  const held = clip(without(tl.alive, tl.adds), from, to)
  return { from, to, held, held_s: round1(aliveTime(held)) }
}

// The three below are recomputed from the stored primitives with the current rules (plan 007 D4),
// one entry per entry of the report's.

// From Stormstrike's cooldown to its next cast in the same life, as castMetrics.
export function stormstrikeHolds(tl: Timeline, spec: SpecRules): Hold[] {
  const casts = tl.casts.filter((c) => c.spell === 'Stormstrike').map((c) => c.t)
  return casts.slice(1).flatMap((b, i) => (sameLife(tl.alive, casts[i], b) ? [holdOf(tl, round4(casts[i] + spec.cooldowns_s.Stormstrike), b)] : []))
}

export const maelstromHolds = (tl: Timeline, spec: SpecRules): Hold[] =>
  tl.buffs.filter((b) => b.aura === spec.maelstrom.aura).map((b) => holdOf(tl, b.from, b.to))

// Between two procs, and from the pull's start and to its end.
export function windfuryGaps(tl: Timeline, duration: number): Hold[] {
  // The report's duration is rounded, so it can end just before the last alive segment.
  const ends = [0, ...tl.procs, Math.max(duration, tl.alive.at(-1)?.[1] ?? 0)]
  return ends.slice(1).map((b, i) => holdOf(tl, ends[i], b))
}
