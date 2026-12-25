import { round1 } from '../../core/num.ts'
import type { Facts } from '../../core/parse.ts'
import { inWindow, overlap, sameLife } from '../../core/pull.ts'
import { cpSpent } from './casts.ts'
import type { PullCtx } from './report.ts'
import type { SpecRules } from './rules.ts'

// A point of the rebuilt combo-point state, at event index `i` of the log.
interface CpPoint {
  i: number
  t: number
  cp: number
}

interface Finisher {
  i: number
  t: number
  spell: string
  rebuilt: number
  spent: number
}

export interface CpWalk {
  atEvent: Map<number, number>
  points: CpPoint[]
  finishers: Finisher[]
}

// The one combo-point rule, walked over the whole log so CP carries into a pull (pre-pull
// Premeditation). The player's death or a finisher resets CP to 0; a CP energize adds to it, capped.
export function cpWalk(facts: Facts, guid: string, spec: SpecRules): CpWalk {
  const walk: CpWalk = { atEvent: new Map(), points: [], finishers: [] }
  let cp = 0
  facts.events.forEach((e, i) => {
    if (e.kind === 'ENCOUNTER_START') {
      walk.atEvent.set(i, cp)
    } else if (e.kind === 'UNIT_DIED' && e.dst === guid) {
      cp = 0
      walk.points.push({ i, t: e.t, cp })
    } else if (e.src !== guid) {
      return
    } else if (e.kind === 'SPELL_CAST_SUCCESS') {
      if ((e.powerTypes as number[]).length > 1) {
        walk.finishers.push({ i, t: e.t, spell: e.spell as string, rebuilt: cp, spent: cpSpent(e) })
        cp = 0
      }
      walk.points.push({ i, t: e.t, cp })
    } else if (e.kind === 'SPELL_ENERGIZE' && e.powerType === 4) {
      cp = Math.min(spec.cp_cap, cp + Math.trunc(e.amount as number))
      walk.points.push({ i, t: e.t, cp })
    }
  })
  return walk
}

export interface DeathMarkWait {
  wait_s: number
  cp_when_ready: number
  rupture_while_ready: boolean
  casts_while_ready: string[]
  ready_4cp_s: number
  // Null for a pull saved before history schema 8 without a timeline: the log alone tells 4 CP from 5.
  ready_5cp_s: number | null
}

export function cpMetrics({ enc, casts, segs, adds, bossSegs, spec, cp }: PullCtx) {
  const inPull = <T extends { i: number }>(xs: T[]) => xs.filter((x) => x.i >= enc.first && x.i <= enc.last)
  const timeline = [{ t: enc.start, cp: cp.atEvent.get(enc.first) as number }, ...inPull(cp.points)]
  const finishers = inPull(cp.finishers)
  const misses = finishers.filter((f) => f.rebuilt !== f.spent)

  const cd = spec.cooldowns_s['Death Mark']
  const dm = casts.flatMap((c, i) => (c.spell === 'Death Mark' ? [i] : []))
  const waits: DeathMarkWait[] = []
  for (let k = 1; k < dm.length; k++) {
    const a = casts[dm[k - 1]]
    const b = casts[dm[k]]
    const ready = a.t + cd
    // The wait and its held seconds count boss time only (plan 011 D4).
    const wait = overlap(ready, b.t, bossSegs)
    if (!sameLife(segs, a.t, b.t) || wait < spec.death_mark_wait_min_s) continue
    // The oracle takes max((t, cp)): the latest point at or before ready, the larger CP on a tie.
    let best: { t: number; cp: number } | undefined
    for (const p of timeline) {
      if (p.t <= ready && (!best || p.t > best.t || (p.t === best.t && p.cp > best.cp))) best = p
    }
    // Plan 004 D3: seconds of the wait at ≥ minCp, walking the points in log order
    // and summing in the oracle's order so the float result is the same.
    const heldFrom = (minCp: number) => {
      let held = 0
      let cpAt = best?.cp ?? 0
      let last = ready
      for (const p of timeline) {
        if (!(ready < p.t && p.t < b.t)) continue
        if (cpAt >= minCp) held += overlap(last, p.t, bossSegs)
        cpAt = p.cp
        last = p.t
      }
      if (cpAt >= minCp) held += overlap(last, b.t, bossSegs)
      return round1(held)
    }
    const between = casts.slice(dm[k - 1] + 1, dm[k]).filter((c) => c.t > ready && !inWindow(adds, c.t)).map((c) => c.spell)
    waits.push({
      wait_s: round1(wait),
      cp_when_ready: best?.cp ?? 0,
      rupture_while_ready: between.includes('Rupture'),
      casts_while_ready: between,
      ready_4cp_s: heldFrom(spec.death_mark_ready_cp),
      ready_5cp_s: heldFrom(spec.cp_cap),
    })
  }

  return {
    death_mark_waits: waits,
    cp_check: {
      matched: finishers.length - misses.length,
      total: finishers.length,
      misses: misses.map((f) => ({ t_s: round1(f.t - enc.start), spell: f.spell, rebuilt: f.rebuilt, spent: f.spent })),
    },
  }
}
