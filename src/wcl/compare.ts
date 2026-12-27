// A pull's numbers beside those of the picked kills (plan 015 D2, D5). Both sides go through the spec's own metrics.
import { isOwnBuild } from '../core/build.ts'
import { median } from '../core/damage.ts'
import { inWindow } from '../core/pull.ts'
import type { Rules } from '../core/rules.ts'
import type { SharedPull } from '../core/shared.ts'
import { shownDamage, type BaseRules, type SharedTimeline, type Spec } from '../specs/spec.ts'
import type { Kill, WclSpec } from './api.ts'
import { toFacts } from './facts.ts'

export interface CompareRules {
  /** The spec's rankings, the spells whose events are read for the whole raid (plan 016 D6), and the casts that summon a real pet:
   *  what any other spell summons is a totem or a guardian. */
  wcl: WclSpec & { raid_spells: number[]; pet_summons: string[] }
  /** Compared by times used instead of per minute; `items` are those with a cooldown. A cast name, or a key of `slots`. */
  consumables: string[]
  items: string[]
  /** Casts that count as one row. */
  slots: Record<string, { icon: string; casts: string[] }>
  /** Casts that never get a casts-per-minute row: they follow another cast or the weapon's speed (plan 016 D8). */
  hidden: string[]
  /** The spec's own rows besides its score items, valued by its `extras` hook. One not judged is context. */
  extras: Record<string, { label: string; icon: string; unit: string; better: 'up' | 'down'; judged: boolean }>
  /** How far behind the median a row gives an INFO and a WATCH, `[info, watch]` by row key. Only a judged extra may have one. */
  steps: { score: Record<string, number[]>; casts: Record<string, number[]>; extra: Record<string, number[]> }
  /** Casts noted when most kills cast them and the pull did at most half as often. */
  cast_at_all: string[]
  /** Consumables and items noted when most kills used them and the pull did not. */
  used_at_all: string[]
}
export type ComparableSpec = Omit<Spec, 'rules'> & { rules: Rules<BaseRules & { compare: CompareRules }> }

export interface CastTimeline extends SharedTimeline { casts: { t: number; spell: string }[] }
export interface Side<T extends CastTimeline = CastTimeline> { pull: SharedPull; timeline: T }

export type RowKind = 'score' | 'extra' | 'casts' | 'boss_dps' | 'item_level' | 'consumable' | 'item'

export interface Row {
  kind: RowKind
  /** A score item's or an extra's key, a spell name or a slot's; '' where the kind has one row. */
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
  used: ({ index: number } & Side)[]
  /** The kills left out, with why. */
  dropped: { index: number; reason: string }[]
}

export interface Note { tier: 'WATCH' | 'INFO'; row: Row }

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
  kills.forEach((kill, index) => {
    let converted: ReturnType<typeof toFacts>
    try {
      converted = toFacts(kill, rules.spec.compare.wcl, until)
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
    used.push({ index, pull: report.pulls[0], timeline })
  })

  const sides: Side[] = used
  const ourScore = scoreValues(ours, spec)
  const theirScores = sides.map((s) => scoreValues(s, spec))
  const score = Object.values(rules.spec.score.groups).flatMap((g) => Object.entries(g.items)).map(([item, r]) =>
    row('score', item, ourScore.get(item) ?? null, theirScores.map((s) => s.get(item) ?? null), r.baseline > r.zero ? 'up' : 'down'))

  const { consumables, items, slots, hidden, extras } = rules.spec.compare
  const ourExtras = spec.extras?.(ours.pull, rules, 'own') ?? {}
  const theirExtras = sides.map((s) => spec.extras?.(s.pull, rules, 'kill') ?? {})
  const extraRows = (judged: boolean) => Object.entries(extras).filter(([, e]) => e.judged === judged).map(([key, e]) =>
    row('extra', key, ourExtras[key] ?? null, theirExtras.map((v) => v[key] ?? null), e.better))

  const castsOf = (name: string) => slots[name]?.casts ?? [name]
  const byUse = new Set([...consumables, ...items].flatMap(castsOf))
  const cast = [...new Set([ours, ...sides].flatMap((s) => Object.keys(s.pull.casts)))]
  const uses = (s: Side, name: string) => castsOf(name).reduce((n, spell) => n + (s.pull.casts[spell] ?? 0), 0)
  const casters = (name: string) => sides.filter((s) => uses(s, name) > 0).length
  const usage = (kind: RowKind, names: string[]) => names.filter((n) => castsOf(n).some((s) => cast.includes(s))).map((n) =>
    row(kind, n, uses(ours, n), sides.map((s) => uses(s, n)), null, casters(n)))

  return {
    rows: [
      ...score,
      ...extraRows(true),
      ...cast.filter((s) => !byUse.has(s) && !hidden.includes(s)).map((s) =>
        row('casts', s, perMinute(ours, s), sides.map((side) => perMinute(side, s)), null, casters(s)))
        // A spell neither the pull nor most of the kills cast says nothing.
        .filter((r) => r.pull || r.median),
      ...usage('item', items),
      ...usage('consumable', consumables),
      row('boss_dps', '', shownDamage(ours.pull, spec).dps, sides.map((s) => shownDamage(s.pull, spec).dps), 'up'),
      row('item_level', '', ours.pull.item_level, sides.map((s) => s.pull.item_level), 'up'),
      ...extraRows(false),
    ],
    used,
    dropped,
  }
}

function tierOf(row: Row, kills: number, rules: CompareRules): Note['tier'] | null {
  const { kind, key, pull, median } = row
  if (pull === null || median === null) return null
  const most = row.kills > kills / 2
  if (kind === 'casts' && rules.cast_at_all.includes(key)) {
    if (!most || pull > median / 2) return null
    return pull === 0 ? 'WATCH' : 'INFO'
  }
  if (kind === 'consumable' || kind === 'item') return rules.used_at_all.includes(key) && most && pull === 0 ? 'INFO' : null
  const steps = kind === 'score' || kind === 'casts' || kind === 'extra' ? rules.steps[kind][key] : undefined
  if (!steps) return null
  // 0.8 - 0.7 is just under 0.1, and a step is reached at exactly its value.
  const behind = (row.better === 'down' ? pull - median : median - pull) + 1e-9
  return behind >= steps[1] ? 'WATCH' : behind >= steps[0] ? 'INFO' : null
}

/** The gaps worth a note, WATCH first, each tier in row order (D9, D12). */
export function notes({ rows, used }: Comparison, { rules }: ComparableSpec): Note[] {
  const all = rows.flatMap((row) => {
    const tier = tierOf(row, used.length, rules.spec.compare)
    return tier ? [{ tier, row }] : []
  })
  return [...all.filter((n) => n.tier === 'WATCH'), ...all.filter((n) => n.tier === 'INFO')]
}
