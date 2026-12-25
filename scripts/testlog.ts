// Builds full advanced-format combat log lines for synthetic test logs. Times are seconds from
// a base time; fields the metrics never read get plausible defaults.

export interface Unit {
  guid: string
  name: string
}

export interface Spell {
  id: number
  name: string
}

export interface Power {
  types?: string
  cur?: string
  max?: string
  cost?: string
  owner?: Unit
}

export interface EncounterInfo {
  id: number
  name: string
  instance: number
}

export const NOBODY: Unit = { guid: '0000000000000000', name: 'nil' }
export const CHILLHOWL: EncounterInfo = { id: 3491, name: 'Chillhowl', instance: 3052 }

const BASE_S = 20 * 3600
const DAY_S = 86400
const pad = (n: number, w = 2) => String(n).padStart(w, '0')

// `at` may fall on another day than 12/14/2026: negative times reach back across midnight.
function stamp(at: number): string {
  const tenK = Math.round((BASE_S + at) * 10000)
  const total = Math.floor(tenK / 10000)
  const days = Math.floor(total / DAY_S)
  const s = total - days * DAY_S
  const d = new Date(Date.UTC(2026, 11, 14 + days))
  const date = `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}/${d.getUTCFullYear()}`
  return `${date} ${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}.${pad(tenK - total * 10000, 4)}`
}

const line = (at: number, event: string) => `${stamp(at)}  ${event}`
const name = (u: Unit) => (u === NOBODY ? 'nil' : `"${u.name}"`)
const flags = (u: Unit) => (u.guid.startsWith('Player-') ? '0x512' : u === NOBODY ? '0x80000000' : '0x10a48')
const base = (kind: string, src: Unit, dst: Unit) =>
  `${kind},${src.guid},${name(src)},${flags(src)},0x0,${dst.guid},${name(dst)},${flags(dst)},0x0`
const spellPart = (s: Spell) => `${s.id},"${s.name}",0x1`

// The 19-field advanced block describing `info`.
function adv(info: Unit, p: Power = {}): string {
  const types = p.types ?? '3'
  const max = p.max ?? types.split('|').map((t) => (t === '4' ? '5' : '100')).join('|')
  return [info.guid, p.owner?.guid ?? NOBODY.guid, 1000, 1000, 0, 0, 0, 0, 0, 0, types, p.cur ?? '100', max, p.cost ?? '0',
    '0.00', '0.00', 0, '0.0000', 60].join(',')
}

const hit = (amount: number) => `${amount},${amount},-1,1,0,0,0,nil,nil,nil`

export const header = (at: number, advanced = 1) =>
  line(at, `COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,${advanced},BUILD_VERSION,1.60.1,PROJECT_ID,18`)

export const zoneChange = (at: number, id: number, zone: string) => line(at, `ZONE_CHANGE,${id},"${zone}",0`)

// `size` is the group size: 10 for the raid, 5 for a dungeon (plan 009 D1).
export const encounterStart = (at: number, enc = CHILLHOWL, size = 10) =>
  line(at, `ENCOUNTER_START,${enc.id},"${enc.name}",243,${size},${enc.instance}`)

export const encounterEnd = (at: number, startAt: number, kill: boolean, enc = CHILLHOWL, size = 10) =>
  line(at, `ENCOUNTER_END,${enc.id},"${enc.name}",243,${size},${kill ? 1 : 0},${Math.round((at - startAt) * 1000)}`)

// `talents` are [node, rank] pairs; their entry IDs are never read. `gear` is one [item, level, enchant] per slot, item 0 for an
// empty one; it needs talents, which come before it in the line.
export const combatant = (at: number, u: Unit, talents?: [node: number, rank: number][], gear?: [item: number, level: number, enchant?: string][]) =>
  line(at, `COMBATANT_INFO,${u.guid},0,100,100,100,100,0,0,0${talents ? `,[${talents.map(([n, r]) => `(${n},1,${r})`).join(',')}]` : ''}${gear ? `,(0,0,0,0),[${gear.map(([i, l, e = '']) => `(${i},${l},(${e}),(),())`).join(',')}],[]` : ''}`)

export const cast = (at: number, src: Unit, dst: Unit, s: Spell, p?: Power) =>
  line(at, `${base('SPELL_CAST_SUCCESS', src, dst)},${spellPart(s)},${adv(src, p)}`)

export type DamageKind = 'SPELL_DAMAGE' | 'SPELL_PERIODIC_DAMAGE' | 'RANGE_DAMAGE' | 'DAMAGE_SHIELD'

export const damage = (at: number, src: Unit, dst: Unit, s: Spell, amount: number, kind: DamageKind = 'SPELL_DAMAGE') =>
  line(at, `${base(kind, src, dst)},${spellPart(s)},${adv(dst)},${hit(amount)},ST`)

export const swing = (at: number, src: Unit, dst: Unit, amount: number, p?: Power) =>
  line(at, `${base('SWING_DAMAGE', src, dst)},${adv(src, p)},${hit(amount)}`)

export type MissType = 'DODGE' | 'MISS'

export const swingMissed = (at: number, src: Unit, dst: Unit, miss: MissType = 'DODGE') =>
  line(at, `${base('SWING_MISSED', src, dst)},${miss},nil`)

export const spellMissed = (at: number, src: Unit, dst: Unit, s: Spell, miss: MissType) =>
  line(at, `${base('SPELL_MISSED', src, dst)},${spellPart(s)},${miss},nil`)

export const energize = (at: number, u: Unit, s: Spell, amount: number, over: number, powerType: 0 | 3 | 4, p?: Power) =>
  line(at, `${base('SPELL_ENERGIZE', u, u)},${spellPart(s)},${adv(u, p)},${amount.toFixed(4)},${over.toFixed(4)},${powerType},${powerType === 4 ? 5 : p?.max ?? 100}`)

export type AuraKind =
  | 'SPELL_AURA_APPLIED' | 'SPELL_AURA_APPLIED_DOSE' | 'SPELL_AURA_REMOVED' | 'SPELL_AURA_REMOVED_DOSE' | 'SPELL_AURA_REFRESH'

export const aura = (at: number, kind: AuraKind, src: Unit, dst: Unit, s: Spell, stacks?: number) =>
  line(at, `${base(kind, src, dst)},${spellPart(s)},${src === dst || dst.guid.startsWith('Pet-') ? 'BUFF' : 'DEBUFF'}${stacks === undefined ? '' : `,${stacks}`}`)

export const summon = (at: number, src: Unit, dst: Unit, s: Spell) =>
  line(at, `${base('SPELL_SUMMON', src, dst)},${spellPart(s)}`)

// A Feign Death is a UNIT_DIED ending in 1.
export const died = (at: number, u: Unit, feigned = false) => line(at, `${base('UNIT_DIED', NOBODY, u)},${feigned ? 1 : 0}`)

export const res = (at: number, src: Unit, dst: Unit) =>
  line(at, `${base('SPELL_RESURRECT', src, dst)},20484,"Rebirth",0x8`)
