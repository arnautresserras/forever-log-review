import type { Encounter, Ev, Facts, GearSlot } from '../core/parse.ts'
import type { Actor, Kill, WclEvent } from './api.ts'
import type { CompareRules } from './compare.ts'

const ENERGY = 3
const COMBO_POINTS = 4
const MELEE = 1
const NOBODY = '0000000000000000'

const AURAS: Record<string, string> = {
  applydebuff: 'SPELL_AURA_APPLIED',
  applybuff: 'SPELL_AURA_APPLIED',
  applydebuffstack: 'SPELL_AURA_APPLIED_DOSE',
  applybuffstack: 'SPELL_AURA_APPLIED_DOSE',
  refreshdebuff: 'SPELL_AURA_REFRESH',
  refreshbuff: 'SPELL_AURA_REFRESH',
  removedebuff: 'SPELL_AURA_REMOVED',
  removebuff: 'SPELL_AURA_REMOVED',
}

// Types no metric reads. Any other unknown type throws: it might hold something one needs.
const IGNORED = new Set([
  'begincast', 'heal', 'healabsorbed', 'absorbed', 'extraattacks', 'aurabroken', 'removedebuffstack', 'removebuffstack',
  'interrupt', 'dispel', 'steal', 'create', 'destroy', 'drain',
])

// Of the actors of type `Pet`, `realPets` tells which get a `Pet-` GUID: the combat log gives totems and hawks a `Creature-` one.
const GUID_PREFIX: Record<string, string> = { Player: 'Player', NPC: 'Creature', Pet: 'Creature' }

// A buff up at the pull; `source` is who cast it.
interface PullAura { source: number; ability: number; stacks: number; name: string }

// `cost` is absent on a spell that costs nothing.
interface Resource { type: number; amount: number; max: number; cost?: number }
type Powers = Pick<Ev, 'powerTypes' | 'curPower' | 'maxPower' | 'powerCost'>

const BUFF_EVENT = /^(apply|refresh|remove)buff(stack)?$/
const DEBUFF_EVENT = /^(apply|refresh|remove)debuff(stack)?$/

const NO_POWERS: Powers = { powerTypes: [], curPower: [], maxPower: [] }

const withoutRank = (name: string) => name.replace(/ \(Rank \d+\)$/, '')

function bad(e: WclEvent, what: string): never {
  throw new Error(`Warcraft Logs event ${e.type} at ${e.timestamp}: ${what}`)
}

function num(e: WclEvent, field: string): number {
  const v = e[field]
  return typeof v === 'number' ? v : bad(e, `no ${field}`)
}

// The caster's own powers, energy first as in the log. Combo points are there only on a finisher.
function ownPowers(e: WclEvent): Powers {
  const res = e.classResources as Resource[] | undefined
  if (e.resourceActor !== 1 || !res?.length) bad(e, "no resources of the player's own")
  const sorted = [...res].sort((a, b) => Number(b.type === ENERGY) - Number(a.type === ENERGY))
  if (sorted.slice(1).some((r) => r.type !== COMBO_POINTS || !r.cost)) bad(e, 'a second power that is not spent combo points')
  return {
    powerTypes: sorted.map((r) => r.type),
    curPower: sorted.map((r) => r.amount),
    maxPower: sorted.map((r) => r.max),
    powerCost: sorted.map((r) => r.cost ?? 0),
  }
}

// The player's swings: each melee cast, which holds the energy and the time the log gives the swing, with its
// hit, which can come up to 27 ms later. Only a cast that landed has resources, which tells two swings apart.
function pairSwings(kill: Kill): Map<WclEvent, WclEvent> {
  const hits = new Map<WclEvent, WclEvent>()
  const waiting = new Map<string, WclEvent[]>()
  for (const e of kill.events) {
    if (e.abilityGameID !== MELEE || e.sourceID !== kill.player) continue
    const target = `${e.targetID} ${e.targetInstance}`
    const casts = waiting.get(target) ?? []
    if (e.type === 'cast') waiting.set(target, [...casts, e])
    else if (e.type === 'damage' && casts.length) {
      const landed = num(e, 'amount') > 0
      const i = Math.max(0, casts.findIndex((c) => Boolean(c.classResources) === landed))
      hits.set(casts[i], e)
      waiting.set(target, casts.toSpliced(i, 1))
    }
  }
  return hits
}

// The player's own buffs up at the pull, with their stacks: nothing in the fight's events applies them.
function buffsAtPull({ events, player }: Kill, listed: PullAura[] | undefined, spells: Map<number, string>): Map<number, number> {
  const first = new Map<number, string>()
  for (const e of events) {
    const id = e.abilityGameID as number
    if (BUFF_EVENT.test(e.type) && e.sourceID === player && e.targetID === player && !first.has(id)) first.set(id, e.type)
  }
  const up = new Map<number, number>()
  for (const { source, ability, stacks, name } of listed ?? []) {
    if (source !== player) continue
    spells.set(ability, withoutRank(name))
    // Passive talents are listed too, and one can have the name of the buff it gives, which has another ID.
    const passive = !first.has(ability) && [...first.keys()].some((id) => spells.get(id) === spells.get(ability))
    if (!passive) up.set(ability, stacks)
  }
  // The list misses some, as Lightning Shield. One that is only removed, the metrics already count from the pull.
  for (const [id, type] of first) if (!up.has(id) && type !== 'applybuff' && type !== 'removebuff') up.set(id, 1)
  return up
}

// The owned actors that no spell but `pet_summons` summons in the fight. One out since before the pull has no summon.
function realPets({ actors, events }: Kill, petSummons: string[], spells: Map<number, string>): Set<number> {
  const pets = new Set(actors.filter((a) => a.type === 'Pet' && a.petOwner !== null).map((a) => a.id))
  for (const e of events) {
    if (e.type === 'summon' && !petSummons.includes(spells.get(e.abilityGameID as number) ?? '')) pets.delete(e.targetID as number)
  }
  return pets
}

// The raid spells' debuffs on NPCs whose first event needs them up: nothing in the fight's events applies them.
function debuffsAtPull(inOrder: WclEvent[], raidSpells: number[], actors: Map<number, Actor>): WclEvent[] {
  const seen = new Set<string>()
  return inOrder.filter((e) => {
    if (!DEBUFF_EVENT.test(e.type) || !raidSpells.includes(e.abilityGameID as number) || actors.get(e.targetID as number)?.type !== 'NPC') return false
    const key = [e.abilityGameID, e.sourceID, e.targetID, e.targetInstance].join(' ')
    if (seen.has(key)) return false
    seen.add(key)
    return e.type !== 'applydebuff'
  })
}

/** One player's kill as the Facts a combat log would give (plan 015 D2), holding only what that player did or took,
 *  the raid-wide spells of the spec's rules (plan 016 D6) and the roster.
 *  With `until`, seconds from the pull's start, the pull ends there and is no kill (D4). */
export function toFacts(kill: Kill, wcl: CompareRules['wcl'], until?: number): { facts: Facts; guid: string } {
  const { fight, player } = kill
  const actors = new Map(kill.actors.map((a) => [a.id, a]))
  const spells = new Map(kill.abilities.map((a) => [a.gameID, withoutRank(a.name)]))
  const start = fight.startTime / 1000
  const end = Math.min(fight.endTime / 1000, until === undefined ? Infinity : start + until)

  const pets = realPets(kill, wcl.pet_summons, spells)
  const guidOf = (a: Actor, instance: unknown) => `${pets.has(a.id) ? 'Pet' : GUID_PREFIX[a.type]}-${a.id}${instance ? `-${instance}` : ''}`
  function unit(e: WclEvent, side: 'source' | 'target'): [guid: string, name: string] {
    const id = e[`${side}ID`]
    if (id === undefined || id === -1) return [NOBODY, '']
    const a = actors.get(id as number)
    if (!a || !GUID_PREFIX[a.type]) bad(e, `unknown ${side}`)
    return [guidOf(a, e[`${side}Instance`]), a.name]
  }

  const mark = (kind: string, t: number): Ev => ({ t, kind, src: '', srcName: '', dst: '', dstName: '' })
  const events: Ev[] = [mark('ENCOUNTER_START', start)]
  for (const id of fight.friendlyPlayers) {
    if (id !== player) events.push({ ...mark('COMBATANT_INFO', start), src: `${GUID_PREFIX.Player}-${id}`, srcName: actors.get(id)?.name ?? '' })
  }
  const swings = pairSwings(kill)
  const paired = new Set(swings.values())

  // Neither list repeats an event of the other, and the sort is stable.
  const inOrder = [...kill.events, ...kill.raidEvents].sort((a, b) => a.timestamp - b.timestamp)
  for (const e of debuffsAtPull(inOrder, wcl.raid_spells, actors)) {
    const [src, srcName] = unit(e, 'source')
    const [dst, dstName] = unit(e, 'target')
    const spellId = num(e, 'abilityGameID')
    events.push({ t: start, kind: 'SPELL_AURA_APPLIED', src, srcName, dst, dstName, spellId, spell: spells.get(spellId) })
  }
  for (const e of inOrder) {
    const t = e.timestamp / 1000
    if (t > end) break
    if (IGNORED.has(e.type)) continue
    const [src, srcName] = unit(e, 'source')
    const [dst, dstName] = unit(e, 'target')
    const base = { t, src, srcName, dst, dstName }
    const own = e.sourceID === player
    const petOwner = actors.get(e.sourceID as number)?.petOwner
    const owner = petOwner ? { owner: `${GUID_PREFIX.Player}-${petOwner}` } : {}

    if (e.type === 'combatantinfo') {
      const tree = e.talentTree as { nodeID: number; rank: number }[] | undefined
      if (!tree) bad(e, 'no talentTree')
      events.push({
        ...base, kind: 'COMBATANT_INFO', talents: tree.map((n) => ({ node: n.nodeID, rank: n.rank })),
        gear: (e.gear as GearSlot[] | undefined)?.map(({ id, itemLevel }) => ({ id, itemLevel })),
      })
      for (const [spellId, stacks] of buffsAtPull(kill, e.auras as PullAura[] | undefined, spells)) {
        const up = { t: start, src, srcName, dst: src, dstName: srcName, spellId, spell: spells.get(spellId) }
        events.push({ ...up, kind: 'SPELL_AURA_APPLIED' })
        if (stacks > 1) events.push({ ...up, kind: 'SPELL_AURA_APPLIED_DOSE', stacks })
      }
      continue
    }
    if (e.type === 'death') {
      events.push({ ...base, kind: 'UNIT_DIED' })
      continue
    }
    const spellId = num(e, 'abilityGameID')
    if (spellId === MELEE) {
      if (e.type !== 'cast' && e.type !== 'damage') bad(e, 'unknown type of melee event')
      // A cast with no hit is another unit's, or the fight ended first. A hit with no cast began before the fight.
      const hit = e.type === 'cast' ? swings.get(e) : paired.has(e) ? undefined : e
      if (!hit) continue
      const amount = num(hit, 'amount')
      if (amount === 0) events.push({ ...base, kind: 'SWING_MISSED' })
      else events.push({ ...base, ...owner, kind: 'SWING_DAMAGE', ...(e.classResources && e !== hit ? ownPowers(e) : NO_POWERS), amount })
      continue
    }

    const spell = spells.get(spellId)
    if (spell === undefined) bad(e, `unknown ability ${spellId}`)
    const ev = { ...base, spellId, spell }
    if (e.type === 'cast') {
      events.push({ ...ev, ...owner, kind: 'SPELL_CAST_SUCCESS', ...(own ? ownPowers(e) : { ...NO_POWERS, powerCost: [] }) })
    } else if (e.type === 'damage') {
      const amount = num(e, 'amount')
      if (amount > 0) events.push({ ...ev, kind: e.tick ? 'SPELL_PERIODIC_DAMAGE' : 'SPELL_DAMAGE', amount })
      else if (!e.tick) events.push({ ...ev, kind: 'SPELL_MISSED' })
    } else if (e.type === 'resourcechange') {
      events.push({
        ...ev, kind: 'SPELL_ENERGIZE',
        amount: num(e, 'resourceChange'), over: num(e, 'waste'), powerType: num(e, 'resourceChangeType'),
      })
    } else if (e.type === 'summon') {
      events.push({ ...ev, kind: 'SPELL_SUMMON' })
    } else if (e.type === 'resurrect') {
      events.push({ ...ev, kind: 'SPELL_RESURRECT' })
    } else if (AURAS[e.type]) {
      const kind = AURAS[e.type]
      events.push(kind === 'SPELL_AURA_APPLIED_DOSE' ? { ...ev, kind, stacks: num(e, 'stack') } : { ...ev, kind })
    } else bad(e, 'unknown type')
  }
  events.push(mark('ENCOUNTER_END', end))

  const encounter: Encounter = {
    index: 1,
    id: String(fight.encounterID),
    name: fight.name,
    size: fight.friendlyPlayers.length,
    instance: '',
    zone: undefined,
    start,
    end,
    success: until === undefined && fight.kill === true,
    first: 0,
    last: events.length - 1,
  }
  const me = actors.get(player) as Actor
  const guid = guidOf(me, undefined)
  return { facts: { start, events, encounters: [encounter], players: new Map([[guid, me.name]]) }, guid }
}
