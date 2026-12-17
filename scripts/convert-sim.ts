// Turns a WoWSims combat log (`MM:SS:mmm;[Unit] text`) into an advanced-format combat log, so the
// sim's run goes through the oracle and the TS core like any synthetic log (plan 008 D5).
import {
  aura, cast, combatant, damage, encounterEnd, encounterStart, energize, header, spellMissed, swing, swingMissed,
  type AuraKind, type EncounterInfo, type MissType, type Spell, type Unit,
} from './testlog.ts'

type Kind = 'cast' | 'proc'
interface SimSpell extends Spell {
  kind: Kind
}

// `cast` spells become SPELL_CAST_SUCCESS; `proc` spells only get their damage, energize and aura
// lines. Names are the fixture's for the same spell ID, or for another rank of it.
export const SPELLS: Record<number, { name: string; kind: Kind }> = {
  1857: { name: 'Vanish', kind: 'cast' },
  10610: { name: 'Windfury Totem', kind: 'proc' },
  11275: { name: 'Rupture', kind: 'cast' },
  11290: { name: 'Garrote', kind: 'cast' },
  11337: { name: 'Instant Poison VI', kind: 'proc' },
  11354: { name: 'Deadly Poison IV', kind: 'proc' },
  13897: { name: 'Fiery Weapon', kind: 'proc' },
  13976: { name: 'Initiative', kind: 'proc' },
  14156: { name: 'Ruthlessness', kind: 'proc' },
  14183: { name: 'Premeditation', kind: 'cast' },
  14185: { name: 'Preparation', kind: 'cast' },
  14278: { name: 'Ghostly Strike', kind: 'cast' },
  16511: { name: 'Hemorrhage', kind: 'cast' },
  20572: { name: 'Blood Fury', kind: 'cast' },
  1318944: { name: "Blackhand's Breadth", kind: 'proc' },
  1325758: { name: 'Death Mark', kind: 'cast' },
  1329285: { name: 'Boot Knife', kind: 'proc' },
  1329549: { name: 'Shank', kind: 'cast' },
}

// The sim names an item where the game logs the spell the item casts.
export const ITEMS: Record<number, SimSpell> = {
  7676: { id: 9512, name: 'Restore Energy', kind: 'cast' },
  13965: { id: 1318944, name: "Blackhand's Breadth", kind: 'cast' },
}

const PLAYER: Unit = { guid: 'Player-1-0000000A', name: 'Testrogue-Realm-EU' }
const ENCOUNTER: EncounterInfo = { id: 90001, name: 'Sim target', instance: 0 }
// The oracle finds the boss as the first unit named like the encounter.
const TARGET: Unit = { guid: 'Creature-0-1-0-1-90001-0000000001', name: ENCOUNTER.name }

// OtherID 3 is a melee swing; 5 is energy regen and 8 an energy refund, which the game does not log.
const SWING = 3
const UNLOGGED_ENERGY = new Set([5, 8])

// Lines that carry nothing the game logs: sim debugging, stat bookkeeping, rotation state, and the
// raid buffs and debuffs the sim applies without a caster (`Tag: -1`).
const NOISE = [
  /^$/, /\[DEBUG\]/, /^Dynamic (stat change|dep enabled|dep disabled)/, /^Pausing rotation/, /^No available actions/,
  /^Queueing up/, /^Major cooldown used/, /^\{OtherID: 3, Tag: \d+\} delayed by/,
  /^Aura (gained|faded|refreshed): \{SpellID: \d+, Tag: -1\}$/,
]

const REF = String.raw`\{(SpellID|ItemID|OtherID): (\d+)(?:, Tag: -?\d+)?\}`
const LINE = /^(-?)(\d+):(\d+):(\d+);(?:\[(Player \(#1\)|Target 1)\] )?(.*)$/
const CASTING = new RegExp(String.raw`^Casting ${REF} \(Cost = ([\d.]+),`)
const RESOURCE = new RegExp(String.raw`^(Gained|Spent) ([\d.]+) (energy|combo points) from ${REF} \(([\d.]+) --> ([\d.]+)\) of \d+ total`)
const HIT = new RegExp(String.raw`^\[Target 1\] ${REF} (tick )?(Hit|Crit|Glance) for ([\d.]+) damage`)
const MISS = new RegExp(String.raw`^\[Target 1\] ${REF} (Miss|Dodge) `)
const AURA = new RegExp(String.raw`^Aura (gained|faded|refreshed): ${REF}$`)
const STACKS = new RegExp(String.raw`^${REF} stacks: (\d+) --> (\d+)$`)
const OWN_AURA = new RegExp(String.raw`^(Aura (gained|faded|refreshed): |${REF} stacks: )`)

const AURA_KIND: Record<string, AuraKind> = {
  gained: 'SPELL_AURA_APPLIED', faded: 'SPELL_AURA_REMOVED', refreshed: 'SPELL_AURA_REFRESH',
}

interface SimLine {
  n: number
  t: number
  unit: string | undefined
  text: string
}

class SimError extends Error {
  constructor(n: number, what: string, text: string) {
    super(`line ${n}: ${what}: ${text}`)
  }
}

export function convertSim(csv: string): string {
  const lines: SimLine[] = []
  csv.split(/\r?\n/).forEach((raw, i) => {
    if (raw === '') return
    const m = LINE.exec(raw)
    if (!m) throw new SimError(i + 1, 'unhandled line shape', raw)
    const t = (m[1] ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000)
    lines.push({ n: i + 1, t, unit: m[5], text: m[6] })
  })

  const spell = (l: SimLine, ref: string, id: number): SimSpell => {
    const s = ref === 'ItemID' ? ITEMS[id] : ref === 'SpellID' && SPELLS[id] ? { id, ...SPELLS[id] } : undefined
    if (!s) throw new SimError(l.n, `unknown ${ref} ${id}`, l.text)
    return s
  }

  // The sim logs a finisher's combo points on a `Spent` line after its `Casting` line.
  const cpSpent = (i: number, id: number): number => {
    const spent = new RegExp(String.raw`^Spent (\d+) combo points from \{SpellID: ${id}\}`)
    for (let j = i + 1; j < lines.length && lines[j].t === lines[i].t; j++) {
      const m = spent.exec(lines[j].text)
      if (m) return Number(m[1])
    }
    return 0
  }

  const firstEnergy = lines.map((l) => RESOURCE.exec(l.text)).find((m) => m?.[3] === 'energy')
  let energy = firstEnergy ? Number(firstEnergy[6]) : 0
  let cp = 0
  const events: { t: number; text: string }[] = []
  const emit = (t: number, text: string) => events.push({ t, text })

  lines.forEach((l, i) => {
    const { t, text } = l
    if (NOISE.some((re) => re.test(text))) return
    let m: RegExpExecArray | null
    if (l.unit === 'Player (#1)') {
      if (OWN_AURA.test(text)) return
      if ((m = CASTING.exec(text))) {
        if (m[1] === 'OtherID' && Number(m[2]) === SWING) return
        const s = spell(l, m[1], Number(m[2]))
        if (s.kind === 'proc') return
        const cost = Number(m[3])
        const spent = cpSpent(i, s.id)
        const power = spent > 0
          ? { types: '3|4', cur: `${energy}|${cp}`, cost: `${cost}|${spent}` }
          : { cur: String(energy), cost: String(cost) }
        emit(t, cast(t, PLAYER, TARGET, s, power))
        return
      }
      if ((m = RESOURCE.exec(text))) {
        const [, verb, amountText, resource, ref, idText, a, b] = m
        if (resource === 'energy') energy = Number(b)
        else cp = Number(b)
        if (verb === 'Spent' || (ref === 'OtherID' && resource === 'energy' && UNLOGGED_ENERGY.has(Number(idText)))) return
        const amount = Number(amountText)
        const over = amount - (Number(b) - Number(a))
        emit(t, energize(t, PLAYER, spell(l, ref, Number(idText)), amount, over, resource === 'energy' ? 3 : 4, { cur: String(energy) }))
        return
      }
      if ((m = HIT.exec(text))) {
        const [, ref, idText, tick, , amountText] = m
        const amount = Math.round(Number(amountText))
        if (ref === 'OtherID' && Number(idText) === SWING && !tick) emit(t, swing(t, PLAYER, TARGET, amount, { cur: String(energy) }))
        else emit(t, damage(t, PLAYER, TARGET, spell(l, ref, Number(idText)), amount, tick ? 'SPELL_PERIODIC_DAMAGE' : 'SPELL_DAMAGE'))
        return
      }
      if ((m = MISS.exec(text))) {
        const [, ref, idText, missText] = m
        const miss: MissType = missText === 'Dodge' ? 'DODGE' : 'MISS'
        if (ref === 'OtherID' && Number(idText) === SWING) emit(t, swingMissed(t, PLAYER, TARGET, miss))
        else emit(t, spellMissed(t, PLAYER, TARGET, spell(l, ref, Number(idText)), miss))
        return
      }
    } else if (l.unit === 'Target 1') {
      if ((m = AURA.exec(text))) {
        emit(t, aura(t, AURA_KIND[m[1]], PLAYER, TARGET, spell(l, m[2], Number(m[3]))))
        return
      }
      if ((m = STACKS.exec(text))) {
        const [, ref, idText, a, b] = m
        const from = Number(a)
        const to = Number(b)
        // 0 --> n and n --> 0 come with an `Aura gained` or `Aura faded` line of their own.
        if (from === 0 || to === 0) return
        emit(t, aura(t, to > from ? 'SPELL_AURA_APPLIED_DOSE' : 'SPELL_AURA_REMOVED_DOSE', PLAYER, TARGET, spell(l, ref, Number(idText)), to))
        return
      }
    }
    throw new SimError(l.n, 'unhandled line shape', text)
  })

  // Pre-pull lines carry negative times and come after the sim's setup lines at 0, hence the sort.
  events.sort((x, y) => x.t - y.t)
  const prePull = events.filter((e) => e.t < 0)
  const end = Math.max(...lines.map((l) => l.t))
  const out = [
    header(Math.min(0, ...prePull.map((e) => e.t))),
    ...prePull.map((e) => e.text),
    encounterStart(0, ENCOUNTER),
    combatant(0, PLAYER),
    ...events.filter((e) => e.t >= 0).map((e) => e.text),
    encounterEnd(end, 0, true, ENCOUNTER),
  ]
  return out.join('\n') + '\n'
}
