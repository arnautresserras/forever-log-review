import { LogError, type Encounter, type Ev, type Facts } from '../../core/parse.ts'
import { aliveSegments, aliveTime, bossGuid, pullEvents, raidMembers, type Segment } from '../../core/pull.ts'
import { auraMetrics } from './auras.ts'
import { castMetrics, playerCasts, type Cast } from './casts.ts'
import { cpMetrics, cpWalk, type CpWalk } from './cp.ts'
import { damageMetrics, tankMetrics } from './damage.ts'
import { lives } from './lives.ts'
import { round1 } from './num.ts'
import { resourceMetrics } from './resources.ts'
import type { EncounterRules, Rules, SpecRules } from './rules.ts'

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
  raid: string[]
  spec: SpecRules
  encounterRules: EncounterRules | undefined
}

function buildPull(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules, cp: CpWalk) {
  const events = pullEvents(facts, enc)
  // Refused, as the oracle does (plan 003 D6): raid rank and avoidable hits need the members.
  const raid = raidMembers(events)
  if (raid.length === 0) throw new LogError('no-combatant-info', { pull: n })
  if (!raid.includes(guid)) throw new LogError('player-not-in-pull', { pull: n })
  const segs = aliveSegments(events, enc, guid)
  const ctx: PullCtx = {
    enc,
    events,
    guid,
    boss: bossGuid(events, enc),
    segs,
    alive: aliveTime(segs),
    casts: playerCasts(events, guid),
    cp,
    raid,
    spec: rules.spec,
    encounterRules: rules.encounters[enc.id],
  }
  return {
    pull: n,
    encounter: enc.name,
    encounter_id: enc.id,
    kill: enc.success,
    duration_s: round1(enc.end - enc.start),
    ...lives(ctx),
    ...tankMetrics(ctx),
    ...damageMetrics(ctx),
    ...auraMetrics(ctx),
    ...castMetrics(ctx),
    ...cpMetrics(ctx),
    ...resourceMetrics(ctx),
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
