import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { buildTimelines, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { ITEMS, SPELLS } from './convert-sim.ts'
import { loadRules } from './rules.ts'

// The sim's own logged CP and energy against the converted log's timeline (plan 008 D6). The CP
// half tests the rebuild rules; the energy half only the converter round-trip, because the
// converter writes the sim's energy into each power block.
const csv = readFileSync('test-logs/sim/deep-sub-baseline.csv', 'utf8').split(/\r?\n/).filter((l) => l !== '')
const parser = createParser()
parser.push(readFileSync('test-logs/sim-deep-sub.txt', 'utf8'))
const facts = parser.finish()
const [timeline] = buildTimelines(facts, findPlayer(facts, 'Testrogue-Realm-EU'), loadRules()) as Timeline[]

const round4 = (x: number) => Math.round(x * 10000) / 10000
// The sim's times count from the pull start, which the converter puts at ENCOUNTER_START.
const lines = csv.map((raw) => {
  const m = /^(-?)(\d+):(\d+):(\d+);(?:\[Player \(#1\)\] )?(.*)$/.exec(raw) as RegExpExecArray
  return { t: round4((m[1] ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000)), text: m[5] }
})
const RESOURCE = /^(Gained|Spent) ([\d.]+) (energy|combo points) from \{(SpellID|ItemID|OtherID): (\d+)[^}]*\} \(([\d.]+) --> ([\d.]+)\)/
const CASTING = /^Casting \{(SpellID|ItemID): (\d+)(?:, Tag: -?\d+)?\} \(Cost = ([\d.]+),/
const SWING_HIT = /^\[Target 1\] \{OtherID: 3, Tag: \d+\} (Hit|Crit|Glance) for /

describe('the rebuilt state matches the sim (plan 008 D6)', () => {
  it('CP after every sim CP change, the pre-pull carry included', () => {
    const sim = lines.flatMap(({ t, text }) => {
      const m = RESOURCE.exec(text)
      return m?.[3] === 'combo points' ? [{ t, from: Number(m[6]), to: Number(m[7]) }] : []
    })
    const prePull = sim.filter((s) => s.t < 0)
    expect(prePull.length).toBeGreaterThan(0)
    expect(timeline.cp[0]).toEqual({ t: 0, cp: prePull[prePull.length - 1].to })
    let compared = 1

    // Each sim line's `a --> b`, in log order, is a step of the rebuild at the same time. Non-finisher
    // casts add steps that keep the CP, so the rebuild may have steps between two sim lines.
    const steps = timeline.cp.map((p, k) => ({ t: p.t, from: timeline.cp[Math.max(0, k - 1)].cp, to: p.cp }))
    let next = 0
    for (const s of sim.filter((x) => x.t >= 0)) {
      const k = steps.findIndex((p, j) => j >= next && p.t === s.t && p.from === s.from && p.to === s.to)
      expect(k, `CP ${s.from} --> ${s.to} at ${s.t} s`).not.toBe(-1)
      next = k + 1
      compared++
    }
    expect(compared).toBeGreaterThanOrEqual(120)

    // And the sim's last CP at each time is the rebuild's last step at or before it.
    const cpAt = new Map(sim.filter((s) => s.t >= 0).map((s) => [s.t, s.to]))
    for (const [t, cp] of cpAt) {
      expect({ t, cp: timeline.cp.filter((p) => p.t <= t).at(-1)?.cp }).toEqual({ t, cp })
    }
  })

  it('every energy sample equals the sim energy at its cast or swing', () => {
    // Each sample's sim line, in log order: a `cast`-kind Casting line or a melee swing hit.
    // `energy` stays null until the sim's first energy line, so a sample before it fails.
    const expected: { t: number; energy: number | null; cost: number }[] = []
    let energy: number | null = null
    lines.forEach(({ t, text }, i) => {
      let m = RESOURCE.exec(text)
      if (m?.[3] === 'energy') {
        energy = Number(m[7])
        return
      }
      if (t < 0) return
      if (SWING_HIT.test(text)) {
        expected.push({ t, energy, cost: 0 })
      } else if ((m = CASTING.exec(text))) {
        const id = Number(m[2])
        const kind = m[1] === 'ItemID' ? ITEMS[id]?.kind : SPELLS[id]?.kind
        if (kind !== 'cast') return
        const cost = Number(m[3])
        if (cost === 0) {
          expected.push({ t, energy, cost })
          return
        }
        // The energy before the cast is the `a` of its own `Spent … energy` line.
        const spent = lines.slice(i + 1).find((l) => l.t === t && l.text.startsWith(`Spent ${m?.[3]} energy from {SpellID: ${id}}`))
        expect(spent, `Spent energy line for SpellID ${id} at ${t} s`).toBeDefined()
        expected.push({ t, energy: Number((RESOURCE.exec(spent?.text ?? '') as RegExpExecArray)[6]), cost })
      }
    })
    expect(timeline.energy).toEqual(expected)
    expect(timeline.energy.length).toBeGreaterThanOrEqual(100)
  })
})
