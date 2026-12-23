import type { Encounter, Facts } from '../../core/parse.ts'
import { selectPulls, type LeftOut } from '../../core/pull.ts'
import { buildShared, type SharedCtx } from '../../core/shared.ts'
import { auraMetrics } from './auras.ts'
import { finisherMetrics } from './casts.ts'
import { cpMetrics, cpWalk, type CpWalk } from './cp.ts'
import { resourceMetrics } from './resources.ts'
import type { Rules, SpecRules } from './rules.ts'

export interface PullCtx extends SharedCtx {
  spec: SpecRules
  cp: CpWalk
}

function buildPull(facts: Facts, enc: Encounter, n: number, guid: string, rules: Rules, cp: CpWalk) {
  const shared = buildShared(facts, enc, n, guid, rules)
  const ctx: PullCtx = { ...shared.ctx, spec: rules.spec, cp }
  return {
    ...shared.pull,
    ...auraMetrics(ctx),
    ...finisherMetrics(ctx),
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
