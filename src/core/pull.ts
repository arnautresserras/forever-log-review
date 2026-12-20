import type { Encounter, Ev, Facts } from './parse.ts'

export type Segment = [start: number, end: number]

export const pullEvents = (facts: Facts, enc: Encounter): Ev[] => facts.events.slice(enc.first, enc.last + 1)

export type LeftOutReason = 'not-raid' | 'no-roster' | 'not-in-roster'

export interface LeftOut {
  index: number
  encounter: string
  encounter_id: string
  reason: LeftOutReason
}

// Plan 009 D1, as the oracle: a log can hold several runs, so only raid pulls the player is in are
// reviewed. The rest are left out with the first reason that applies.
export function selectPulls(facts: Facts, guid: string, minRaidSize: number): { pulls: Encounter[]; left_out: LeftOut[] } {
  const pulls: Encounter[] = []
  const left_out: LeftOut[] = []
  for (const enc of facts.encounters) {
    const raid = enc.size < minRaidSize ? [] : raidMembers(pullEvents(facts, enc))
    const reason: LeftOutReason | undefined =
      enc.size < minRaidSize ? 'not-raid' : raid.length === 0 ? 'no-roster' : !raid.includes(guid) ? 'not-in-roster' : undefined
    if (reason) left_out.push({ index: enc.index, encounter: enc.name, encounter_id: enc.id, reason })
    else pulls.push(enc)
  }
  return { pulls, left_out }
}

// The destination of the pull's first event aimed at a unit named like the encounter, as the oracle.
export const bossGuid = (events: Ev[], enc: Encounter): string | undefined => events.find((e) => e.dstName === enc.name)?.dst

// As the oracle: a death closes a segment and a res opens one. Only a segment still open at
// pull end starts at the player's first cast after the res (or at pull end).
export function aliveSegments(events: Ev[], enc: Encounter, guid: string): Segment[] {
  const segs: Segment[] = []
  let s: number | null = enc.start
  for (const e of events) {
    if (e.kind === 'UNIT_DIED' && e.dst === guid && s !== null) {
      segs.push([s, e.t])
      s = null
    }
    if (e.kind === 'SPELL_RESURRECT' && e.dst === guid && s === null) s = e.t
  }
  if (s !== null) {
    if (s !== enc.start) {
      const from = s
      s = events.find((e) => e.t >= from && e.src === guid && e.kind === 'SPELL_CAST_SUCCESS')?.t ?? enc.end
    }
    segs.push([s, enc.end])
  }
  return segs
}

// Source GUIDs of the pull's COMBATANT_INFO lines, first seen first.
export const raidMembers = (events: Ev[]): string[] =>
  [...new Set(events.filter((e) => e.kind === 'COMBATANT_INFO').map((e) => e.src))]

// Pets and guardians: non-player sources whose own swing or cast names a raid member as owner.
export function petOwners(events: Ev[], raid: string[]): Map<string, string> {
  const owners = new Map<string, string>()
  for (const e of events) {
    if ((e.kind === 'SWING_DAMAGE' || e.kind === 'SPELL_CAST_SUCCESS') && !e.src.startsWith('Player-') && raid.includes(e.owner as string)) {
      owners.set(e.src, e.owner as string)
    }
  }
  return owners
}

export function overlap(a: number, b: number, segs: Segment[]): number {
  let sum = 0
  for (const [x, y] of segs) sum += Math.max(0, Math.min(b, y) - Math.max(a, x))
  return sum
}

export const aliveTime = (segs: Segment[]): number => segs.reduce((sum, [a, b]) => sum + (b - a), 0)

export const sameLife = (segs: Segment[], a: number, b: number): boolean => segs.some(([x, y]) => x <= a && b <= y)
