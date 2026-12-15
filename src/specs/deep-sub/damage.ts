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

const isCreatureSpellHit = (e: Ev) =>
  (e.kind === 'SPELL_DAMAGE' || e.kind === 'SPELL_PERIODIC_DAMAGE') && e.src.startsWith('Creature')
