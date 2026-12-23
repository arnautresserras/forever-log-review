// What the pull card's timeline draws, in seconds from pull start, laid out as the approved mock
// (plan 007 T03). Pure: no Preact, no DOM. The SVG scales seconds to pixels.
import { overlap, without } from './core/pull.ts'
import type { Pull } from './specs/deep-sub/report.ts'
import type { Rules } from './specs/deep-sub/rules.ts'
import { readyWindows, type ReadyWindow, type Timeline } from './specs/deep-sub/timeline.ts'
import { f1 } from './summary.ts'

// Below this the timeline scrolls sideways instead of shrinking (plan 007 D6).
export const PX_PER_S_MIN = 3

export interface Marker { kind: 'death' | 'rez'; s: number; label: string; sub: string; row: number }
export interface Mark { t: number; spell: string; title: string; highlight: boolean }
export interface Lane { name: string; marks: Mark[] }
export interface TierWindow extends ReadyWindow { tier: 'FIX' | 'WATCH' | undefined; title: string }
export interface Span { from: number; to: number; title: string; stacks?: number }
export interface AuraRow { aura: string; spans: Span[] }
// A sample carries its tooltip; the point after a cast's cost has none.
export interface EnergyPoint { t: number; energy: number; title?: string }

export interface TimelineView {
  duration: number
  ticks: number[]
  minWidth: number
  dead: [number, number][]
  adds: Span[]
  markers: Marker[]
  missing: boolean
  // The lane that carries the ready windows, and the finishers highlighted inside them.
  dm: string
  finishers: string[]
  lanes: Lane[]
  windows: TierWindow[]
  cp: { t: number; cp: number }[]
  cpMax: number
  energy: EnergyPoint[]
  energyMax: number
  capped: Span[]
  auras: AuraRow[]
  deadlyMax: number
}

// Marker labels within this share of the pull go on a second row so they don't overlap.
const CROWDED = 0.14

const span = (from: number, to: number) => `${f1(from)}–${f1(to)} s`

function markers(p: Pull, alive: [number, number][]): Marker[] {
  const marks = [
    ...p.deaths.map((x) => ({ kind: 'death' as const, s: x.at_s, label: `Died ${f1(x.at_s)} s`, sub: x.killing_blow?.ability ?? 'no recap' })),
    // A rez's segment starts at the first cast after it, so the rez time is approximate.
    ...alive.slice(1).map(([start]) => {
      const died = p.deaths.findLast((x) => x.at_s <= start)
      return { kind: 'rez' as const, s: start, label: `Battle-rez ≈${f1(start)} s`, sub: died ? `dead ${f1(start - died.at_s)} s` : '' }
    }),
  ].sort((a, b) => a.s - b.s)
  const d = p.duration_s
  const out: Marker[] = []
  marks.forEach((m, i) => {
    const near = i > 0 && d > 0 && (m.s - marks[i - 1].s) / d < CROWDED && out[i - 1].row === 0
    out.push({ ...m, row: near ? 1 : 0 })
  })
  return out
}

function deadlySpans(tl: Timeline, max: number, end: number, aura: string): Span[] {
  const out: Span[] = []
  tl.deadly.forEach((x, i) => {
    const stacks = Math.min(x.stacks, max)
    if (stacks === 0) return
    const to = tl.deadly[i + 1]?.t ?? end
    const prev = out[out.length - 1]
    if (prev && prev.to === x.t && prev.stacks === stacks) prev.to = to
    else out.push({ from: x.t, to, stacks, title: '' })
  })
  for (const s of out) s.title = `${aura} ${s.stacks} ${s.stacks === 1 ? 'stack' : 'stacks'} · ${span(s.from, s.to)}`
  return out
}

export function timelineView(p: Pull, tl: Timeline | undefined, rules: Rules): TimelineView {
  const { spec } = rules
  const dm = spec.findings['casts-vs-possible'].spell
  const finishers = spec.tracked_finishers.filter((s) => s !== dm)
  const duration = p.duration_s
  const step = [10, 15, 30, 60, 120].find((s) => duration / s <= 7) ?? 300
  // The report infers its segments as number[][]; each is a [from, to] pair.
  const alive = tl?.alive ?? (p.alive_segments as [number, number][])
  const dead: [number, number][] = []
  let from = 0
  for (const [a, b] of alive) {
    if (a > from) dead.push([from, a])
    from = Math.max(from, b)
  }
  // duration_s is rounded to 0.1, so an alive segment ending at the pull's end can stop up to
  // 0.05 s short of it; that gap is rounding, not dead time.
  if (duration - from > 0.05) dead.push([from, duration])

  const view: TimelineView = {
    duration,
    ticks: Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step),
    minWidth: duration * PX_PER_S_MIN,
    dead,
    adds: (tl?.adds ?? []).map(([a, b]) => ({ from: a, to: Math.min(b, duration), title: `On adds ${span(a, b)}` })),
    markers: markers(p, alive),
    missing: !tl,
    dm,
    finishers,
    lanes: [],
    windows: [],
    cp: [],
    cpMax: spec.cp_cap,
    energy: [],
    energyMax: spec.energy_cap,
    capped: [],
    auras: [],
    deadlyMax: spec.deadly.max_stacks,
  }
  if (!tl) return view

  const fix = spec.findings['dm-wait'].min_s
  const watch = spec.findings['dm-wait-near'].min_s
  const ready = readyWindows(tl, spec)
  const highlighted = new Set(ready.flatMap((w) => w.between.filter((c) => finishers.includes(c.spell)).map((c) => `${c.t} ${c.spell}`)))

  const names = [...spec.timeline.lanes, 'Other']
  view.lanes = names.map((name) => ({ name, marks: [] }))
  for (const c of tl.casts) {
    const i = spec.timeline.lanes.indexOf(c.spell)
    const highlight = highlighted.has(`${c.t} ${c.spell}`)
    const title = `${c.spell} · ${f1(c.t)} s${c.cp > 0 ? ` · ${c.cp} CP` : ''}${highlight ? ` · while ${dm} was ready` : ''}`
    view.lanes[i < 0 ? names.length - 1 : i].marks.push({ t: c.t, spell: c.spell, title, highlight })
  }

  view.windows = ready.map((w) => {
    const held = w.held.reduce((sum, [a, b]) => sum + (b - a), 0)
    return {
      ...w,
      tier: held >= fix ? 'FIX' : held >= watch ? 'WATCH' : undefined,
      title: `${dm} ready ${f1(w.ready)} s, cast ${f1(w.cast)} s · waited ${f1(w.wait)} s · ${w.cpAtReady} CP at ready · ${f1(held)} s at ${spec.death_mark_ready_cp}+ CP`,
    }
  })

  view.cp = tl.cp

  // Energy refills in ticks the log does not record, so the line moves only at a sample or a cost.
  for (const e of tl.energy) {
    view.energy.push({ t: e.t, energy: e.energy, title: `Energy ${e.energy} · ${f1(e.t)} s${e.cost > 0 ? ` · then −${e.cost}` : ''}` })
    if (e.cost > 0) view.energy.push({ t: e.t, energy: Math.max(0, e.energy - e.cost) })
  }
  // As resourceMetrics: the whole interval between two capped samples, if it touches alive time,
  // minus its part on adds.
  for (let i = 1; i < tl.energy.length; i++) {
    const a = tl.energy[i - 1]
    const b = tl.energy[i]
    if (a.energy >= spec.energy_cap && b.energy >= spec.energy_cap && overlap(a.t, b.t, alive) > 0) {
      for (const [from, to] of without([[a.t, b.t]], tl.adds)) view.capped.push({ from, to, title: `Energy capped ${span(from, to)}` })
    }
  }

  view.auras = spec.uptime_auras.map((aura) => ({
    aura,
    spans:
      aura === spec.deadly.aura
        ? deadlySpans(tl, spec.deadly.max_stacks, duration, aura)
        : tl.auras.filter((x) => x.aura === aura).map((x) => ({ from: x.from, to: x.to, title: `${aura} ${span(x.from, x.to)}` })),
  }))
  return view
}
