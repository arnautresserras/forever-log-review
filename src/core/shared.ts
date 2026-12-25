import { uptimeMetrics } from './auras.ts'
import type { Build } from './build.ts'
import { castMetrics, playerCasts, type Cast } from './casts.ts'
import { damageMetrics, tankMetrics } from './damage.ts'
import { itemLevel } from './gear.ts'
import { lives } from './lives.ts'
import { round1 } from './num.ts'
import type { Encounter, Ev, Facts } from './parse.ts'
import { addWindows, aliveSegments, aliveTime, bossGuids, pullEvents, raidMembers, without, type LeftOut, type Segment } from './pull.ts'
import { encounterRules, type EncounterRules, type Rules, type SharedRules } from './rules.ts'

// What every metric of one pull reads. A spec extends it with its own state.
export interface SharedCtx {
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
  raid: string[]
  spec: SharedRules
  encRules: EncounterRules | undefined
}

// The context of one encounter and the pull keys every spec has; a spec spreads its own next to them
// (plan 012 D2).
export function buildShared(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules) {
  const events = pullEvents(facts, enc)
  // selectPulls kept only pulls whose roster holds the player (plan 009 D1).
  const raid = raidMembers(events)
  const segs = aliveSegments(events, enc, guid)
  const encRules = encounterRules(rules, enc.id, enc.name)
  const bosses = bossGuids(events, encRules?.bosses ?? [enc.name])
  const { windows: adds, units } = addWindows(events, enc, guid, bosses, encRules?.adds ?? [])
  const bossSegs = without(segs, adds)
  const ctx: SharedCtx = {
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
    raid,
    spec: rules.spec,
    encRules,
  }
  const pull = {
    pull: n,
    encounter: enc.name,
    encounter_id: enc.id,
    kill: enc.success,
    duration_s: round1(enc.end - enc.start),
    item_level: itemLevel(events, guid),
    ...lives(ctx),
    boss_s: round1(ctx.bossTime),
    add_segments: adds.map(([a, b]) => [round1(a - enc.start), round1(b - enc.start)]),
    add_units: units,
    ...tankMetrics(ctx),
    ...damageMetrics(ctx),
    ...uptimeMetrics(ctx),
    ...castMetrics(ctx),
  }
  return { ctx, pull }
}

export type SharedPull = ReturnType<typeof buildShared>['pull']

export interface Report<P extends SharedPull = SharedPull> {
  player: string
  guid: string
  pulls: P[]
  // Pulls of the file that are not reviewed, with why (plan 009 D2).
  left_out: LeftOut[]
  // The build played in each of `pulls`; null when the log has no talents for it (plan 013 D2, D10).
  builds: (Build | null)[]
}
