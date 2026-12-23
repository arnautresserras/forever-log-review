// What the night summary shows, from the report, the findings and the rules (plan 004 D7).
// Pure: no Preact, no DOM.
import type { LeftOutReason } from './core/pull.ts'
import { encounterRules, tagOf, type EncounterRules } from './core/rules.ts'
import { snippetLine, type UnclassifiedEncounter, type UnclassifiedSpell } from './core/unclassified.ts'
import { scoreValue, type LastNight, type ScoreValue } from './history.ts'
import { excessHits, lowRankCasts, type Finding, type FindingKind } from './specs/deep-sub/findings.ts'
import type { Pull, Report } from './specs/deep-sub/report.ts'
import type { FindingRules, Rules, Tier } from './specs/deep-sub/rules.ts'
import { bandOf, meanScore, scorePull, type Band } from './specs/deep-sub/score.ts'
import type { LeftOutPull } from './review.ts'

export const TIERS: Tier[] = ['FIX', 'WATCH', 'INFO']

// `byName`: the file keys the encounter by its name, so its ID is not confirmed yet (plan 011 D7).
export type Source = { path: string; instance?: string; byName?: boolean } | undefined

export interface EncounterFile {
  // `id` is left out until a log shows it.
  instance?: { id?: number; name: string }
  encounters: Record<string, EncounterRules>
}

// The file that tags an encounter's abilities, as a repo path, and its instance name. `files` is keyed
// by path relative to src/. Looked up as encounterRules does: by ID, then by name.
export function sourceIn(files: Record<string, EncounterFile>, id: string, name: string): Source {
  const holding = (key: string) => Object.keys(files).sort().findLast((p) => key in files[p].encounters)
  const byId = holding(id)
  const path = byId ?? holding(name)
  if (path === undefined) return undefined
  return { path: path.replace(/^\.\.\//, ''), instance: files[path].instance?.name, byName: byId === undefined }
}

export interface SummaryInput {
  report: Report
  findings: Finding[]
  unclassified: UnclassifiedEncounter[]
  rules: Rules
  source: (encounterId: string, encounter: string) => Source
  startedAt?: number
  previous?: Map<string, LastNight>
  // The night's left-out pulls (plan 009 D7); none for a night reopened from History.
  leftOut?: LeftOutPull[]
  // The log's zone name of each of `report.pulls` (plan 010 D1).
  zones?: (string | undefined)[]
}

export interface Kpi { label: string; icon?: string; value: string }
export interface Trend { from: string; to: string; arrow: '↑' | '↓' | '='; worse: boolean }

export interface FindingRow {
  kind: FindingKind
  label: string
  icon: string
  strip: { pull: number; hit: boolean }[]
  fired: number
  evidence: string
  trend: Trend | undefined
  last: string | undefined
}

export interface TierTable { tier: Tier; fired: number; rows: FindingRow[] }

export interface PullRow {
  pull: number
  segments: { left: number; width: number }[]
  alive: string
  dps: string
  rank: string
  uptimes: { value: string; bad: boolean }[]
  casts: string
  possible: string
  diedTo: { ability: string; at: string } | undefined
  tiers: Record<Tier, number>
}

export interface Unclassified {
  spells: UnclassifiedSpell[]
  snippet: string
  target: string
  // The file keys the encounter by name; the log gives the ID to key it by.
  rekey: { from: string; to: string } | undefined
}

// The night's score row and tile (plan 008 D9). A pull too short to score is a gap in `spark`.
export interface ScoreRow {
  night: ScoreValue
  delta: { text: string; sign: 'up' | 'down' | 'same' } | undefined
  spark: { pull: number; score: number | null; band: Band | undefined }[]
  scored: number
  evidence: string
  trend: Trend | undefined
  last: ScoreValue | undefined
}

export interface BossSection {
  encounterId: string
  encounter: string
  note: string
  pulls: number[]
  span: string
  axis: number[]
  halves: string | undefined
  lastNight: string | undefined
  kpis: Kpi[]
  score: ScoreRow
  chart: { pull: number; tiers: Record<Tier, number> }[]
  tables: TierTable[]
  uptimeAuras: string[]
  castsSpell: string
  rows: PullRow[]
  unclassified: Unclassified | undefined
}

export interface LeftOutRow { key: number; encounter: string; time: string; reason: string }

// One row of the night's boss overview (plan 010 D4).
export interface OverviewRow {
  encounterId: string
  encounter: string
  pulls: number
  kills: number
  score: ScoreValue
  delta: ScoreRow['delta']
  tiers: { tier: Tier; fired: number; of: number }[]
}

export interface Summary {
  eyebrow: string
  title: string
  sub: string
  overview: OverviewRow[]
  sections: BossSection[]
  leftOut: LeftOutRow[]
}

// Plan 009 D1 reasons as shown on screen; the core knows only the codes.
const LEFT_OUT_LABELS: Record<LeftOutReason, string> = {
  'not-raid': 'not a raid pull',
  'no-roster': 'no raid roster in the log',
  'not-in-roster': "you weren't in this pull",
}

// Times are the log's own clock, which Facts store as UTC.
export const leftOutRows = (pulls: LeftOutPull[]): LeftOutRow[] =>
  pulls.map((l) => ({
    key: l.index,
    encounter: l.encounter,
    time: new Date(l.start * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }),
    reason: LEFT_OUT_LABELS[l.reason],
  }))

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => sum(xs) / xs.length
export const f1 = (x: number) => x.toFixed(1)
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
export const range = (xs: number[]) => {
  const lo = Math.min(...xs)
  const hi = Math.max(...xs)
  return lo === hi ? f1(lo) : `${f1(lo)}–${f1(hi)}`
}
const span = (ns: number[]) => (ns.length === 1 ? `${ns[0]}` : `${ns[0]}–${ns.at(-1)}`)
const pullRange = (ns: number[]) => `${ns.length === 1 ? 'Pull' : 'Pulls'} ${span(ns)}`
export const and = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

// A night's instances in pull order: the log's zone, else the rules file's instance (plan 010 D3).
export function nightName(
  pulls: { zone: string | undefined; encounterId: string; encounter: string }[],
  source: (id: string, name: string) => Source,
): string {
  const names = pulls.map((p) => p.zone ?? source(p.encounterId, p.encounter)?.instance).filter((n) => n !== undefined)
  return names.length ? and([...new Set(names)]) : 'Raid night'
}

// The pull holding the extreme of a per-pull value, first one on ties.
function extreme(pulls: Pull[], of: (p: Pull) => number | undefined, pick: (a: number, b: number) => boolean) {
  let best: { pull: number; value: number } | undefined
  for (const p of pulls) {
    const v = of(p)
    if (v !== undefined && (!best || pick(v, best.value))) best = { pull: p.pull, value: v }
  }
  return best
}

const capPct = (p: Pull) => (p.boss_s > 0 ? (p.energy_capped_s / p.boss_s) * 100 : undefined)
const addTime = (p: Pull) => p.alive_s - p.boss_s
const lowBleed = (p: Pull, r: FindingRules['bleed-uptime']) => {
  if (p.boss_s === 0) return undefined
  const ups = r.auras.map((a) => p.uptime_pct[a]).filter((u) => u !== undefined)
  return ups.length ? Math.min(...ups) : undefined
}
const meanLate = (p: Pull, spell: string) => {
  const late = p.lateness_s[spell] ?? []
  return late.length ? mean(late) : undefined
}
const avoidableAbility = (p: Pull, rules: Rules) => {
  const enc = encounterRules(rules, p.encounter_id, p.encounter)
  return (d: Pull['deaths'][number]) => d.recap.findLast((h) => tagOf(enc, h.spell_id, h.ability) === 'avoidable')?.ability
}
const mostOften = (names: string[]) => {
  const counts = new Map<string, number>()
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

interface KindView<K extends FindingKind> {
  evidence: (pulls: Pull[], r: FindingRules[K], ctx: Ctx) => string
  // The per-pull value the trend compares; higher means worse unless `better` is 'up'.
  trend: { of: (p: Pull, r: FindingRules[K], ctx: Ctx) => number | undefined; unit: string; better?: 'up' }
}

interface Ctx { rules: Rules }

const views: { [K in FindingKind]: KindView<K> } = {
  'dm-wait': {
    evidence: (pulls, r) => {
      const held = pulls.flatMap((p) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s).map((w) => ({ p, w })))
      if (!held.length) return 'no waits'
      const top = held.reduce((a, b) => (b.w.ready_4cp_s > a.w.ready_4cp_s ? b : a))
      return `${plural(held.length, 'wait')}; longest ${f1(top.w.ready_4cp_s)} s (pull ${top.p.pull})`
    },
    trend: { of: (p, r) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s).length, unit: '' },
  },
  'rupture-while-dm-ready': {
    evidence: (pulls) => {
      const waits = pulls.flatMap((p) => p.death_mark_waits)
      return `${waits.filter((w) => w.rupture_while_ready).length} of ${plural(waits.length, 'wait')}`
    },
    trend: { of: (p) => p.death_mark_waits.filter((w) => w.rupture_while_ready).length, unit: '' },
  },
  'late-first-dm': {
    evidence: (pulls) => {
      const best = extreme(pulls, (p) => p.first_death_mark_s, (a, b) => a < b)
      if (!best) return '—'
      return `${range(pulls.map((p) => p.first_death_mark_s))} s, best ${f1(best.value)} s (pull ${best.pull})`
    },
    trend: { of: (p) => p.first_death_mark_s, unit: ' s' },
  },
  'avoidable-death': {
    evidence: (pulls, _r, { rules }) => {
      const deaths = pulls.flatMap((p) => p.deaths.map(avoidableAbility(p, rules)))
      const avoidable = deaths.filter((a) => a !== undefined)
      const top = mostOften(avoidable)[0]
      return `${avoidable.length} of ${plural(deaths.length, 'death')}${top ? `; most often ${top[0]}` : ''}`
    },
    trend: { of: (p, _r, { rules }) => p.deaths.filter((d) => avoidableAbility(p, rules)(d) !== undefined).length, unit: '' },
  },
  'avoidable-hits': {
    evidence: (pulls, r) => {
      const over = pulls.flatMap((p) => excessHits(p, r).map((h) => ({ ...h, pull: p.pull })))
      if (!over.length) return 'none'
      const top = over.reduce((a, b) => (b.over > a.over ? b : a))
      return `${top.ability} ${top.me} (median ${top.median}, pull ${top.pull})`
    },
    trend: { of: (p, r) => sum(excessHits(p, r).map((h) => h.over)), unit: '' },
  },
  'tank-hit-while-tank-alive': {
    evidence: (pulls) => {
      const hits = pulls.flatMap((p) => p.tank_hits.filter((h) => h.tank_alive !== false).map((h) => h.ability))
      if (!hits.length) return 'no hits'
      return `${plural(hits.length, 'hit')}: ${mostOften(hits).map(([a, n]) => `${a} ${n}`).join(', ')}`
    },
    trend: { of: (p) => p.tank_hits.filter((h) => h.tank_alive !== false).length, unit: '' },
  },
  'deadly-drop-in-melee': {
    evidence: (pulls) => {
      const drops = pulls.flatMap((p) => p.deadly.drops)
      return `${drops.filter((d) => d.cause === 'in_melee').length} of ${plural(drops.length, 'drop')}`
    },
    trend: { of: (p) => p.deadly.drops.filter((d) => d.cause === 'in_melee').length, unit: '' },
  },
  'energy-capped': {
    evidence: (pulls) => {
      const worst = extreme(pulls, capPct, (a, b) => a > b)
      return worst ? `worst ${f1(worst.value)}% (pull ${worst.pull})` : '—'
    },
    trend: { of: capPct, unit: '%' },
  },
  'bleed-uptime': {
    evidence: (pulls, r) => {
      const low = extreme(pulls, (p) => lowBleed(p, r), (a, b) => a < b)
      if (!low) return '—'
      const p = pulls.find((x) => x.pull === low.pull) as Pull
      const aura = r.auras.find((a) => p.uptime_pct[a] === low.value)
      return `lowest ${f1(low.value)}% (${aura}, pull ${low.pull})`
    },
    trend: { of: lowBleed, unit: '%', better: 'up' },
  },
  'dm-wait-near': {
    evidence: (pulls, r) => {
      const n = sum(pulls.map((p) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s && w.ready_4cp_s < r.max_s).length))
      return plural(n, 'wait')
    },
    trend: { of: (p, r) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s && w.ready_4cp_s < r.max_s).length, unit: '' },
  },
  'wasted-cp': {
    evidence: (pulls) => {
      const by = new Map<string, number>()
      for (const p of pulls) for (const [s, n] of Object.entries(p.cp_wasted)) by.set(s, (by.get(s) ?? 0) + n)
      const total = sum([...by.values()])
      if (!total) return 'none'
      const parts = [...by].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${Math.round(n)}`)
      return `${Math.round(total)} CP: ${parts.join(', ')}`
    },
    trend: { of: (p) => sum(Object.values(p.cp_wasted)), unit: ' CP' },
  },
  'shank-late': {
    evidence: (pulls, r) => {
      const means = pulls.map((p) => meanLate(p, r.spell)).filter((m) => m !== undefined)
      return means.length ? `means ${range(means)} s per pull` : `no repeated ${r.spell} casts`
    },
    trend: { of: (p, r) => meanLate(p, r.spell), unit: ' s' },
  },
  'casts-vs-possible': {
    evidence: (pulls, r) => {
      const onBoss = pulls.filter((p) => p.boss_s > 0)
      const casts = sum(onBoss.map((p) => p.casts_on_boss[r.spell]))
      const possible = sum(onBoss.map((p) => p.possible[r.spell] ?? 0))
      return `${casts} of ≤${possible}`
    },
    trend: {
      of: (p, r) => (p.boss_s > 0 && p.possible[r.spell] ? (p.casts_on_boss[r.spell] / p.possible[r.spell]) * 100 : undefined),
      unit: '%',
      better: 'up',
    },
  },
  'low-rank': {
    evidence: (pulls, _r, { rules }) => {
      const known = pulls.filter((p) => p.cast_ids !== null)
      if (!known.length) return 'spell IDs not stored'
      const low = known.flatMap((p) => lowRankCasts(p, rules))
      if (!low.length) return 'all at top rank'
      const by = new Map<string, number>()
      for (const l of low) by.set(l.spell, (by.get(l.spell) ?? 0) + l.count)
      return `${plural(sum([...by.values()]), 'cast')}: ${[...by].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(', ')}`
    },
    trend: { of: (p, _r, { rules }) => (p.cast_ids === null ? undefined : sum(lowRankCasts(p, rules).map((l) => l.count))), unit: '' },
  },
  'add-time': {
    evidence: (pulls) => {
      const s = sum(pulls.map(addTime))
      return s > 0 ? `${f1(s)} s in ${plural(pulls.filter((p) => p.add_segments.length).length, 'pull')}` : 'none'
    },
    trend: { of: addTime, unit: ' s' },
  },
}

const kinds = Object.keys(views) as FindingKind[]

function halvesOf<T>(xs: T[]): [T[], T[]] {
  const cut = Math.ceil(xs.length / 2)
  return [xs.slice(0, cut), xs.slice(cut)]
}

function trendOf<K extends FindingKind>(kind: K, tier: Tier, pulls: Pull[], ctx: Ctx): Trend | undefined {
  if (pulls.length < 2) return undefined
  const view = views[kind]
  const rule = ctx.rules.spec.findings[kind]
  const [a, b] = halvesOf(pulls).map((h) => h.map((p) => view.trend.of(p, rule, ctx)).filter((v) => v !== undefined))
  if (!a.length || !b.length) return undefined
  const from = mean(a)
  const to = mean(b)
  const fmt = (x: number) => `${f1(x)}${view.trend.unit}`
  const arrow = fmt(to) === fmt(from) ? '=' : to > from ? '↑' : '↓'
  const worse = tier !== 'INFO' && arrow !== '=' && (arrow === '↑') !== (view.trend.better === 'up')
  return { from: fmt(from), to: fmt(to), arrow, worse }
}

function row<K extends FindingKind>(kind: K, pulls: Pull[], fired: Set<string>, ctx: Ctx, prev: LastNight | undefined): FindingRow {
  const rule = ctx.rules.spec.findings[kind]
  const view = views[kind]
  const strip = pulls.map((p) => ({ pull: p.pull, hit: fired.has(`${p.pull}:${kind}`) }))
  return {
    kind,
    label: rule.label,
    icon: rule.icon,
    strip,
    fired: strip.filter((s) => s.hit).length,
    evidence: view.evidence(pulls, rule, ctx),
    trend: trendOf(kind, rule.tier, pulls, ctx),
    last: prev && (prev.fired[kind] === null ? '—' : `${prev.fired[kind] ?? 0}/${prev.pulls}`),
  }
}

const pullList = (ns: number[]) => `${ns.length === 1 ? 'pull' : 'pulls'} ${ns.join(', ')}`

function scoreRow(pulls: Pull[], rules: Rules, prev: LastNight | undefined): ScoreRow {
  const spark = pulls.map((p) => {
    const score = scorePull(p, rules).score
    return { pull: p.pull, score, band: score === null ? undefined : bandOf(score, rules) }
  })
  const scored = spark.flatMap((s) => (s.score === null ? [] : [{ pull: s.pull, score: s.score }]))
  const night = meanScore(pulls, rules)
  const at = (v: number) => pullList(scored.filter((s) => s.score === v).map((s) => s.pull))
  const hi = Math.max(...scored.map((s) => s.score))
  const lo = Math.min(...scored.map((s) => s.score))

  const [a, b] = halvesOf(pulls).map((h) => meanScore(h, rules))
  const trend: Trend | undefined =
    pulls.length >= 2 && a !== null && b !== null
      ? { from: String(a), to: String(b), arrow: a === b ? '=' : b > a ? '↑' : '↓', worse: b < a }
      : undefined

  const d = night !== null && prev && prev.score !== null ? night - prev.score : undefined
  return {
    night: scoreValue(night, rules),
    delta: d === undefined ? undefined : { text: d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0', sign: d > 0 ? 'up' : d < 0 ? 'down' : 'same' },
    spark,
    scored: scored.length,
    evidence: scored.length ? `best ${hi} (${at(hi)}), worst ${lo} (${at(lo)})` : 'no pull long enough to score',
    trend,
    last: prev && scoreValue(prev.score, rules),
  }
}

function tierCounts(findings: Finding[]): Record<Tier, number> {
  return Object.fromEntries(TIERS.map((t) => [t, findings.filter((f) => f.tier === t).length])) as Record<Tier, number>
}

function pullRow(p: Pull, findings: Finding[], rules: Rules): PullRow {
  const bleed = rules.spec.findings['bleed-uptime']
  const spell = rules.spec.findings['casts-vs-possible'].spell
  const kb = p.deaths[0]?.killing_blow?.ability ?? 'unknown'
  return {
    pull: p.pull,
    segments: p.alive_segments.map(([a, b]) => ({ left: (a / p.duration_s) * 100, width: ((b - a) / p.duration_s) * 100 })),
    alive: `${f1(p.alive_s)}/${f1(p.duration_s)} s`,
    dps: p.alive_s === 0 ? '—' : f1(p.boss_dps_alive),
    rank: `${p.raid_rank.rank}/${p.raid_rank.of}`,
    uptimes: bleed.auras.map((a) => {
      const u = p.uptime_pct[a]
      return p.boss_s === 0 || u === undefined ? { value: '—', bad: false } : { value: f1(u), bad: u < bleed.min_pct }
    }),
    casts: String(p.casts_on_boss[spell]),
    possible: `≤${p.possible[spell] ?? 0}`,
    diedTo: p.died_at_s === null ? undefined : { ability: kb, at: `${f1(p.died_at_s)} s` },
    tiers: tierCounts(findings.filter((f) => f.pull === p.pull)),
  }
}

function unclassifiedOf(u: UnclassifiedEncounter | undefined, id: string, source: Source): Unclassified | undefined {
  if (!u?.spells.length) return undefined
  const where = `under "encounters" → "${source?.byName ? u.encounter : id}" → "abilities"`
  return {
    spells: u.spells,
    snippet: u.spells.map(snippetLine).join(',\n'),
    target: source ? `${source.path}, ${where}` : `a new file in rules/encounters/, ${where}`,
    rekey: source?.byName ? { from: u.encounter, to: id } : undefined,
  }
}

function outcome(pulls: Pull[]): string {
  const kills = pulls.filter((p) => p.kill).length
  const wipes = pulls.length - kills
  return [plural(pulls.length, 'pull'), kills && plural(kills, 'kill'), wipes && plural(wipes, 'wipe')]
    .filter(Boolean)
    .join(', ')
}

function section(id: string, pulls: Pull[], input: SummaryInput): BossSection {
  const { findings, rules } = input
  const ctx: Ctx = { rules }
  const prev = input.previous?.get(id)
  const nums = pulls.map((p) => p.pull)
  const mine = findings.filter((f) => nums.includes(f.pull))
  const fired = new Set(mine.map((f) => `${f.pull}:${f.kind}`))
  const byPull = (n: number) => mine.filter((f) => f.pull === n)
  const fixKinds = nums.map((n) => byPull(n).filter((f) => f.tier === 'FIX').length)

  const bleed = rules.spec.findings['bleed-uptime']
  const spell = rules.spec.findings['casts-vs-possible'].spell
  const alive = sum(pulls.map((p) => p.alive_s))
  const duration = sum(pulls.map((p) => p.duration_s))
  const died = pulls.filter((p) => p.died_at_s !== null)
  const waits = pulls.flatMap((p) => p.death_mark_waits)
  const kpis: Kpi[] = [
    { label: 'Pulls with a FIX', value: `${fixKinds.filter((n) => n > 0).length}/${pulls.length}` },
    { label: 'Alive', value: `${duration ? Math.round((alive / duration) * 100) : 0}%` },
    { label: 'Died', value: `${died.length}/${plural(pulls.length, 'pull')}` },
    { label: `${spell} waits`, icon: spell, value: String(waits.length) },
    { label: 'Raid rank', value: `#1 in ${pulls.filter((p) => p.raid_rank.rank === 1).length}` },
  ]

  const halves = halvesOf(nums)

  return {
    encounterId: id,
    encounter: pulls[0].encounter,
    note: outcome(pulls),
    pulls: nums,
    span: pullRange(nums),
    axis: [...new Set([nums[0], nums[(nums.length - 1) >> 1], nums.at(-1) as number])],
    halves: nums.length >= 2 ? `${pullRange(halves[0])} → ${span(halves[1])}` : undefined,
    lastNight:
      prev && new Date(`${prev.night}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
    kpis,
    score: scoreRow(pulls, rules, prev),
    chart: nums.map((n) => ({ pull: n, tiers: tierCounts(byPull(n)) })),
    tables: TIERS.map((tier) => {
      const rows = kinds.filter((k) => rules.spec.findings[k].tier === tier).map((k) => row(k, pulls, fired, ctx, prev))
      return { tier, fired: rows.filter((r) => r.fired > 0).length, rows }
    }),
    uptimeAuras: bleed.auras,
    castsSpell: spell,
    rows: pulls.map((p) => pullRow(p, mine, rules)),
    unclassified: unclassifiedOf(input.unclassified.find((u) => u.encounterId === id), id, input.source(id, pulls[0].encounter)),
  }
}

export function buildSummary(input: SummaryInput): Summary {
  const { report, rules } = input
  const groups = new Map<string, Pull[]>()
  for (const p of report.pulls) groups.set(p.encounter_id, [...(groups.get(p.encounter_id) ?? []), p])
  const sections = [...groups].map(([id, pulls]) => section(id, pulls, input))

  const date =
    input.startedAt === undefined
      ? undefined
      : new Date(input.startedAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

  return {
    eyebrow: `Night summary · ${rules.spec.spec}`,
    title: nightName(report.pulls.map((p, i) => ({ zone: input.zones?.[i], encounterId: p.encounter_id, encounter: p.encounter })), input.source),
    sub: [date, outcome(report.pulls)].filter(Boolean).join(' · '),
    overview: sections.map((s) => ({
      encounterId: s.encounterId,
      encounter: s.encounter,
      pulls: s.pulls.length,
      kills: (groups.get(s.encounterId) as Pull[]).filter((p) => p.kill).length,
      score: s.score.night,
      delta: s.score.delta,
      tiers: s.tables.map((t) => ({ tier: t.tier, fired: t.fired, of: t.rows.length })),
    })),
    sections,
    leftOut: leftOutRows(input.leftOut ?? []),
  }
}
