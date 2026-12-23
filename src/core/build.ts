import rogue from '../../rules/classes/rogue.json' with { type: 'json' }
import shaman from '../../rules/classes/shaman.json' with { type: 'json' }
import type { Facts, Talent } from './parse.ts'
import { pullEvents, selectPulls } from './pull.ts'
import type { Report, SharedPull } from './shared.ts'

export interface Build { class: string; tree: string }

// Talent node ranges per tree, ends included. In file name order, as the oracle's glob.
const CLASSES: { class: string; trees: Record<string, number[]> }[] = [rogue, shaman]

// The tree with the most points (plan 013 D2); the first one wins a tie. A node no range holds is ignored.
export function buildOf(talents: Talent[]): Build | null {
  let best: Build | null = null
  let most = 0
  for (const c of CLASSES) {
    for (const [tree, [first, last]] of Object.entries(c.trees)) {
      const points = talents.reduce((sum, { node, rank }) => sum + (first <= node && node <= last ? rank : 0), 0)
      if (points > most) {
        most = points
        best = { class: c.class, tree }
      }
    }
  }
  return best
}

// With no talents in the log, the pull counts as the spec's own (plan 013 D10).
export const isOwnBuild = (build: Build | null, own: Build): boolean => !build || (build.class === own.class && build.tree === own.tree)

// The report with only the pulls in the spec's own build, the ones that hold its keys (plan 013 D3, D10).
// Pull numbers stay the night's.
export function ownReport<P extends SharedPull>(report: Report<P | SharedPull>, own: Build): Report<P> {
  const keep = report.builds.map((b) => isOwnBuild(b, own))
  return {
    ...report,
    pulls: report.pulls.filter((_, i) => keep[i]) as P[],
    builds: report.builds.filter((_, i) => keep[i]),
  }
}

// One entry per pull selectPulls keeps, from the player's roster line in it.
export const pullBuilds = (facts: Facts, guid: string, minRaidSize: number): (Build | null)[] =>
  selectPulls(facts, guid, minRaidSize).pulls.map((enc) =>
    buildOf(pullEvents(facts, enc).find((e) => e.kind === 'COMBATANT_INFO' && e.src === guid)?.talents ?? []))
