// What the pull card's timeline draws, in seconds from pull start, laid out as the approved mock
// (plan 007 T03). Pure: no Preact, no DOM. The SVG scales seconds to pixels.
import type { SharedPull } from './core/shared.ts'
import { f1, secondsSpan } from './format.ts'
import type { SharedTimeline, Spec } from './specs/spec.ts'

// Below this the timeline scrolls sideways instead of shrinking (plan 007 D6).
export const PX_PER_S_MIN = 3

export interface Marker { kind: 'death' | 'rez'; s: number; label: string; sub: string; row: number }
export interface Mark { t: number; spell: string; title: string; highlight: boolean }
// The `tall` lane carries the windows. An `icons` lane mixes spells, so each mark is its spell's icon.
export interface Lane { name: string; kind: 'tall' | 'line' | 'icons'; marks: Mark[] }
// A stretch over the lanes, its `label` above it. `held` spans are filled in the tall lane when there is a tier.
export interface LaneWindow { from: number; to: number; label: string; tier: 'FIX' | 'WATCH' | undefined; held: [number, number][]; title: string }
export interface Span { from: number; to: number; title: string }
// Only a point with a title has a tooltip.
export interface StepPoint { t: number; value: number; title?: string }
export interface StepChart {
  label: string
  icon: string
  // The line's CSS class.
  class: string
  max: number
  scale: { value: number; dash?: boolean }[]
  points: StepPoint[]
  // Whether the line runs on from the last point to the pull's end.
  toEnd: boolean
  // Marked along the chart's top edge.
  spans: Span[]
}
// `max` is set on a row shaded by its spans' stacks.
export interface AuraRow { aura: string; max?: number; spans: AuraSpan[] }
export interface AuraSpan extends Span { stacks?: number }
// A row of icons under the lanes, with ticks along its bottom edge and shaded gaps between them.
export interface EventLane { name: string; icon: string; marks: Omit<Mark, 'highlight'>[]; ticks: { t: number; title: string }[]; gaps: Span[] }
// `class` picks the swatch.
export interface LegendEntry { class: string; label: string }

// The part each spec builds from its stored timeline.
export interface TimelineContent {
  lanes: Lane[]
  windows: LaneWindow[]
  charts: StepChart[]
  // Auras on the boss.
  auras: AuraRow[]
  legend: LegendEntry[]
  eventLane?: EventLane
  // The player's own buffs.
  selfAuras?: AuraRow[]
}

export interface TimelineView extends TimelineContent {
  duration: number
  ticks: number[]
  minWidth: number
  dead: [number, number][]
  adds: Span[]
  markers: Marker[]
  missing: boolean
}

// Marker labels within this share of the pull go on a second row so they don't overlap.
const CROWDED = 0.14

function markers(p: SharedPull, alive: [number, number][], newLife: string): Marker[] {
  const marks = [
    ...p.deaths.map((x) => ({ kind: 'death' as const, s: x.at_s, label: `Died ${f1(x.at_s)} s`, sub: x.killing_blow?.ability ?? 'no recap' })),
    // A rez's segment starts at the first cast after it, so the rez time is approximate.
    ...alive.slice(1).map(([start]) => {
      const died = p.deaths.findLast((x) => x.at_s <= start)
      return { kind: 'rez' as const, s: start, label: `${newLife} ≈${f1(start)} s`, sub: died ? `dead ${f1(start - died.at_s)} s` : '' }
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

export function timelineView(p: SharedPull, tl: SharedTimeline | undefined, spec: Spec): TimelineView {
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

  const adds = (tl?.adds ?? []).map(([a, b]) => ({ from: a, to: Math.min(b, duration), title: `On adds ${secondsSpan(a, b)}` }))
  const content = tl ? spec.timeline(p, tl, spec.rules) : { lanes: [], windows: [], charts: [], auras: [], legend: [] }
  return {
    ...content,
    duration,
    ticks: Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step),
    minWidth: duration * PX_PER_S_MIN,
    dead,
    adds,
    markers: markers(p, alive, spec.card.newLife.marker),
    missing: !tl,
    legend: [...content.legend, { class: 'dead', label: 'Dead' }, ...(adds.length ? [{ class: 'adds', label: 'On adds' }] : [])],
  }
}
