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

const NOBODY = '0000000000000000'
export const isCreature = (guid: string): boolean => guid.startsWith('Creature-') || guid.startsWith('Vehicle-')

// Plan 011 D9: a hostile hit comes from a creature, or from no unit at all (a ground effect).
export const hostile = (guid: string): boolean => isCreature(guid) || guid === NOBODY

// The damage raid rank counts, as the oracle's BOSS_DAMAGE_AT.
export const BOSS_DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'DAMAGE_SHIELD', 'SWING_DAMAGE'])

// The pull's boss units, as the oracle (plan 011 D1): the first unit of each name that an event is
// aimed at. With none, the creature that took the most damage; empty if no creature took any.
export function bossGuids(events: Ev[], names: string[]): Set<string> {
  const units = new Set(names.flatMap((n) => events.find((e) => e.dstName === n)?.dst ?? []))
  if (units.size) return units
  const taken = new Map<string, number>()
  for (const e of events) {
    if (!BOSS_DAMAGE.has(e.kind) || !isCreature(e.dst)) continue
    taken.set(e.dst, (taken.get(e.dst) ?? 0) + (e.amount as number))
  }
  // The sort is stable, so the first seen wins a tie.
  return new Set([...taken].sort((a, b) => b[1] - a[1]).slice(0, 1).map(([guid]) => guid))
}

// As the oracle: a death or a feign closes a segment, and a res or the player's own cast opens one:
// Reincarnation and the end of a feign have no event (plan 013 D9, plan 014 D2). Only a segment still open at pull end starts at the
// player's first cast after the res (or at pull end).
export function aliveSegments(events: Ev[], enc: Encounter, guid: string): Segment[] {
  const segs: Segment[] = []
  let s: number | null = enc.start
  for (const e of events) {
    if ((e.kind === 'UNIT_DIED' || e.kind === 'UNIT_FEIGNED') && e.dst === guid && s !== null) {
      segs.push([s, e.t])
      s = null
    }
    if (e.kind === 'SPELL_RESURRECT' && e.dst === guid && s === null) s = e.t
    if (e.kind === 'SPELL_CAST_SUCCESS' && e.src === guid && s === null) s = e.t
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

// The parts of [from, to] inside the segments.
export const clip = (segs: Segment[], from: number, to: number): Segment[] =>
  segs.flatMap(([a, b]): Segment[] => (Math.min(b, to) > Math.max(a, from) ? [[Math.max(a, from), Math.min(b, to)]] : []))

// Plan 011 D3, as the oracle: add time runs from the player's first swing or cast on a listed add to
// the next one on a boss unit, or to the pull's end. Half-open: the hit that ends it is boss time.
export function addWindows(events: Ev[], enc: Encounter, guid: string, bosses: Set<string>, names: string[]) {
  const windows: Segment[] = []
  const units: string[] = []
  let from: number | null = null
  for (const e of events) {
    if (e.src !== guid || (e.kind !== 'SWING_DAMAGE' && e.kind !== 'SWING_MISSED' && e.kind !== 'SPELL_CAST_SUCCESS')) continue
    if (bosses.has(e.dst)) {
      if (from !== null && e.t > from) windows.push([from, e.t])
      from = null
    } else if (names.includes(e.dstName)) {
      from ??= e.t
      if (!units.includes(e.dstName)) units.push(e.dstName)
    }
  }
  if (from !== null && enc.end > from) windows.push([from, enc.end])
  return { windows, units }
}

// The segments with the windows, which are in time order, cut out.
export function without(segs: Segment[], windows: Segment[]): Segment[] {
  if (windows.length === 0) return segs
  const out: Segment[] = []
  for (const [start, end] of segs) {
    let a = start
    for (const [x, y] of windows) {
      if (y <= a || x >= end) continue
      if (x > a) out.push([a, x])
      a = Math.max(a, y)
    }
    if (a < end) out.push([a, end])
  }
  return out
}

export const inWindow = (windows: Segment[], t: number): boolean => windows.some(([a, b]) => a <= t && t < b)

export const aliveTime = (segs: Segment[]): number => segs.reduce((sum, [a, b]) => sum + (b - a), 0)

export const sameLife = (segs: Segment[], a: number, b: number): boolean => segs.some(([x, y]) => x <= a && b <= y)
