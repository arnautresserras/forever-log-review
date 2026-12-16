import type { Facts } from '../../core/parse.ts'
import { aliveSegments, bossGuid, pullEvents } from '../../core/pull.ts'
import { playerCasts } from './casts.ts'
import { cpWalk } from './cp.ts'
import { round2 } from './num.ts'
import type { Rules } from './rules.ts'

// Rule-free primitives of one pull (plan 007 D2), stored with the pull in History. Times are
// seconds from pull start, rounded to 0.01. Changing this shape bumps HISTORY_SCHEMA.
export interface Timeline {
  alive: [number, number][]
  casts: { t: number; spell: string; cp: number }[]
  cp: { t: number; cp: number }[]
  auras: { aura: string; from: number; to: number }[]
  deadly: { t: number; stacks: number }[]
}

// One timeline per pull, in buildReport's order. Built in TS only and tied to the oracle-checked
// report by invariants (plan 007 D1, D9).
export function buildTimelines(facts: Facts, guid: string, rules: Rules): Timeline[] {
  const { spec } = rules
  const walk = cpWalk(facts, guid, spec)
  return facts.encounters.map((enc) => {
    const at = (t: number) => round2(t - enc.start)
    const events = pullEvents(facts, enc)
    const boss = bossGuid(events, enc)

    // Paired as auraMetrics pairs them: APPLIED (re)starts the open interval, REMOVED closes an
    // open one, and one still open closes at pull end. Not clipped to alive time.
    const auras: Timeline['auras'] = []
    const deadly: Timeline['deadly'] = []
    const open = new Map<string, number>()
    for (const e of events) {
      if (e.src !== guid || e.dst !== boss || !e.kind.startsWith('SPELL_AURA')) continue
      const name = e.spell as string
      if (name === spec.deadly.aura) {
        if (e.kind === 'SPELL_AURA_APPLIED') deadly.push({ t: at(e.t), stacks: 1 })
        else if (e.kind === 'SPELL_AURA_APPLIED_DOSE') deadly.push({ t: at(e.t), stacks: e.stacks as number })
        else if (e.kind === 'SPELL_AURA_REMOVED') deadly.push({ t: at(e.t), stacks: 0 })
      }
      if (!spec.uptime_auras.includes(name)) continue
      if (e.kind === 'SPELL_AURA_APPLIED') {
        open.set(name, e.t)
      } else if (e.kind === 'SPELL_AURA_REMOVED' && open.has(name)) {
        auras.push({ aura: name, from: at(open.get(name) as number), to: at(e.t) })
        open.delete(name)
      }
    }
    for (const [name, from] of open) auras.push({ aura: name, from: at(from), to: at(enc.end) })

    const inPull = walk.points.filter((p) => p.i >= enc.first && p.i <= enc.last)
    return {
      alive: aliveSegments(events, enc, guid).map(([a, b]): [number, number] => [at(a), at(b)]),
      casts: playerCasts(events, guid).map((c) => ({ t: at(c.t), spell: c.spell, cp: c.cpSpent })),
      cp: [{ t: 0, cp: walk.atEvent.get(enc.first) as number }, ...inPull.map((p) => ({ t: at(p.t), cp: p.cp }))],
      auras,
      deadly,
    }
  })
}
