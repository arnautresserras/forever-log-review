import type { Facts } from '../../core/parse.ts'
import type { Rules } from './rules.ts'

export interface Pull {
  pull: number
  encounter: string
  kill: boolean
  duration_s: number
}

export interface Report {
  player: string
  guid: string
  pulls: Pull[]
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the metrics read rules from T04 on
export function buildReport(facts: Facts, guid: string, _rules: Rules): Report {
  const pulls = facts.encounters.map((enc, i) => ({
    pull: i + 1,
    encounter: enc.name,
    kill: enc.success,
    duration_s: Math.round((enc.end - enc.start) / 100) / 10,
  }))
  return { player: facts.players.get(guid) ?? guid, guid, pulls }
}
