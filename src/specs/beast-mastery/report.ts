import { isOwnBuild, pullBuilds, type Build } from '../../core/build.ts'
import type { Encounter, Ev, Facts } from '../../core/parse.ts'
import { selectPulls } from '../../core/pull.ts'
import { buildShared, type Report as SharedReport, type SharedCtx, type SharedPull } from '../../core/shared.ts'
import { castMetrics } from './casts.ts'
import { cooldownMetrics } from './cooldowns.ts'
import { petMetrics } from './pet.ts'
import type { Rules, SpecRules } from './rules.ts'
import { supportMetrics } from './support.ts'

export interface PullCtx extends SharedCtx {
  spec: SpecRules
  // Every event of the log, and the player's own: pets and auras carry over into a pull.
  log: Ev[]
  mine: Ev[]
  // The player's events from the log's start to the pull's end.
  own: Ev[]
  logStart: number
}

const specMetrics = (ctx: PullCtx) => ({
  ...castMetrics(ctx),
  ...cooldownMetrics(ctx),
  ...petMetrics(ctx),
  ...supportMetrics(ctx),
})

export type OwnPull = SharedPull & ReturnType<typeof specMetrics>

// A pull in another build has the shared keys only (plan 013 D3).
export type Pull = SharedPull | OwnPull

export type Report = SharedReport<Pull>

export function pullCtx(ctx: SharedCtx, facts: Facts, rules: Rules, mine: Ev[]): PullCtx {
  const after = mine.findIndex((e) => e.t > ctx.enc.end)
  const own = after === -1 ? mine : mine.slice(0, after)
  return { ...ctx, spec: rules.spec, log: facts.events, mine, own, logStart: facts.start }
}

function buildPull(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules, mine: Ev[], build: Build | null): Pull {
  const { ctx, pull } = buildShared(facts, enc, n, guid, rules)
  return isOwnBuild(build, rules.spec) ? { ...pull, ...specMetrics(pullCtx(ctx, facts, rules, mine)) } : pull
}

export function buildReport(facts: Facts, guid: string, rules: Rules): Report {
  const minRaidSize = rules.spec.pulls.min_raid_size
  const { pulls: encs, left_out } = selectPulls(facts, guid, minRaidSize)
  const builds = pullBuilds(facts, guid, minRaidSize)
  const mine = facts.events.filter((e) => e.src === guid)
  const pulls = encs.map((enc, i) => buildPull(facts, enc, i + 1, guid, rules, mine, builds[i]))
  return { player: facts.players.get(guid) ?? guid, guid, pulls, left_out, builds }
}
