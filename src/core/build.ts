import rogue from '../../rules/classes/rogue.json' with { type: 'json' }
import shaman from '../../rules/classes/shaman.json' with { type: 'json' }
import type { Facts, Talent } from './parse.ts'
import { pullEvents, selectPulls } from './pull.ts'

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

// One entry per pull selectPulls keeps, from the player's roster line in it.
export const pullBuilds = (facts: Facts, guid: string, minRaidSize: number): (Build | null)[] =>
  selectPulls(facts, guid, minRaidSize).pulls.map((enc) =>
    buildOf(pullEvents(facts, enc).find((e) => e.kind === 'COMBATANT_INFO' && e.src === guid)?.talents ?? []))
