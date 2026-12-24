// A pull's numbers beside those of the picked kills (plan 015 D2, D5). Both sides go through the spec's own metrics.
import { isOwnBuild } from '../core/build.ts'
import { median } from '../core/damage.ts'
import { inWindow } from '../core/pull.ts'
import type { Rules } from '../core/rules.ts'
import type { SharedPull } from '../core/shared.ts'
import { mean } from '../format.ts'
import { shownDamage, type BaseRules, type SharedTimeline, type Spec } from '../specs/spec.ts'
import type { Kill } from './api.ts'
import { toFacts } from './facts.ts'

/** Cast names that are not the spec's own spells, compared by how many used them instead of per minute. */
export interface ComparedItems { consumables: string[]; items: string[] }
export type ComparableSpec = Omit<Spec, 'rules'> & { rules: Rules<BaseRules & { compare: ComparedItems }> }

export interface CastTimeline extends SharedTimeline { casts: { t: number; spell: string }[] }
export interface Side<T extends CastTimeline = CastTimeline> { pull: SharedPull; timeline: T }

export type RowKind = 'score' | 'casts' | 'boss_dps' | 'item_level' | 'consumable' | 'item'

export interface Row {
  kind: RowKind
  /** A score item's key or a spell name; '' where the kind has one row. */
  key: string
  /** Null when it can't be known, or doesn't apply. */
  pull: number | null
  /** Over the kills whose value is known; null when none is. */
  median: number | null
  min: number | null
  max: number | null
  /** For casts, consumables and items, the kills that cast it; else the kills with a known value. */
  kills: number
  better: 'up' | 'down' | null
}

export interface Comparison {
  rows: Row[]
  /** The kills compared; `index` is the position in the kills given. */
  used: { index: number; timeline: CastTimeline }[]
  /** The kills left out, with why. */
  dropped: { index: number; reason: string }[]
}

// Gear positions that carry no power: the shirt and the tabard.
const COSMETIC = [3, 18]

/** The mean item level of the player's worn gear, or null when the kill doesn't have it. */
function itemLevel(kill: Kill): number | null {
  const gear = kill.events.find((e) => e.type === 'combatantinfo' && e.sourceID === kill.player)?.gear as
    { id: number; itemLevel: number }[] | undefined
  const worn = (gear ?? []).filter((g, slot) => g.id !== 0 && !COSMETIC.includes(slot))
  return worn.length ? mean(worn.map((g) => g.itemLevel)) : null
}

type Values = Map<string, number | null>

// The value of each score item, null where it doesn't apply to the pull.
function scoreValues({ pull }: Side, spec: ComparableSpec): Values {
  const { rules } = spec
  // A pull too short for a score still has the items' values.
  const unlimited = { ...rules, spec: { ...rules.spec, score: { ...rules.spec.score, min_alive_s: 0 } } }
  return new Map(spec.scorePull(pull, unlimited).groups.flatMap((g) => g.items).map((i) =>
    [i.item, i.skipped || !Number.isFinite(i.value) ? null : i.value]))
}

// Casts per minute of boss time, so those made on adds don't count.
function perMinute({ pull, timeline }: Side, spell: string): number | null {
  if (pull.boss_s === 0) return null
  return timeline.casts.filter((c) => c.spell === spell && !inWindow(timeline.adds, c.t)).length / (pull.boss_s / 60)
}

function row(kind: RowKind, key: string, pull: number | null, theirs: (number | null)[], better: Row['better'], kills?: number): Row {
  const known = theirs.filter((v) => v !== null)
  const of = (f: (xs: number[]) => number) => (known.length ? f(known) : null)
  return {
    kind, key, pull,
    median: of(median), min: of((xs) => Math.min(...xs)), max: of((xs) => Math.max(...xs)),
    kills: kills ?? known.length, better,
  }
}

/** Compares a pull with the kills picked for it. A wipe's kills are cut to its length (D4). */
export function compare(ours: Side, kills: Kill[], spec: ComparableSpec): Comparison {
  const { rules } = spec
  const until = ours.pull.kill ? undefined : ours.pull.duration_s
  const used: Comparison['used'] = []
  const dropped: Comparison['dropped'] = []
  const sides: Side[] = []
  const levels: (number | null)[] = []
  kills.forEach((kill, index) => {
    let converted: ReturnType<typeof toFacts>
    try {
      converted = toFacts(kill, until)
    } catch (e) {
      dropped.push({ index, reason: (e as Error).message })
      return
    }
    const { facts, guid } = converted
    const report = spec.buildReport(facts, guid, rules)
    if (!report.pulls.length) {
      dropped.push({ index, reason: 'not a raid pull with the player in it' })
      return
    }
    if (!isOwnBuild(report.builds[0], rules.spec)) {
      dropped.push({ index, reason: 'another build' })
      return
    }
    const timeline = spec.buildTimelines(facts, guid, rules)[0] as CastTimeline
    sides.push({ pull: report.pulls[0], timeline })
    levels.push(itemLevel(kill))
    used.push({ index, timeline })
  })

  const ourScore = scoreValues(ours, spec)
  const theirScores = sides.map((s) => scoreValues(s, spec))
  const score = Object.values(rules.spec.score.groups).flatMap((g) => Object.entries(g.items)).map(([item, r]) =>
    row('score', item, ourScore.get(item) ?? null, theirScores.map((s) => s.get(item) ?? null), r.baseline > r.zero ? 'up' : 'down'))

  const { consumables, items } = rules.spec.compare
  const cast = [...new Set([ours, ...sides].flatMap((s) => Object.keys(s.pull.casts)))]
  const uses = (s: Side, spell: string) => s.pull.casts[spell] ?? 0
  const casters = (spell: string) => sides.filter((s) => uses(s, spell) > 0).length
  const usage = (kind: RowKind, names: string[]) => names.filter((n) => cast.includes(n)).map((n) =>
    row(kind, n, uses(ours, n), sides.map((s) => uses(s, n)), null, casters(n)))

  return {
    rows: [
      ...score,
      ...cast.filter((s) => !consumables.includes(s) && !items.includes(s)).map((s) =>
        row('casts', s, perMinute(ours, s), sides.map((side) => perMinute(side, s)), null, casters(s))),
      row('boss_dps', '', shownDamage(ours.pull, spec).dps, sides.map((s) => shownDamage(s.pull, spec).dps), 'up'),
      // The combat log's gear is not read yet, so the pull's own level is unknown.
      row('item_level', '', null, levels, 'up'),
      ...usage('consumable', consumables),
      ...usage('item', items),
    ],
    used,
    dropped,
  }
}
