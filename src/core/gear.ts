import { round1 } from './num.ts'
import type { Ev } from './parse.ts'

// Gear positions that carry no power: the shirt and the tabard.
const COSMETIC = [3, 18]

// The mean item level of what the player wore, or null when the log has no gear for them.
export function itemLevel(events: Ev[], guid: string): number | null {
  const gear = events.find((e) => e.kind === 'COMBATANT_INFO' && e.src === guid)?.gear ?? []
  const worn = gear.filter((g, slot) => g.id !== 0 && !COSMETIC.includes(slot))
  return worn.length ? round1(worn.reduce((sum, g) => sum + g.itemLevel, 0) / worn.length) : null
}
