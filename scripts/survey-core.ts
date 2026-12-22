// What the logs know about each raid encounter: its units, the hostile spells and debuffs that reach
// the raid, interrupts and immunities. The raw lines are read here because the core's parser drops
// several of these events. The output names creatures and spells only, never players (roadmap D1, D2).
import { splitLine } from '../src/core/line.ts'

interface Unit { damage: number; swings: number; interrupts: number; immune: number; pulls: Set<string> }
interface Spell {
  id: string
  name: string
  units: Set<string>
  starts: number
  casts: number
  hits: number
  damage: number
  maxHit: number
  targets: Map<string, number>
  debuffs: number
  buffs: number
  interrupted: number
  missed: Map<string, number>
  pulls: Set<string>
}
interface Enc { id: string; name: string; instance: string; pulls: Set<string>; kills: number; units: Map<string, Unit>; spells: Map<string, Spell> }

const DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'DAMAGE_SHIELD'])
const SPELL_AMOUNT = 12 + 19
const SWING_AMOUNT = 9 + 19
const HOSTILE = 0x40

const isPlayer = (guid: string) => guid.startsWith('Player-')
const isCreature = (guid: string) => guid.startsWith('Creature-') || guid.startsWith('Vehicle-')
const isHostile = (guid: string, flags: string) => isCreature(guid) && (Number(flags) & HOSTILE) !== 0

function getOr<K, V>(m: Map<K, V>, k: K, make: () => V): V {
  let v = m.get(k)
  if (v === undefined) m.set(k, (v = make()))
  return v
}

export function createSurvey(minRaidSize: number) {
  const encounters = new Map<string, Enc>()
  const seen = new Set<string>()
  const players = new Set<string>()
  let buffer: { start: string[]; pull: string; lines: string[][] } | undefined

  function unit(enc: Enc, pull: string, guid: string, name: string): Unit {
    const npc = `${name} (${guid.split('-')[0]} ${guid.split('-')[5]})`
    const u = getOr(enc.units, npc, (): Unit => ({ damage: 0, swings: 0, interrupts: 0, immune: 0, pulls: new Set() }))
    u.pulls.add(pull)
    return u
  }

  function spell(enc: Enc, pull: string, id: string, name: string, source: string): Spell {
    const s = getOr(enc.spells, id, (): Spell => ({
      id, name, units: new Set(), starts: 0, casts: 0, hits: 0, damage: 0, maxHit: 0, targets: new Map(),
      debuffs: 0, buffs: 0, interrupted: 0, missed: new Map(), pulls: new Set(),
    }))
    s.units.add(source)
    s.pulls.add(pull)
    return s
  }

  function line(text: string): void {
    if (text.trim() === '') return
    const { fields: f } = splitLine(text.trimEnd())
    const kind = f[0]
    if (kind === 'ENCOUNTER_START') {
      const pull = `${f[1]} ${text.slice(0, text.indexOf('  '))}`
      // The same pull can sit in two files (a night's log and a merged one).
      buffer = Number(f[4]) < minRaidSize || seen.has(pull) ? undefined : { start: f, pull, lines: [] }
      return
    }
    // A pull counts only once it ends, as in the app: without its end, trash would count as the boss's.
    if (kind === 'ENCOUNTER_END') {
      if (buffer) close(buffer, f[5] === '1')
      buffer = undefined
      return
    }
    if (kind === 'COMBATANT_INFO' || f.length < 9) return
    const [, src, srcName, , , dst, dstName] = f
    if (isPlayer(src)) players.add(srcName.split('-')[0])
    if (isPlayer(dst)) players.add(dstName.split('-')[0])
    buffer?.lines.push(f)
  }

  function close({ start: f, pull, lines }: { start: string[]; pull: string; lines: string[][] }, kill: boolean): void {
    seen.add(pull)
    const enc = getOr(encounters, f[1], (): Enc => ({ id: f[1], name: f[2], instance: f[5], pulls: new Set(), kills: 0, units: new Map(), spells: new Map() }))
    enc.pulls.add(pull)
    if (kill) enc.kills++
    for (const l of lines) count(enc, pull, l)
  }

  function count(enc: Enc, pull: string, f: string[]): void {
    const [kind, src, srcName, srcFlags, , dst, dstName, dstFlags] = f

    if (isHostile(dst, dstFlags)) {
      const u = unit(enc, pull, dst, dstName)
      if (DAMAGE.has(kind) && !isHostile(src, srcFlags)) u.damage += Number(f[SPELL_AMOUNT]) || 0
      if (kind === 'SWING_DAMAGE' && !isHostile(src, srcFlags)) {
        u.damage += Number(f[SWING_AMOUNT]) || 0
        u.swings++
      }
      if ((kind === 'SPELL_MISSED' && f[12] === 'IMMUNE') || (kind === 'SWING_MISSED' && f[9] === 'IMMUNE')) u.immune++
      if (kind === 'SPELL_INTERRUPT') {
        u.interrupts++
        spell(enc, pull, f[12], f[13], dstName).interrupted++
      }
    }

    // A hazard can have no source unit; the app counts creature sources only, so it is listed apart.
    const sourceless = /^0+$/.test(src)
    if (!kind.startsWith('SPELL_') || !(isHostile(src, srcFlags) || (sourceless && isPlayer(dst)))) return
    // An absorbed melee hit is a SPELL_ABSORBED line with a player's GUID and name where the spell goes.
    if (kind === 'SPELL_INTERRUPT' || kind === 'SPELL_ABSORBED' || !/^\d+$/.test(f[9])) return
    const s = spell(enc, pull, f[9], f[10], sourceless ? '(no source)' : srcName)
    if (kind === 'SPELL_CAST_START') s.starts++
    else if (kind === 'SPELL_CAST_SUCCESS') s.casts++
    else if (kind === 'SPELL_AURA_APPLIED') {
      if (isPlayer(dst) && f[12] === 'DEBUFF') s.debuffs++
      else if (isHostile(dst, dstFlags)) s.buffs++
    } else if (DAMAGE.has(kind) && isPlayer(dst)) {
      const amount = Number(f[SPELL_AMOUNT]) || 0
      s.hits++
      s.damage += amount
      s.maxHit = Math.max(s.maxHit, amount)
      s.targets.set(dst, (s.targets.get(dst) ?? 0) + 1)
    } else if (kind === 'SPELL_MISSED' && isPlayer(dst)) s.missed.set(f[12], (s.missed.get(f[12]) ?? 0) + 1)
  }

  // A creature can carry a player's name (a mirror image, a guardian).
  const redact = (name: string) => name.split(/([\p{L}\p{M}]+)/u).map((w) => (players.has(w) ? '<player>' : w)).join('')

  function markdown(): string {
    const row = (cells: (string | number)[]) => `| ${cells.map((c) => String(c).replaceAll('|', '/')).join(' | ')} |`
    const table = (head: string[], rows: (string | number)[][]) =>
      [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n')
    const out = ['# Encounter survey', '', 'Generated by `npm run survey`. Creature and spell names only, no players.']
    for (const e of [...encounters.values()].sort((a, b) => Number(a.id) - Number(b.id))) {
      out.push('', `## ${e.name}: encounter ${e.id}, instance ${e.instance}, ${e.pulls.size} pulls, ${e.kills} kills`, '')
      out.push(table(
        ['Unit', 'Pulls', 'Damage taken', 'Melee hits taken', 'Interrupted', 'Immune hits'],
        [...e.units].sort((a, b) => b[1].damage - a[1].damage)
          .map(([name, u]) => [redact(name), u.pulls.size, Math.round(u.damage), u.swings, u.interrupts, u.immune]),
      ))
      out.push('', table(
        ['ID', 'Spell', 'From', 'Pulls', 'Cast starts', 'Casts', 'Hits', 'Avg hit', 'Max hit', 'Players hit', 'Top player %', 'Debuffs', 'Buffs on hostiles', 'Interrupted', 'Missed'],
        [...e.spells.values()].filter((s) => s.starts + s.casts + s.hits + s.debuffs + s.buffs + s.interrupted + s.missed.size > 0).sort((a, b) => b.damage - a.damage || Number(a.id) - Number(b.id)).map((s) => [
          s.id, s.name, [...s.units].map(redact).join(', '), s.pulls.size, s.starts, s.casts, s.hits,
          s.hits ? Math.round(s.damage / s.hits) : 0, Math.round(s.maxHit), s.targets.size,
          s.hits ? Math.round((Math.max(...s.targets.values()) / s.hits) * 100) : 0,
          s.debuffs, s.buffs, s.interrupted, [...s.missed].map(([k, n]) => `${k} ${n}`).join(', '),
        ]),
      ))
    }
    return out.join('\n') + '\n'
  }

  return { line, markdown, playerNames: () => [...players] }
}
