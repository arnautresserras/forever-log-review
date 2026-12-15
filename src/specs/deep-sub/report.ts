import type { Encounter, Ev, Facts } from '../../core/parse.ts'
import { aliveSegments, aliveTime, pullEvents, type Segment } from '../../core/pull.ts'
import { castMetrics, playerCasts, type Cast } from './casts.ts'
import { lives } from './lives.ts'
import { round1 } from './num.ts'
import type { Rules, SpecRules } from './rules.ts'

// What every metric of one pull reads.
export interface PullCtx {
  enc: Encounter
  events: Ev[]
  guid: string
  segs: Segment[]
  alive: number
  casts: Cast[]
  spec: SpecRules
}

function buildPull(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules) {
  const events = pullEvents(facts, enc)
  const segs = aliveSegments(events, enc, guid)
  const ctx: PullCtx = { enc, events, guid, segs, alive: aliveTime(segs), casts: playerCasts(events, guid), spec: rules.spec }
  return {
    pull: n,
    encounter: enc.name,
    kill: enc.success,
    duration_s: round1(enc.end - enc.start),
    ...lives(ctx),
    ...castMetrics(ctx),
  }
}

export type Pull = ReturnType<typeof buildPull>

export interface Report {
  player: string
  guid: string
  pulls: Pull[]
}

export function buildReport(facts: Facts, guid: string, rules: Rules): Report {
  const pulls = facts.encounters.map((enc, i) => buildPull(facts, enc, i + 1, guid, rules))
  return { player: facts.players.get(guid) ?? guid, guid, pulls }
}
