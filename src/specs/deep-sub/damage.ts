import type { Ev } from '../../core/parse.ts'
import { petOwners } from '../../core/pull.ts'
import { round1 } from './num.ts'
import type { PullCtx } from './report.ts'

const PLAYER_DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'SWING_DAMAGE'])
const RAID_DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'DAMAGE_SHIELD', 'SWING_DAMAGE'])

const add = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v)

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function damageMetrics({ events, guid, boss, alive, raid, encounterRules }: PullCtx) {
  const byAbility = new Map<string, number>()
  let total = 0
  const bySrc = new Map<string, number>()
  const avoidable = new Map<string, string>()
  for (const [id, a] of Object.entries(encounterRules?.abilities ?? {})) if (a.tag === 'avoidable') avoidable.set(id, a.name)
  const avoid = new Map<string, Map<string, number>>()

  for (const e of events) {
    const amount = e.amount as number
    if (PLAYER_DAMAGE.has(e.kind) && e.src === guid && e.dst === boss) {
      total += amount
      add(byAbility, e.kind === 'SWING_DAMAGE' ? 'Melee' : (e.spell as string), amount)
    }
    if (RAID_DAMAGE.has(e.kind) && e.dst === boss) add(bySrc, e.src, amount)
    const name = avoidable.get(String(e.spellId))
    if (name !== undefined && isCreatureSpellHit(e) && raid.includes(e.dst)) {
      if (!avoid.has(name)) avoid.set(name, new Map())
      add(avoid.get(name) as Map<string, number>, e.dst, 1)
    }
  }

  const owners = petOwners(events, raid)
  const raidDmg = new Map(raid.map((g) => [g, 0]))
  for (const [src, amount] of bySrc) {
    const g = owners.get(src) ?? src
    if (raidDmg.has(g)) add(raidDmg, g, amount)
  }
  const mine = raidDmg.get(guid) as number

  // Counter.most_common(): largest first, ties in first-seen order (sort is stable).
  const share = [...byAbility].sort((a, b) => b[1] - a[1])
  return {
    boss_dps_alive: round1(total / alive),
    damage_share: Object.fromEntries(share.map(([k, v]) => [k, round1((v / total) * 100)])),
    avoidable_hits: Object.fromEntries([...avoid.keys()].sort().map((name) => {
      const hits = avoid.get(name) as Map<string, number>
      const counts = raid.map((g) => hits.get(g) ?? 0)
      return [name, { me: hits.get(guid) ?? 0, raid_median: median(counts), raid_max: Math.max(...counts) }]
    })),
    raid_rank: { rank: 1 + [...raidDmg.values()].filter((v) => v > mine).length, of: raid.length },
  }
}

export interface TankHit {
  at_s: number
  ability: string
  spell_id: number
  tank_alive: boolean | null
}

// Plan 004 D6: tanks are the other members hit by a tank ability until the first of them dies;
// freezing the set then keeps out whoever the boss turns to next.
export function tankMetrics({ events, guid, enc, raid, encounterRules }: PullCtx) {
  const tankSpells = new Set<string>()
  for (const [id, a] of Object.entries(encounterRules?.abilities ?? {})) if (a.tag === 'tank') tankSpells.add(id)
  const tanks: string[] = []
  const dead = new Set<string>()
  const hits: { t: number; ability: string; spellId: number; dead: Set<string> }[] = []
  let frozen = false
  for (const e of events) {
    if (e.kind === 'UNIT_DIED') {
      if (tanks.includes(e.dst)) frozen = true
      dead.add(e.dst)
    } else if (e.kind === 'SPELL_RESURRECT') dead.delete(e.dst)
    else if (isCreatureSpellHit(e) && tankSpells.has(String(e.spellId))) {
      if (e.dst === guid) hits.push({ t: e.t, ability: e.spell as string, spellId: e.spellId as number, dead: new Set(dead) })
      else if (raid.includes(e.dst) && !frozen && !tanks.includes(e.dst)) tanks.push(e.dst)
    }
  }
  const tank_hits: TankHit[] = hits.map((h) => ({
    at_s: round1(h.t - enc.start),
    ability: h.ability,
    spell_id: h.spellId,
    tank_alive: tanks.length ? tanks.some((g) => !h.dead.has(g)) : null,
  }))
  return { tank_hits }
}

const isCreatureSpellHit = (e: Ev) =>
  (e.kind === 'SPELL_DAMAGE' || e.kind === 'SPELL_PERIODIC_DAMAGE') && e.src.startsWith('Creature')
