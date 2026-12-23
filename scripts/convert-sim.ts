// Turns a WoWSims combat log (`MM:SS:mmm;[Unit] text`) into an advanced-format combat log, so the
// sim's run goes through the oracle and the TS core like any synthetic log (plan 008 D5).
import {
  aura, cast, combatant, damage, encounterEnd, encounterStart, energize, header, NOBODY, spellMissed, summon, swing, swingMissed,
  type AuraKind, type EncounterInfo, type MissType, type Power, type Spell, type Unit,
} from './testlog.ts'

type Kind = 'cast' | 'proc'
interface SpellInfo {
  name: string
  kind: Kind
  // The unit a totem cast summons.
  totem?: { npc: number; name: string }
  // A `Casting` line with `Tag: 1` is this spell's pulse or effect, not a cast. Not a rule for every
  // spell: on Deep Sub's finishers the tag is the combo points spent.
  effectTag?: boolean
}
type SimSpell = Spell & SpellInfo

export interface SimProfile {
  player: Unit
  talents: [node: number, rank: number][]
  spells: Record<number, SpellInfo>
  // The sim names an item where the game logs the spell the item casts.
  items: Record<number, SimSpell>
  power: { name: 'energy' | 'mana'; type: 0 | 3 }
  // The player's own auras to write; the others are skipped.
  selfAuras: Record<number, string>
}

// `cast` spells become SPELL_CAST_SUCCESS; `proc` spells only get their damage, energize and aura
// lines. Names are the fixture's for the same spell ID, or for another rank of it.
export const SPELLS: Record<number, SpellInfo> = {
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

export const ITEMS: Record<number, SimSpell> = {
  7676: { id: 9512, name: 'Restore Energy', kind: 'cast' },
  13965: { id: 1318944, name: "Blackhand's Breadth", kind: 'cast' },
}

// Made-up talents, most points in Subtlety; node 110866 is in no tree's range (plan 013 T02).
export const SUBTLETY: [node: number, rank: number][] = [[105737, 5], [105745, 5], [105756, 3], [105716, 5], [105760, 2], [110866, 1]]

export const DEEP_SUB: SimProfile = {
  player: { guid: 'Player-1-0000000A', name: 'Testrogue-Realm-EU' },
  talents: SUBTLETY,
  spells: SPELLS,
  items: ITEMS,
  power: { name: 'energy', type: 3 },
  selfAuras: {},
}

export const ENHANCEMENT: SimProfile = {
  player: { guid: 'Player-1-0000000F', name: 'Testshaman-Realm-EU' },
  // Made up, most points in Enhancement.
  talents: [[104740, 5], [104748, 5], [104756, 3], [104724, 5], [104764, 2]],
  spells: {
    10414: { name: 'Earth Shock', kind: 'cast' },
    // Not confirmed by a log: name and unit from Wowhead.
    10442: { name: 'Strength of Earth Totem', kind: 'cast', totem: { npc: 7403, name: 'Strength of Earth Totem IV' } },
    10448: { name: 'Flame Shock', kind: 'cast' },
    10497: { name: 'Mana Spring Totem', kind: 'cast', totem: { npc: 7416, name: 'Mana Spring Totem IV' } },
    10587: { name: 'Magma Totem', kind: 'cast', totem: { npc: 7466, name: 'Magma Totem IV' }, effectTag: true },
    10610: { name: 'Windfury Totem', kind: 'proc' },
    10614: { name: 'Windfury Totem', kind: 'cast', totem: { npc: 7484, name: 'Windfury Totem III' } },
    15208: { name: 'Lightning Bolt', kind: 'cast' },
    17364: { name: 'Stormstrike', kind: 'cast' },
    20007: { name: 'Holy Strength', kind: 'proc' },
    20572: { name: 'Blood Fury', kind: 'cast' },
    // Not confirmed by a log: name from Wowhead.
    350025: { name: 'Frostbolt', kind: 'proc' },
    408345: { name: 'Fire Nova', kind: 'cast', effectTag: true },
    425336: { name: 'Rage of the Farseer', kind: 'cast' },
    439440: { name: 'Windfury Weapon', kind: 'proc' },
    1318944: { name: "Blackhand's Breadth", kind: 'proc' },
  },
  items: {
    // Manual Crowd Pummeler. Not confirmed by a log: spell from Wowhead.
    9449: { id: 13494, name: 'Haste', kind: 'cast' },
    12662: { id: 16666, name: 'Demonic Rune', kind: 'cast' },
    13965: ITEMS[13965],
  },
  power: { name: 'mana', type: 0 },
  selfAuras: { 16257: 'Flurry', 408501: 'Maelstrom Ready!', 408505: 'Maelstrom Weapon', 1238931: 'Improved Stormstrike' },
}

const ENCOUNTER: EncounterInfo = { id: 90001, name: 'Sim target', instance: 0 }
// The oracle finds the boss as the first unit named like the encounter.
const TARGET: Unit = { guid: 'Creature-0-1-0-1-90001-0000000001', name: ENCOUNTER.name }

// OtherID 3 is a melee swing; 2 is mana regen, 5 energy regen and 8 an energy refund, which the game
// does not log.
const SWING = 3
const UNLOGGED_POWER = new Set([2, 5, 8])

// Lines that carry nothing the game logs: sim debugging, stat bookkeeping, rotation state, and the
// raid buffs and debuffs the sim applies without a caster (`Tag: -1`). Health is skipped too, with the
// player's hits on themselves (a Demonic Rune's cost).
const NOISE = [
  /^$/, /\[DEBUG\]/, /^Dynamic (stat change|dep enabled|dep disabled)/, /^Pausing rotation/, /^No available actions/,
  /^Queueing up/, /^Major cooldown used/, /^\{OtherID: 3, Tag: \d+\} delayed by/,
  /^Aura (gained|faded|refreshed): \{SpellID: \d+, Tag: -1\}$/,
  /^Item Swap /, /^Extending GCD/, /^(Gained|Lost) \{"/, /^(Gained|Spent) [\d.]+ health from /,
  /^\[Player \(#1\)\] \{ItemID: \d+, Tag: 1\} Hit /,
]

const REF = String.raw`\{(SpellID|ItemID|OtherID): (\d+)(?:, Tag: -?\d+)?\}`
const LINE = /^(-?)(\d+):(\d+):(\d+);(?:\[(Player \(#1\)|Target 1)\] )?(.*)$/
const CASTING = new RegExp(String.raw`^Casting ${REF} \(Cost = ([\d.]+),`)
const RESOURCE = new RegExp(String.raw`^(Gained|Spent) ([\d.]+) (energy|mana|combo points) from ${REF}(?:, [\d.]+ of it from regen buffs)? \(([\d.]+) --> ([\d.]+)\) of (\d+) total`)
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

export function convertSim(csv: string, profile: SimProfile): string {
  const { player, power } = profile
  const lines: SimLine[] = []
  csv.split(/\r?\n/).forEach((raw, i) => {
    if (raw === '') return
    const m = LINE.exec(raw)
    if (!m) throw new SimError(i + 1, 'unhandled line shape', raw)
    const t = (m[1] ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000)
    lines.push({ n: i + 1, t, unit: m[5], text: m[6] })
  })

  const spell = (l: SimLine, ref: string, id: number): SimSpell => {
    const s = ref === 'ItemID' ? profile.items[id] : ref === 'SpellID' && profile.spells[id] ? { id, ...profile.spells[id] } : undefined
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

  const firstPower = lines.map((l) => RESOURCE.exec(l.text)).find((m) => m?.[3] === power.name)
  let current = firstPower ? Number(firstPower[6]) : 0
  let cp = 0
  // The game logs whole numbers; the sim's mana has decimals.
  const currentPower = (): Power => ({
    types: String(power.type), cur: String(Math.round(current)), max: power.type === 0 ? firstPower?.[8] : undefined,
  })
  let totems = 0
  const events: { t: number; text: string }[] = []
  const emit = (t: number, text: string) => events.push({ t, text })
  const emitDose = (t: number, dst: Unit, s: Spell, from: number, to: number) => {
    // 0 --> n and n --> 0 come with an `Aura gained` or `Aura faded` line of their own.
    if (from === 0 || to === 0) return
    emit(t, aura(t, to > from ? 'SPELL_AURA_APPLIED_DOSE' : 'SPELL_AURA_REMOVED_DOSE', player, dst, s, to))
  }

  lines.forEach((l, i) => {
    const { t, text } = l
    if (NOISE.some((re) => re.test(text))) return
    let m: RegExpExecArray | null
    if (l.unit === 'Player (#1)') {
      if ((m = AURA.exec(text)) && profile.selfAuras[Number(m[3])]) {
        const id = Number(m[3])
        if (m[1] !== 'refreshed') emit(t, aura(t, AURA_KIND[m[1]], player, player, { id, name: profile.selfAuras[id] }))
        return
      }
      if ((m = STACKS.exec(text)) && profile.selfAuras[Number(m[2])]) {
        const id = Number(m[2])
        emitDose(t, player, { id, name: profile.selfAuras[id] }, Number(m[3]), Number(m[4]))
        return
      }
      if (OWN_AURA.test(text)) return
      if ((m = CASTING.exec(text))) {
        if (m[1] === 'OtherID' && Number(m[2]) === SWING) return
        const s = spell(l, m[1], Number(m[2]))
        if (s.kind === 'proc' || (s.effectTag && text.startsWith(`Casting {SpellID: ${s.id}, Tag: 1}`))) return
        const cost = Number(m[3])
        const spent = cpSpent(i, s.id)
        const block: Power = spent > 0
          ? { types: '3|4', cur: `${current}|${cp}`, cost: `${cost}|${spent}` }
          : { ...currentPower(), cost: String(Math.round(cost)) }
        emit(t, cast(t, player, s.totem ? NOBODY : TARGET, s, block))
        if (s.totem) {
          const guid = `Creature-0-1-0-1-${s.totem.npc}-${String(++totems).padStart(10, '0')}`
          emit(t, summon(t, player, { guid, name: s.totem.name }, s))
        }
        return
      }
      if ((m = RESOURCE.exec(text))) {
        const [, verb, amountText, resource, ref, idText, a, b] = m
        const isCp = resource === 'combo points'
        if (!isCp && resource !== power.name) throw new SimError(l.n, `unexpected ${resource}`, text)
        if (isCp) cp = Number(b)
        else current = Number(b)
        if (verb === 'Spent' || (ref === 'OtherID' && !isCp && UNLOGGED_POWER.has(Number(idText)))) return
        const amount = Number(amountText)
        const over = amount - (Number(b) - Number(a))
        emit(t, energize(t, player, spell(l, ref, Number(idText)), amount, over, isCp ? 4 : power.type, currentPower()))
        return
      }
      if ((m = HIT.exec(text))) {
        const [, ref, idText, tick, , amountText] = m
        const amount = Math.round(Number(amountText))
        if (ref === 'OtherID' && Number(idText) === SWING && !tick) emit(t, swing(t, player, TARGET, amount, currentPower()))
        else emit(t, damage(t, player, TARGET, spell(l, ref, Number(idText)), amount, tick ? 'SPELL_PERIODIC_DAMAGE' : 'SPELL_DAMAGE'))
        return
      }
      if ((m = MISS.exec(text))) {
        const [, ref, idText, missText] = m
        const miss: MissType = missText === 'Dodge' ? 'DODGE' : 'MISS'
        if (ref === 'OtherID' && Number(idText) === SWING) emit(t, swingMissed(t, player, TARGET, miss))
        else emit(t, spellMissed(t, player, TARGET, spell(l, ref, Number(idText)), miss))
        return
      }
    } else if (l.unit === 'Target 1') {
      if ((m = AURA.exec(text))) {
        emit(t, aura(t, AURA_KIND[m[1]], player, TARGET, spell(l, m[2], Number(m[3]))))
        return
      }
      if ((m = STACKS.exec(text))) {
        const [, ref, idText, a, b] = m
        emitDose(t, TARGET, spell(l, ref, Number(idText)), Number(a), Number(b))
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
    combatant(0, player, profile.talents),
    ...events.filter((e) => e.t >= 0).map((e) => e.text),
    encounterEnd(end, 0, true, ENCOUNTER),
  ]
  return out.join('\n') + '\n'
}
