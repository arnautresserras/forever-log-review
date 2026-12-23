import { isOwnBuild, pullBuilds, type Build } from '../../core/build.ts'
import type { Encounter, Facts } from '../../core/parse.ts'
import { selectPulls } from '../../core/pull.ts'
import { buildShared, type Report as SharedReport, type SharedCtx, type SharedPull } from '../../core/shared.ts'
import { auraMetrics } from './auras.ts'
import { finisherMetrics } from './casts.ts'
import { cpMetrics, cpWalk, type CpWalk } from './cp.ts'
import { resourceMetrics } from './resources.ts'
import type { Rules, SpecRules } from './rules.ts'

export interface PullCtx extends SharedCtx {
  spec: SpecRules
  cp: CpWalk
}

const specMetrics = (ctx: PullCtx) => ({
  ...auraMetrics(ctx),
  ...finisherMetrics(ctx),
  ...cpMetrics(ctx),
  ...resourceMetrics(ctx),
})

// A pull in the spec's own build. One in another build has the shared keys only (plan 013 D3).
export type Pull = SharedPull & ReturnType<typeof specMetrics>

export type Report = SharedReport<Pull>

function buildPull(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules, cp: CpWalk, build: Build | null): Pull | SharedPull {
  const { ctx, pull } = buildShared(facts, enc, n, guid, rules)
  if (!isOwnBuild(build, rules.spec)) return pull
  return { ...pull, ...specMetrics({ ...ctx, spec: rules.spec, cp }) }
}

export function buildReport(facts: Facts, guid: string, rules: Rules): SharedReport<Pull | SharedPull> {
  const cp = cpWalk(facts, guid, rules.spec)
  const minRaidSize = rules.spec.pulls.min_raid_size
  const { pulls: encs, left_out } = selectPulls(facts, guid, minRaidSize)
  const builds = pullBuilds(facts, guid, minRaidSize)
  const pulls = encs.map((enc, i) => buildPull(facts, enc, i + 1, guid, rules, cp, builds[i]))
  return { player: facts.players.get(guid) ?? guid, guid, pulls, left_out, builds }
}
