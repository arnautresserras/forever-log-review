import { auraSpans, bossAuraSpans } from '../../core/auras.ts'
import { isOwnBuild, pullBuilds } from '../../core/build.ts'
import { manaSamples } from '../../core/mana.ts'
import { round1, round4 } from '../../core/num.ts'
import type { Facts } from '../../core/parse.ts'
import { aliveTime, clip, selectPulls, without, type Segment } from '../../core/pull.ts'
import { buildShared } from '../../core/shared.ts'
import type { SharedTimeline } from '../spec.ts'
import { idleStretches } from './gaps.ts'
import { petLives, units } from './pet.ts'
import { pullCtx, type OwnPull, type PullCtx } from './report.ts'
import type { Rules, SpecRules } from './rules.ts'
import { markSpans, ownAuras } from './support.ts'

// Rule-free primitives of one pull (plan 007 D2), stored with the pull in History. Times are
// seconds from pull start, rounded to 0.0001. Changing this shape bumps HISTORY_SCHEMA.
export interface Timeline extends SharedTimeline {
  casts: { t: number; spell: string }[]
  // On a boss unit: the player's sting, and Hunter's Mark from any raid member. One from before the pull starts at 0.
  auras: { aura: string; from: number; to: number }[]
  // On the player, but Bestial Wrath is on the pet. One from before the pull starts at 0.
  buffs: { aura: string; from: number; to: number }[]
  // Mana before paying `cost`. The last sample before the pull is kept, at a negative `t`: it tells what was
  // affordable at the start.
  mana: { t: number; mana: number; max: number; cost: number }[]
  pet_lives: { from: number; to: number; died: boolean }[]
  // The pet's swings and casts.
  pet_acts: number[]
  // When each hawk arrives.
  hawks: number[]
}

// The array keys an import checks, next to the shared `alive` and `adds`.
export const timelineKeys = ['casts', 'auras', 'buffs', 'mana', 'pet_lives', 'pet_acts', 'hawks'] satisfies (keyof Timeline)[]

function buffSpans(ctx: PullCtx, pets: Set<string>): [aura: string, spans: Segment[]][] {
  const { self_buffs, pet_buffs } = ctx.spec.timeline
  const own = ownAuras(ctx)
  const aspects = own.names.filter((name) => name.startsWith(ctx.spec.support.aspect_prefix))
  return [
    ...pet_buffs.map((aura): [string, Segment[]] => [
      aura,
      [...pets].flatMap((guid) => auraSpans({ ...ctx, guid }, (e) => e.spell === aura).map(({ from, to }): Segment => [from, to])),
    ]),
    ...[...self_buffs, ...aspects].map((aura): [string, Segment[]] => [aura, own.spans(aura)]),
  ]
}

function pullTimeline(ctx: PullCtx): Timeline {
  const { enc, events, guid, spec } = ctx
  const at = (t: number) => round4(t - enc.start)
  const segments = (segs: Segment[]) => segs.map(([a, b]): Segment => [at(a), at(b)])
  const named = (spans: [aura: string, spans: Segment[]][]) =>
    spans.flatMap(([aura, segs]) => segs.filter(([, to]) => to > enc.start).map(([from, to]) => ({ aura, from: Math.max(0, at(from)), to: at(to) })))
  const { pets, hawks } = units(ctx)
  const { lives, acts } = petLives(ctx, pets)
  const samples = manaSamples(ctx.own)
  const before = samples.filter((s) => s.t < enc.start).length
  return {
    alive: segments(ctx.segs),
    adds: segments(ctx.adds),
    casts: ctx.casts.map((c) => ({ t: at(c.t), spell: c.spell })),
    auras: named([[spec.sting, bossAuraSpans(ctx).get(spec.sting) ?? []], [spec.support.mark, markSpans(ctx)]]),
    buffs: named(buffSpans(ctx, pets)),
    mana: samples.slice(Math.max(0, before - 1)).map((s) => ({ ...s, t: at(s.t) })),
    pet_lives: lives.map(({ from, to, died }) => ({ from: at(from), to: at(to), died })),
    pet_acts: acts.map(at),
    hawks: events.filter((e) => e.kind === 'SPELL_SUMMON' && e.src === guid && hawks.has(e.dst)).map((e) => at(e.t)),
  }
}

// One timeline per pull, in buildReport's order; none for a pull in another build (plan 013 D3).
export function buildTimelines(facts: Facts, guid: string, rules: Rules): (Timeline | undefined)[] {
  const minRaidSize = rules.spec.pulls.min_raid_size
  const builds = pullBuilds(facts, guid, minRaidSize)
  const mine = facts.events.filter((e) => e.src === guid)
  return selectPulls(facts, guid, minRaidSize).pulls.map((enc, i) =>
    isOwnBuild(builds[i], rules.spec) ? pullTimeline(pullCtx(buildShared(facts, enc, i + 1, guid, rules).ctx, facts, rules, mine)) : undefined)
}

// The rest is recomputed from the stored primitives with the current rules (plan 007 D4), as the report's
// metrics are from the log.

// `held` is the stretch's boss time, and `held_s` that time rounded as the report rounds it, so a limit falls
// the same way in both.
export interface Stretch { from: number; to: number; held: Segment[]; held_s: number }

// `paid` is the part of `held` that the last known mana covered (plan 014 D3).
export interface Hold extends Stretch { used: boolean; paid: Segment[]; affordable_s: number }

export const bossSegments = (tl: Timeline): Segment[] => without(tl.alive, tl.adds)

export const affordable = (tl: Timeline, cost: number): Segment[] => {
  const boss = bossSegments(tl)
  return tl.mana.flatMap((s, i) => (s.mana - s.cost >= cost ? clip(boss, s.t, tl.mana[i + 1]?.t ?? Infinity) : []))
}

const stretches = (tl: Timeline, acts: number[], from: number, to: number, minS: number): Stretch[] => {
  const boss = bossSegments(tl)
  return idleStretches(boss, acts, from, to, minS).map((g) => ({ from: g.from, to: g.to, held: clip(boss, g.from, g.to), held_s: round1(g.s) }))
}

export function autoShotGaps(tl: Timeline, { auto_shot }: SpecRules): Stretch[] {
  const shots = tl.casts.filter((c) => c.spell === auto_shot.spell).map((c) => c.t)
  return tl.alive.flatMap(([a, b]) => stretches(tl, shots, a, b, auto_shot.min_gap_s))
}

export const petGaps = (tl: Timeline, minS: number): Stretch[] =>
  tl.pet_lives.flatMap(({ from, to }) => stretches(tl, tl.pet_acts, from, to, minS))

// From ready to the next cast, or to the pull's end. A cast before the pull is not stored, so the first hold
// starts when the report says.
export function cooldownHolds(tl: Timeline, p: Pick<OwnPull, 'cooldown_holds' | 'duration_s'>, spell: string, spec: SpecRules): Hold[] {
  const first = p.cooldown_holds[spell]?.[0]
  if (!first) return []
  const boss = bossSegments(tl)
  const paid = affordable(tl, spec.mana_costs[spell])
  const hold = (from: number, to: number, used: boolean): Hold => {
    const held = clip(boss, from, to)
    const covered = clip(paid, from, to)
    return { from, to, used, held, held_s: round1(aliveTime(held)), paid: covered, affordable_s: round1(aliveTime(covered)) }
  }
  const out: Hold[] = []
  let ready = first.ready_s
  for (const c of tl.casts) {
    if (c.spell !== spell) continue
    out.push(hold(Math.min(ready, c.t), c.t, true))
    ready = round4(c.t + spec.cooldowns_s[spell])
  }
  // The report's duration is rounded, so it can end just before the last alive segment.
  const end = Math.max(p.duration_s, tl.alive.at(-1)?.[1] ?? 0)
  if (ready < end) out.push(hold(ready, end, false))
  return out
}
