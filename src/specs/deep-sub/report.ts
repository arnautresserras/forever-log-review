import type { Encounter, Ev, Facts } from '../../core/parse.ts'
import { aliveSegments, aliveTime, bossGuid, pullEvents, type Segment } from '../../core/pull.ts'
import { auraMetrics } from './auras.ts'
import { castMetrics, playerCasts, type Cast } from './casts.ts'
import { cpMetrics, cpWalk, type CpWalk } from './cp.ts'
import { lives } from './lives.ts'
import { round1 } from './num.ts'
import type { Rules, SpecRules } from './rules.ts'

// What every metric of one pull reads.
export interface PullCtx {
  enc: Encounter
  events: Ev[]
  guid: string
  boss: string | undefined
  segs: Segment[]
  alive: number
  casts: Cast[]
  cp: CpWalk
  spec: SpecRules
}

function buildPull(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules, cp: CpWalk) {
  const events = pullEvents(facts, enc)
  const segs = aliveSegments(events, enc, guid)
  const ctx: PullCtx = { enc, events, guid, boss: bossGuid(events, enc), segs, alive: aliveTime(segs), casts: playerCasts(events, guid), cp, spec: rules.spec }
  return {
    pull: n,
    encounter: enc.name,
    kill: enc.success,
    duration_s: round1(enc.end - enc.start),
    ...lives(ctx),
    ...auraMetrics(ctx),
    ...castMetrics(ctx),
    ...cpMetrics(ctx),
  }
}

export type Pull = ReturnType<typeof buildPull>

export interface Report {
  player: string
  guid: string
  pulls: Pull[]
}

export function buildReport(facts: Facts, guid: string, rules: Rules): Report {
  const cp = cpWalk(facts, guid, rules.spec)
  const pulls = facts.encounters.map((enc, i) => buildPull(facts, enc, i + 1, guid, rules, cp))
  return { player: facts.players.get(guid) ?? guid, guid, pulls }
}
