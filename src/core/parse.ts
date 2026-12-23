import { splitLine } from './line.ts'

export type LogErrorCode =
  | 'bad-line'
  | 'advanced-logging-off'
  | 'player-not-found'

export class LogError extends Error {
  code: LogErrorCode
  line?: number
  pull?: number
  constructor(code: LogErrorCode, where: { line?: number; pull?: number; detail?: string } = {}) {
    const at = where.line !== undefined ? ` at line ${where.line}` : where.pull !== undefined ? ` in pull ${where.pull}` : ''
    super(`${code}${at}${where.detail ? `: ${where.detail}` : ''}`)
    this.name = 'LogError'
    this.code = code
    this.line = where.line
    this.pull = where.pull
  }
}

export interface Talent { node: number; rank: number }

export interface Ev {
  t: number
  kind: string
  src: string
  srcName: string
  dst: string
  dstName: string
  spellId?: number
  spell?: string
  // Advanced block, on SPELL_CAST_SUCCESS and SWING_DAMAGE (it describes the caster there).
  owner?: string
  powerTypes?: number[]
  curPower?: number[]
  maxPower?: number[]
  // On casts only: the log gives a swing no cost.
  powerCost?: number[]
  amount?: number
  over?: number
  powerType?: number
  stacks?: number
  // On COMBATANT_INFO.
  talents?: Talent[]
}

export interface Encounter {
  // 1-based position among the file's encounters, as the oracle's `left_out` `index`.
  index: number
  id: string
  name: string
  // From ENCOUNTER_START: group size and instance ID.
  size: number
  instance: string
  // Name of the latest ZONE_CHANGE before ENCOUNTER_START with the same id as `instance` (plan 010 D1).
  zone: string | undefined
  start: number
  end: number
  success: boolean
  first: number
  last: number
}

export interface Facts {
  // Time of the file's first line, kept in `events` or not.
  start: number
  events: Ev[]
  encounters: Encounter[]
  players: Map<string, string>
}

export interface Parser {
  push(chunk: string): void
  finish(): Facts
}

const SPELL_ADV = 12
const SWING_ADV = 9
const ADV_LEN = 19

const BASE = new Set([
  'UNIT_DIED', 'SPELL_RESURRECT', 'SPELL_CAST_SUCCESS', 'SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE',
  'DAMAGE_SHIELD', 'SWING_DAMAGE', 'SWING_MISSED', 'SPELL_ENERGIZE', 'SPELL_AURA_APPLIED',
  'SPELL_AURA_APPLIED_DOSE', 'SPELL_AURA_REMOVED', 'SPELL_SUMMON', 'SPELL_MISSED',
])
const SPELL_DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'DAMAGE_SHIELD'])

const nums = (field: string) => field.split('|').map(Number)

// COMBATANT_INFO's first [...] group: (node,entry,rank) per talent. The later groups are gear and auras.
function talentsOf(f: string[]): Talent[] {
  const group = /\[([^\]]*)\]/.exec(f.join(','))?.[1] ?? ''
  return [...group.matchAll(/\((\d+),\d+,(\d+)\)/g)].map(([, node, rank]) => ({ node: Number(node), rank: Number(rank) }))
}

function toEvent(t: number, f: string[]): Ev | undefined {
  const kind = f[0]
  if (kind === 'ENCOUNTER_START' || kind === 'ENCOUNTER_END') return { t, kind, src: '', srcName: '', dst: '', dstName: '' }
  if (kind === 'COMBATANT_INFO') return { t, kind, src: f[1], srcName: '', dst: '', dstName: '', talents: talentsOf(f) }
  if (!BASE.has(kind)) return undefined
  const ev: Ev = { t, kind, src: f[1], srcName: f[2], dst: f[5], dstName: f[6] }
  if (kind.startsWith('SWING')) {
    if (kind === 'SWING_DAMAGE') {
      ev.owner = f[SWING_ADV + 1]
      ev.powerTypes = nums(f[SWING_ADV + 10])
      ev.curPower = nums(f[SWING_ADV + 11])
      ev.maxPower = nums(f[SWING_ADV + 12])
      ev.amount = Number(f[SWING_ADV + ADV_LEN])
    }
    return ev
  }
  if (kind === 'UNIT_DIED') return ev
  ev.spellId = Number(f[9])
  ev.spell = f[10]
  if (kind === 'SPELL_CAST_SUCCESS') {
    ev.owner = f[SPELL_ADV + 1]
    ev.powerTypes = nums(f[SPELL_ADV + 10])
    ev.curPower = nums(f[SPELL_ADV + 11])
    ev.maxPower = nums(f[SPELL_ADV + 12])
    ev.powerCost = nums(f[SPELL_ADV + 13])
  } else if (SPELL_DAMAGE.has(kind)) {
    ev.amount = Number(f[SPELL_ADV + ADV_LEN])
  } else if (kind === 'SPELL_ENERGIZE') {
    ev.amount = Number(f[f.length - 4])
    ev.over = Number(f[f.length - 3])
    ev.powerType = Number(f[f.length - 2])
  } else if (kind === 'SPELL_AURA_APPLIED_DOSE') {
    ev.stacks = Number(f[f.length - 1])
  }
  return ev
}

export function createParser(): Parser {
  const events: Ev[] = []
  const encounters: Encounter[] = []
  const players = new Map<string, string>()
  const zones = new Map<string, string>()
  let open: { id: string; name: string; size: number; instance: string; zone: string | undefined; start: number; first: number } | undefined
  let start: number | undefined
  let rest = ''
  let lineNo = 0

  function addPlayer(guid: string, name: string): void {
    if (guid.startsWith('Player-') && !players.has(guid)) players.set(guid, name)
  }

  function line(text: string): void {
    lineNo++
    if (text.endsWith('\r')) text = text.slice(0, -1)
    if (text === '') return
    let t: number, f: string[]
    try {
      ({ t, fields: f } = splitLine(text))
    } catch (e) {
      throw new LogError('bad-line', { line: lineNo, detail: (e as Error).message })
    }
    start ??= t
    if (f[0] === 'COMBAT_LOG_VERSION' && !(f[2] === 'ADVANCED_LOG_ENABLED' && f[3] === '1')) {
      throw new LogError('advanced-logging-off', { line: lineNo })
    }
    if (f[0] === 'ZONE_CHANGE') {
      zones.set(f[1], f[2])
      return
    }
    const ev = toEvent(t, f)
    if (!ev) return
    if (ev.kind === 'ENCOUNTER_START') {
      open = { id: f[1], name: f[2], size: Number(f[4]), instance: f[5], zone: zones.get(f[5]), start: t, first: events.length }
    } else if (ev.kind === 'ENCOUNTER_END') {
      if (!open) return
      encounters.push({ ...open, index: encounters.length + 1, end: t, success: f[5] === '1', last: events.length })
      open = undefined
    } else if (ev.kind !== 'COMBATANT_INFO') {
      addPlayer(ev.src, ev.srcName)
      addPlayer(ev.dst, ev.dstName)
    }
    events.push(ev)
  }

  return {
    push(chunk) {
      const parts = (rest + chunk).split('\n')
      rest = parts.pop() as string
      for (const p of parts) line(p)
    },
    finish() {
      if (rest !== '') line(rest)
      rest = ''
      return { start: start ?? 0, events, encounters, players }
    },
  }
}

export function findPlayer(facts: Facts, name: string): string {
  const ev = facts.events.find((e) => e.srcName === name)
  if (!ev) throw new LogError('player-not-found', { detail: name })
  return ev.src
}

// Players who cast one of `spells` and are in the roster of at least one raid pull (plan 009 D3).
export function detectPlayers(facts: Facts, spells: string[], minRaidSize: number): { guid: string; name: string }[] {
  const inRaid = new Set<string>()
  for (const enc of facts.encounters) {
    if (enc.size < minRaidSize) continue
    for (const e of facts.events.slice(enc.first, enc.last + 1)) if (e.kind === 'COMBATANT_INFO') inRaid.add(e.src)
  }
  const found = new Map<string, string>()
  for (const e of facts.events) {
    if (e.kind === 'SPELL_CAST_SUCCESS' && inRaid.has(e.src) && !found.has(e.src) && spells.includes(e.spell as string)) {
      found.set(e.src, e.srcName)
    }
  }
  return [...found].map(([guid, name]) => ({ guid, name }))
}
