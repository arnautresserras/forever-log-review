import type { Encounter, Ev, Facts } from '../../core/parse.ts'
import { addWindows, aliveSegments, aliveTime, bossGuids, pullEvents, raidMembers, selectPulls, without, type LeftOut, type Segment } from '../../core/pull.ts'
import { auraMetrics } from './auras.ts'
import { castMetrics, playerCasts, type Cast } from './casts.ts'
import { cpMetrics, cpWalk, type CpWalk } from './cp.ts'
import { damageMetrics, tankMetrics } from './damage.ts'
import { lives } from './lives.ts'
import { round1 } from './num.ts'
import { resourceMetrics } from './resources.ts'
import { encounterRules, type EncounterRules, type Rules, type SpecRules } from './rules.ts'

// What every metric of one pull reads.
export interface PullCtx {
  enc: Encounter
  events: Ev[]
  guid: string
  bosses: Set<string>
  segs: Segment[]
  alive: number
  // Add time, and alive time without it (plan 011 D3).
  adds: Segment[]
  bossSegs: Segment[]
  bossTime: number
  casts: Cast[]
  cp: CpWalk
  raid: string[]
  spec: SpecRules
  encRules: EncounterRules | undefined
}

function buildPull(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules, cp: CpWalk) {
  const events = pullEvents(facts, enc)
  // selectPulls kept only pulls whose roster holds the player (plan 009 D1).
  const raid = raidMembers(events)
  const segs = aliveSegments(events, enc, guid)
  const encRules = encounterRules(rules, enc.id, enc.name)
  const bosses = bossGuids(events, encRules?.bosses ?? [enc.name])
  const { windows: adds, units } = addWindows(events, enc, guid, bosses, encRules?.adds ?? [])
  const bossSegs = without(segs, adds)
  const ctx: PullCtx = {
    enc,
    events,
    guid,
    bosses,
    segs,
    alive: aliveTime(segs),
    adds,
    bossSegs,
    bossTime: aliveTime(bossSegs),
    casts: playerCasts(events, guid),
    cp,
    raid,
    spec: rules.spec,
    encRules,
  }
  return {
    pull: n,
    encounter: enc.name,
    encounter_id: enc.id,
    kill: enc.success,
    duration_s: round1(enc.end - enc.start),
    ...lives(ctx),
    boss_s: round1(ctx.bossTime),
    add_segments: adds.map(([a, b]) => [round1(a - enc.start), round1(b - enc.start)]),
    add_units: units,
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
  // Pulls of the file that are not reviewed, with why (plan 009 D2).
  left_out: LeftOut[]
}

export function buildReport(facts: Facts, guid: string, rules: Rules): Report {
  const cp = cpWalk(facts, guid, rules.spec)
  const { pulls: encs, left_out } = selectPulls(facts, guid, rules.spec.pulls.min_raid_size)
  const pulls = encs.map((enc, i) => buildPull(facts, enc, i + 1, guid, rules, cp))
  return { player: facts.players.get(guid) ?? guid, guid, pulls, left_out }
}
