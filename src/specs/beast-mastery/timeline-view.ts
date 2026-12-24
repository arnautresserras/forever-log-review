// What Beast Mastery draws on the pull card's timeline (plan 014 T08).
import { f1, secondsSpan } from '../../format.ts'
import type { AuraRow, Lane, StepPoint, TimelineContent } from '../../timeline.ts'
import { pctAfter } from '../../core/mana.ts'
import { findings } from './findings.ts'
import type { OwnPull } from './report.ts'
import type { Rules } from './rules.ts'
import { autoShotGaps, cooldownHolds, petGaps, type Timeline } from './timeline.ts'

const rows = (names: string[], spans: Timeline['auras'], where: (aura: string) => string = () => ''): AuraRow[] =>
  names.map((aura) => ({
    aura,
    spans: spans.filter((s) => s.aura === aura).map(({ from, to }) => ({ from, to, title: `${aura}${where(aura)} ${secondsSpan(from, to)}` })),
  }))

export const killingHit = (hit: OwnPull['pet']['deaths'][number]['killing_blow']) =>
  hit ? `${hit.ability}${hit.source === null ? '' : ` from ${hit.source}`}, ${hit.amount}` : 'no hit in the log'

function manaPoints(tl: Timeline, items: string[]): StepPoint[] {
  const used = tl.casts.filter((c) => items.includes(c.spell))
  const points: StepPoint[] = []
  tl.mana.forEach((s, i) => {
    const after = Math.max(0, pctAfter(s))
    if (s.t >= 0) {
      points.push({ t: s.t, value: Math.max(0, pctAfter({ ...s, cost: 0 })) })
      if (s.cost > 0) points.push({ t: s.t, value: after })
    }
    // Each item is on the last sample at or before it, so two samples of one moment don't draw it twice.
    for (const c of used) {
      if (c.t >= s.t && c.t < (tl.mana[i + 1]?.t ?? Infinity)) {
        points.push({ t: c.t, value: after, title: `${c.spell} · ${f1(c.t)} s · at ${f1(after)}% mana` })
      }
    }
  })
  return points
}

export function timelineContent(p: OwnPull, tl: Timeline, rules: Rules): TimelineContent {
  const { spec } = rules
  const { auto_shot, aimed_shot, sting, hawk_slot, held_cooldowns, support, mana_items } = spec
  const { self_buffs, pet_buffs } = spec.timeline
  const gapRule = spec.findings['auto-shot-gaps']
  const holdLimit = spec.findings['cooldown-held'].min_s
  const petLimit = spec.findings['pet-idle'].min_s

  const gapsFire = findings['auto-shot-gaps'].check(p, gapRule, rules) !== undefined
  const shot: Lane = {
    name: auto_shot.spell,
    kind: 'tall',
    marks: [],
    shaded: autoShotGaps(tl, spec).map(({ from, to, held, held_s }) => ({
      from, to, held, tier: gapsFire ? 'WATCH' : undefined,
      title: `No ${auto_shot.spell} ${secondsSpan(from, to)} · ${f1(held_s)} s on the boss`,
    })),
  }
  const hawkSlot: Lane = { name: 'Hawk / Arcane', kind: 'icons', marks: [] }
  const cooldowns = held_cooldowns.map((spell): Lane => ({
    name: spell,
    kind: 'line',
    marks: [],
    shaded: cooldownHolds(tl, p, spell, spec).filter((h) => h.held_s > 0).map((h) => ({
      from: h.from,
      to: Math.min(h.to, p.duration_s),
      tier: h.affordable_s >= holdLimit ? 'FIX' : undefined,
      held: h.paid,
      title: `${spell} ready ${f1(h.from)} s, ${h.used ? `cast ${f1(h.to)} s` : 'not cast after'} · held ${f1(h.held_s)} s, ${f1(h.affordable_s)} s of it with the mana`,
    })),
  }))
  const lanes: Lane[] = [
    shot,
    { name: aimed_shot.spell, kind: 'line', marks: [] },
    { name: sting, kind: 'line', marks: [] },
    hawkSlot,
    ...cooldowns,
  ]
  const other: Lane = { name: 'Other', kind: 'icons', marks: [] }
  for (const c of tl.casts) {
    // Potions and runes are on the mana chart.
    if (mana_items.includes(c.spell)) continue
    const lane = hawk_slot.includes(c.spell) ? hawkSlot : (lanes.find((l) => l.name === c.spell) ?? other)
    lane.marks.push({ t: c.t, spell: c.spell, title: `${c.spell} · ${f1(c.t)} s`, highlight: false })
  }

  const aspects = [...new Set(tl.buffs.map((b) => b.aura))].filter((aura) => aura.startsWith(support.aspect_prefix))
  return {
    lanes: [...lanes, other],
    windows: [],
    eventLane: {
      name: 'Pet',
      icon: 'Pet',
      // In time order, as marks of one moment sit side by side.
      marks: [
        ...tl.hawks.map((t) => ({ t, spell: spec.pet.hawk_summon, title: `Hawk arrives · ${f1(t)} s` })),
        ...p.pet.deaths.map((x) => ({ t: x.at_s, spell: 'Death', title: `Pet died · ${f1(x.at_s)} s · ${killingHit(x.killing_blow)}` })),
      ].sort((a, b) => a.t - b.t),
      ticks: [],
      gaps: petGaps(tl, spec.pet.min_idle_s).filter((g) => g.held_s >= petLimit).map(({ from, to, held_s }) => ({
        from,
        to: Math.min(to, p.duration_s),
        title: `Pet idle ${secondsSpan(from, to)} · ${f1(held_s)} s on the boss`,
      })),
    },
    charts: [
      {
        label: 'Mana %',
        icon: 'Mana',
        class: 'tl-mana',
        max: 100,
        scale: [{ value: 0 }, { value: 100 }],
        points: manaPoints(tl, mana_items),
        toEnd: false,
        spans: [],
      },
    ],
    auras: rows([sting, support.mark], tl.auras),
    selfAuras: rows([...pet_buffs, ...self_buffs, ...aspects], tl.buffs, (aura) => (pet_buffs.includes(aura) ? ' on the pet' : '')),
    legend: [
      { class: 'ready', label: `No ${auto_shot.spell} ≥${auto_shot.min_gap_s} s, or cooldown ready` },
      ...(gapsFire ? [{ class: 'watch', label: `${auto_shot.spell} gaps ≥${gapRule.min_s_per_min} s per minute` }] : []),
      { class: 'fix', label: `Cooldown held ≥${holdLimit} s with the mana` },
      { class: 'gap', label: `Pet idle ≥${petLimit} s` },
      { class: 'mana', label: 'Mana' },
    ],
  }
}
