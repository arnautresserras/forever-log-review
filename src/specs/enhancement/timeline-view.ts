// What Enhancement draws on the pull card's timeline (plan 013 T09).
import { f1, secondsSpan } from '../../format.ts'
import type { AuraRow, Lane, StepPoint, TimelineContent } from '../../timeline.ts'
import { pctAfter } from '../../core/mana.ts'
import type { OwnPull } from './report.ts'
import type { Rules } from './rules.ts'
import { maelstromHolds, stormstrikeHolds, windfuryGaps, type Timeline } from './timeline.ts'

const rows = (names: string[], spans: Timeline['auras']): AuraRow[] =>
  names.map((aura) => ({
    aura,
    spans: spans.filter((s) => s.aura === aura).map(({ from, to }) => ({ from, to, title: `${aura} ${secondsSpan(from, to)}` })),
  }))

export function timelineContent(p: OwnPull, tl: Timeline, rules: Rules): TimelineContent {
  const { spec } = rules
  const tall = 'Stormstrike'
  const { max_stacks, aura: ready } = spec.maelstrom
  const strikeLimit = spec.findings['stormstrike-held'].min_s
  const maelstromLimit = spec.findings['maelstrom-held'].min_s
  const gapLimit = spec.findings['windfury-gap'].min_s

  const lanes = spec.timeline.lanes.map((name): Lane => ({ name, kind: name === tall ? 'tall' : 'line', marks: [] }))
  const other: Lane = { name: 'Other', kind: 'icons', marks: [] }
  // Totem casts are on the totem lane, and the log also writes the Maelstrom buff as a cast.
  const elsewhere = new Set([ready, ...tl.totems.map((x) => x.spell)])
  for (const c of tl.casts) {
    if (elsewhere.has(c.spell)) continue
    const lane = lanes.find((l) => l.name === c.spell) ?? other
    lane.marks.push({ t: c.t, spell: c.spell, title: `${c.spell} · ${f1(c.t)} s`, highlight: false })
  }

  const windows = stormstrikeHolds(tl, spec).filter((h) => h.held_s > 0).map((h) => {
    const long = h.held_s >= strikeLimit
    return {
      from: h.from,
      to: h.to,
      // Holds come every 8 s, too close to label each one.
      label: long ? `${f1(h.held_s)} s` : '',
      tier: long ? ('FIX' as const) : undefined,
      held: h.held,
      title: `${tall} ready ${f1(h.from)} s, cast ${f1(h.to)} s · held ${f1(h.held_s)} s`,
    }
  })

  const mana: StepPoint[] = []
  for (const s of tl.mana) {
    const before = Math.max(0, pctAfter({ ...s, cost: 0 }))
    mana.push({ t: s.t, value: before, title: `Mana ${f1(before)}% · ${f1(s.t)} s${s.cost > 0 ? ` · then −${s.cost}` : ''}` })
    if (s.cost > 0) mana.push({ t: s.t, value: Math.max(0, pctAfter(s)) })
  }

  return {
    lanes: [...lanes, other],
    windows,
    eventLane: {
      name: 'Totems',
      icon: 'Windfury Totem',
      marks: tl.totems.map(({ t, spell }) => ({
        t: Math.max(0, t),
        spell,
        title: `${spell} · ${t < 0 ? `${f1(-t)} s before the pull` : `${f1(t)} s`}`,
      })),
      ticks: tl.procs.map((t) => ({ t, title: `Windfury Totem proc · ${f1(t)} s` })),
      gaps: windfuryGaps(tl, p.duration_s).filter((g) => g.held_s >= gapLimit).map(({ from, to, held_s }) => ({
        from,
        to: Math.min(to, p.duration_s),
        title: `No Windfury Totem proc ${secondsSpan(from, to)} · ${f1(held_s)} s on the boss`,
      })),
    },
    charts: [
      {
        label: 'Maelstrom',
        icon: 'Maelstrom',
        class: 'tl-maelstrom',
        max: max_stacks,
        scale: [{ value: 0 }, { value: max_stacks }],
        points: tl.maelstrom.map((x) => ({ t: x.t, value: x.stacks })),
        toEnd: true,
        spans: maelstromHolds(tl, spec).filter((h) => h.held_s >= maelstromLimit).flatMap((h) =>
          h.held.map(([from, to]) => ({ from, to, title: `Maelstrom held ${f1(h.held_s)} s, ready ${secondsSpan(h.from, h.to)}` }))),
      },
      {
        label: 'Mana %',
        icon: 'Mana',
        class: 'tl-mana',
        max: 100,
        scale: [{ value: 0 }, { value: 100 }],
        points: mana,
        toEnd: false,
        spans: [],
      },
    ],
    auras: rows(spec.uptime_auras, tl.auras),
    selfAuras: rows(spec.self_auras, tl.buffs),
    legend: [
      { class: 'ready', label: `${tall} ready` },
      { class: 'fix', label: `${tall} held ≥${strikeLimit} s` },
      { class: 'tick', label: 'Windfury Totem proc' },
      { class: 'gap', label: `No proc ≥${gapLimit} s` },
      { class: 'maelstrom', label: 'Maelstrom stacks' },
      { class: 'capped', label: `Maelstrom held ≥${maelstromLimit} s` },
      { class: 'mana', label: 'Mana' },
    ],
  }
}
