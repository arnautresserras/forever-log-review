// What Deep Sub draws on the pull card's timeline, laid out as the approved mock (plan 007 T03).
import { round1 } from '../../core/num.ts'
import { aliveTime, overlap, without } from '../../core/pull.ts'
import { f1, secondsSpan } from '../../format.ts'
import type { AuraSpan, Lane, Span, StepChart, StepPoint, TimelineContent } from '../../timeline.ts'
import { waitKind } from './findings.ts'
import type { Pull } from './report.ts'
import type { Rules } from './rules.ts'
import { readyWindows, type Timeline } from './timeline.ts'

function deadlySpans(tl: Timeline, max: number, end: number, aura: string): AuraSpan[] {
  const out: AuraSpan[] = []
  tl.deadly.forEach((x, i) => {
    const stacks = Math.min(x.stacks, max)
    if (stacks === 0) return
    const to = tl.deadly[i + 1]?.t ?? end
    const prev = out[out.length - 1]
    if (prev && prev.to === x.t && prev.stacks === stacks) prev.to = to
    else out.push({ from: x.t, to, stacks, title: '' })
  })
  for (const s of out) s.title = `${aura} ${s.stacks} ${s.stacks === 1 ? 'stack' : 'stacks'} · ${secondsSpan(s.from, s.to)}`
  return out
}

export function timelineContent(p: Pull, tl: Timeline, rules: Rules): TimelineContent {
  const { spec } = rules
  const dm = spec.findings['casts-vs-possible'].spell
  const finishers = spec.tracked_finishers.filter((s) => s !== dm)
  const readyCp = spec.death_mark_ready_cp
  const fix = spec.findings['dm-wait'].min_s
  const near = spec.findings['dm-wait-near'].min_s
  const ready = readyWindows(tl, spec)
  const highlighted = new Set(ready.flatMap((w) => w.between.filter((c) => finishers.includes(c.spell)).map((c) => `${c.t} ${c.spell}`)))

  const lanes = spec.timeline.lanes.map((name): Lane => ({ name, kind: name === dm ? 'tall' : 'line', marks: [] }))
  const other: Lane = { name: 'Other', kind: 'icons', marks: [] }
  for (const c of tl.casts) {
    const highlight = highlighted.has(`${c.t} ${c.spell}`)
    const title = `${c.spell} · ${f1(c.t)} s${c.cp > 0 ? ` · ${c.cp} CP` : ''}${highlight ? ` · while ${dm} was ready` : ''}`
    const lane = lanes.find((l) => l.name === c.spell) ?? other
    lane.marks.push({ t: c.t, spell: c.spell, title, highlight })
  }

  const windows = ready.map((w) => {
    const held = round1(aliveTime(w.held))
    const atCap = round1(aliveTime(w.heldAtCap))
    const kind = waitKind({ ready_4cp_s: held, ready_5cp_s: atCap }, spec)
    return {
      from: w.ready,
      to: w.cast,
      label: `${f1(w.wait)} s`,
      // The seconds its tier judges.
      held: kind === 'dm-wait' ? w.heldAtCap : w.held,
      tier: kind === 'dm-wait' ? ('FIX' as const) : kind === 'dm-wait-near' ? ('WATCH' as const) : undefined,
      title: `${dm} ready ${f1(w.ready)} s, cast ${f1(w.cast)} s · waited ${f1(w.wait)} s · ${w.cpAtReady} CP at ready · ${f1(held)} s at ${readyCp}+ CP, ${f1(atCap)} s at ${spec.cp_cap} CP`,
    }
  })

  const cp: StepChart = {
    label: 'Combo points',
    icon: 'Combo points',
    class: 'tl-cp',
    max: spec.cp_cap,
    scale: [{ value: 0 }, { value: readyCp, dash: true }, { value: spec.cp_cap }],
    points: tl.cp.map((x) => ({ t: x.t, value: x.cp })),
    toEnd: true,
    spans: [],
  }

  // Energy refills in ticks the log does not record, so the line moves only at a sample or a cost.
  const energy: StepPoint[] = []
  for (const e of tl.energy) {
    energy.push({ t: e.t, value: e.energy, title: `Energy ${e.energy} · ${f1(e.t)} s${e.cost > 0 ? ` · then −${e.cost}` : ''}` })
    if (e.cost > 0) energy.push({ t: e.t, value: Math.max(0, e.energy - e.cost) })
  }
  const capped: Span[] = []
  // As resourceMetrics: the whole interval between two capped samples, if it touches alive time,
  // minus its parts on adds and with free casts.
  for (let i = 1; i < tl.energy.length; i++) {
    const a = tl.energy[i - 1]
    const b = tl.energy[i]
    if (a.energy >= spec.energy_cap && b.energy >= spec.energy_cap && overlap(a.t, b.t, tl.alive) > 0) {
      for (const [from, to] of without(without([[a.t, b.t]], tl.adds), tl.free)) capped.push({ from, to, title: `Energy capped ${secondsSpan(from, to)}` })
    }
  }

  return {
    lanes: [...lanes, other],
    windows,
    charts: [
      cp,
      {
        label: 'Energy',
        icon: 'Energy',
        class: 'tl-energy',
        max: spec.energy_cap,
        scale: [{ value: 0 }, { value: spec.energy_cap }],
        points: energy,
        toEnd: false,
        spans: capped,
      },
    ],
    auras: spec.uptime_auras.map((aura) =>
      aura === spec.deadly.aura
        ? { aura, max: spec.deadly.max_stacks, spans: deadlySpans(tl, spec.deadly.max_stacks, p.duration_s, aura) }
        : { aura, spans: tl.auras.filter((x) => x.aura === aura).map((x) => ({ from: x.from, to: x.to, title: `${aura} ${secondsSpan(x.from, x.to)}` })) },
    ),
    legend: [
      { class: 'ready', label: `${dm} ready` },
      { class: 'fix', label: `At ${spec.cp_cap} CP ≥${fix} s` },
      { class: 'watch', label: `At ${readyCp}+ CP ≥${near} s` },
      { class: 'hl', label: `${finishers.join(' or ')} while ready` },
      { class: 'cp', label: 'Combo points' },
      { class: 'energy', label: 'Energy' },
      { class: 'capped', label: 'Energy capped' },
      { class: 'deadly', label: `Deadly stacks 1–${spec.deadly.max_stacks}` },
    ],
  }
}
