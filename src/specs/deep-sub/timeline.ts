import { isOwnBuild, pullBuilds } from '../../core/build.ts'
import { BossAuras } from '../../core/boss-auras.ts'
import { playerCasts } from '../../core/casts.ts'
import { round4 } from '../../core/num.ts'
import type { Ev, Facts } from '../../core/parse.ts'
import { addWindows, aliveSegments, aliveTime, bossGuids, clip, inWindow, pullEvents, sameLife, selectPulls, without } from '../../core/pull.ts'
import { encounterRules } from '../../core/rules.ts'
import type { SharedTimeline } from '../spec.ts'
import { DeadlyStacks } from './auras.ts'
import { cpSpent } from './casts.ts'
import { cpWalk } from './cp.ts'
import { ENERGY, freeWindows } from './resources.ts'
import type { Rules, SpecRules } from './rules.ts'

// Rule-free primitives of one pull (plan 007 D2), stored with the pull in History. Times are
// seconds from pull start, rounded to 0.0001, the log's own resolution: any coarser and a finisher
// logged just after `ready` lands on it, so readyWindows and cpMetrics disagree on the CP at
// ready. Changing this shape bumps HISTORY_SCHEMA.
export interface Timeline extends SharedTimeline {
  casts: { t: number; spell: string; cp: number }[]
  cp: { t: number; cp: number }[]
  auras: { aura: string; from: number; to: number }[]
  deadly: { t: number; stacks: number }[]
  // The energy samples resourceMetrics takes. A cast logs the energy before paying `cost`, so the
  // drop shows only at the next sample; a swing costs 0.
  energy: { t: number; energy: number; cost: number }[]
  // The windows with free casts, outside `adds`.
  free: [from: number, to: number][]
}

// The array keys an import checks, next to the shared `alive` and `adds`.
export const timelineKeys = ['casts', 'cp', 'auras', 'deadly', 'energy', 'free'] satisfies (keyof Timeline)[]

// One timeline per pull, in buildReport's order; none for a pull in another build (plan 013 D3). Built in TS only and tied to the oracle-checked
// report by invariants (plan 007 D1, D9).
export function buildTimelines(facts: Facts, guid: string, rules: Rules): (Timeline | undefined)[] {
  const { spec } = rules
  const walk = cpWalk(facts, guid, spec)
  const builds = pullBuilds(facts, guid, spec.pulls.min_raid_size)
  return selectPulls(facts, guid, spec.pulls.min_raid_size).pulls.map((enc, i) => {
    if (!isOwnBuild(builds[i], spec)) return undefined
    const at = (t: number) => round4(t - enc.start)
    const events = pullEvents(facts, enc)
    const encRules = encounterRules(rules, enc.id, enc.name)
    const bosses = bossGuids(events, encRules?.bosses ?? [enc.name])

    // Paired as uptimeMetrics pairs them, across the boss units; an aura still open closes at pull end.
    // Not clipped to alive time.
    const auras: Timeline['auras'] = []
    const deadly: Timeline['deadly'] = []
    const onBoss = new BossAuras(bosses, (aura, from, to) => {
      if (spec.uptime_auras.includes(aura)) auras.push({ aura, from: at(from), to: at(to) })
    })
    const stacks = new DeadlyStacks()
    const setStacks = (e: Ev, n: number) => {
      stacks.set(e.dst, n)
      deadly.push({ t: at(e.t), stacks: stacks.max })
    }
    for (const e of events) {
      if (onBoss.died(e) && stacks.of(e.dst) > 0) setStacks(e, 0)
      if (e.src !== guid || !bosses.has(e.dst) || !e.kind.startsWith('SPELL_AURA')) continue
      const name = e.spell as string
      if (name === spec.deadly.aura) {
        if (e.kind === 'SPELL_AURA_APPLIED') setStacks(e, 1)
        else if (e.kind === 'SPELL_AURA_APPLIED_DOSE') setStacks(e, e.stacks as number)
        else if (e.kind === 'SPELL_AURA_REMOVED') setStacks(e, 0)
      }
      if (e.kind === 'SPELL_AURA_APPLIED') onBoss.apply(name, e.dst, e.t)
      else if (e.kind === 'SPELL_AURA_REMOVED') onBoss.remove(name, e.dst, e.t)
    }
    for (const [name, from] of onBoss.open) {
      if (spec.uptime_auras.includes(name)) auras.push({ aura: name, from: at(from), to: at(enc.end) })
    }

    const energy: Timeline['energy'] = []
    for (const e of events) {
      if (e.src !== guid || (e.kind !== 'SPELL_CAST_SUCCESS' && e.kind !== 'SWING_DAMAGE')) continue
      if ((e.powerTypes as number[])[0] !== ENERGY) continue
      const cost = e.kind === 'SPELL_CAST_SUCCESS' ? (e.powerCost as number[])[0] : 0
      energy.push({ t: at(e.t), energy: (e.curPower as number[])[0], cost })
    }

    const adds = addWindows(events, enc, guid, bosses, encRules?.adds ?? []).windows
    const inPull = walk.points.filter((p) => p.i >= enc.first && p.i <= enc.last)
    return {
      alive: aliveSegments(events, enc, guid).map(([a, b]): [number, number] => [at(a), at(b)]),
      adds: adds.map(([a, b]): [number, number] => [at(a), at(b)]),
      casts: playerCasts(events, guid).map((c) => ({ t: at(c.t), spell: c.spell, cp: cpSpent(c.ev) })),
      cp: [{ t: 0, cp: walk.atEvent.get(enc.first) as number }, ...inPull.map((p) => ({ t: at(p.t), cp: p.cp }))],
      auras,
      deadly,
      energy,
      free: freeWindows(events, enc, guid, adds, encRules).map(([a, b]): [number, number] => [at(a), at(b)]),
    }
  })
}

// A Death Mark ready window: from `ready` (previous Death Mark + cooldown) to `cast`. `held` holds
// the spans spent at ≥ death_mark_ready_cp, `heldAtCap` those at cp_cap, `between` the casts made while
// it was ready. All but `ready` and `cast` count boss time only (plan 011 D4).
export interface ReadyWindow {
  ready: number
  cast: number
  wait: number
  cpAtReady: number
  held: [number, number][]
  heldAtCap: [number, number][]
  between: { t: number; spell: string }[]
}

// Recomputed from the stored primitives with the current rules (plan 007 D4), following
// cpMetrics: same life, a wait of at least death_mark_wait_min_s, CP at ready = the latest point
// at or before it (the larger CP on a tie).
export function readyWindows(tl: Timeline, spec: SpecRules): ReadyWindow[] {
  const dm = 'Death Mark'
  const cd = spec.cooldowns_s[dm]
  const idx = tl.casts.flatMap((c, i) => (c.spell === dm ? [i] : []))
  const bossSegs = without(tl.alive, tl.adds)
  const onBoss = (from: number, to: number) => clip(bossSegs, from, to)
  const out: ReadyWindow[] = []
  for (let k = 1; k < idx.length; k++) {
    const a = tl.casts[idx[k - 1]]
    const b = tl.casts[idx[k]]
    // Times are stored to 0.0001 s; rounding keeps float noise in the sum from landing just below
    // a stored point.
    const ready = round4(a.t + cd)
    const wait = round4(aliveTime(onBoss(ready, b.t)))
    if (!sameLife(tl.alive, a.t, b.t) || wait < spec.death_mark_wait_min_s) continue
    let best: { t: number; cp: number } | undefined
    for (const p of tl.cp) {
      if (p.t <= ready && (!best || p.t > best.t || (p.t === best.t && p.cp > best.cp))) best = p
    }
    const cpAtReady = best?.cp ?? 0
    const heldFrom = (minCp: number) => {
      const held: [number, number][] = []
      const hold = (from: number, to: number) => {
        for (const [x, y] of onBoss(from, to)) {
          const prev = held[held.length - 1]
          if (prev && prev[1] === x) prev[1] = y
          else held.push([x, y])
        }
      }
      let cpAt = cpAtReady
      let last = ready
      for (const p of tl.cp) {
        if (!(ready < p.t && p.t < b.t)) continue
        if (cpAt >= minCp) hold(last, p.t)
        cpAt = p.cp
        last = p.t
      }
      if (cpAt >= minCp) hold(last, b.t)
      return held
    }
    // As cpMetrics: the casts logged between the two Death Marks, after ready.
    const between = tl.casts.slice(idx[k - 1] + 1, idx[k]).filter((c) => c.t > ready && !inWindow(tl.adds, c.t)).map((c) => ({ t: c.t, spell: c.spell }))
    out.push({ ready, cast: b.t, wait, cpAtReady, held: heldFrom(spec.death_mark_ready_cp), heldAtCap: heldFrom(spec.cp_cap), between })
  }
  return out
}
