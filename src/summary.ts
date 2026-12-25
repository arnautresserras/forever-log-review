// What the night summary shows, from the report, the findings and the rules (plan 004 D7).
// Pure: no Preact, no DOM.
import { ownReport } from './core/build.ts'
import type { LeftOutReason } from './core/pull.ts'
import type { EncounterRules } from './core/rules.ts'
import type { Report, SharedPull } from './core/shared.ts'
import { snippetLine, type UnclassifiedEncounter, type UnclassifiedSpell } from './core/unclassified.ts'
import { and, f1, mean, plural, sum } from './format.ts'
import { scoreValue, type LastNight, type ScoreValue } from './history.ts'
import type { LeftOutPull } from './review.ts'
import { bandOf, meanScore, type Band } from './specs/score.ts'
import { shownDamage, limitNames, lineOf, type Finding, type Kpi, type Spec, type Tier } from './specs/spec.ts'
import { feignSpans } from './timeline.ts'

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
  spec: Spec
  source: (encounterId: string, encounter: string) => Source
  startedAt?: number
  previous?: Map<string, LastNight>
  // The night's left-out pulls (plan 009 D7); none for a night reopened from History.
  leftOut?: LeftOutPull[]
  // The log's zone name of each of `report.pulls` (plan 010 D1).
  zones?: (string | undefined)[]
}

export interface Trend { from: string; to: string; arrow: '↑' | '↓' | '='; worse: boolean }

export interface FindingRow {
  kind: string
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
  feigns: { left: number; width: number; title: string }[]
  alive: string
  dps: string
  rank: string
  uptimes: { value: string; bad: boolean }[]
  casts: string
  possible: string
  diedTo: DiedTo
  tiers: Record<Tier, number>
}

export type DiedTo = { ability: string; at: string } | undefined

// A pull in another build: shown, never judged (plan 013 D12).
export interface OtherRow { pull: number; build: string; diedTo: DiedTo; avoidable: number }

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
  // The pulls in the spec's own build, like everything below but `rows` and `unclassified`.
  pulls: number[]
  span: string
  axis: number[]
  halves: string | undefined
  lastNight: string | undefined
  kpis: Kpi[]
  score: ScoreRow
  chart: { pull: number; tiers: Record<Tier, number> }[]
  // Empty, as `kpis`, with no pull in the spec's own build.
  tables: TierTable[]
  uptimeAuras: string[]
  castsSpell: string
  castsLabel: string
  rows: (PullRow | OtherRow)[]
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
  // Empty when no pull was reviewed.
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

const span = (ns: number[]) => (ns.length === 1 ? `${ns[0]}` : `${ns[0]}–${ns.at(-1)}`)
const pullRange = (ns: number[]) => ns.length === 0 ? '' : `${ns.length === 1 ? 'Pull' : 'Pulls'} ${span(ns)}`

// A night's instances in pull order: the log's zone, else the rules file's instance (plan 010 D3).
export function nightName(
  pulls: { zone: string | undefined; encounterId: string; encounter: string }[],
  source: (id: string, name: string) => Source,
): string {
  const names = pulls.map((p) => p.zone ?? source(p.encounterId, p.encounter)?.instance).filter((n) => n !== undefined)
  return names.length ? and([...new Set(names)]) : 'Raid night'
}

function halvesOf<T>(xs: T[]): [T[], T[]] {
  const cut = Math.ceil(xs.length / 2)
  return [xs.slice(0, cut), xs.slice(cut)]
}

function trendOf(kind: string, pulls: SharedPull[], { findings, rules }: Spec): Trend | undefined {
  if (pulls.length < 2) return undefined
  const { trend } = findings[kind]
  const rule = rules.spec.findings[kind]
  const [a, b] = halvesOf(pulls).map((h) => h.map((p) => trend.of(p, rule, rules)).filter((v) => v !== undefined))
  if (!a.length || !b.length) return undefined
  const from = mean(a)
  const to = mean(b)
  const fmt = (x: number) => `${f1(x)}${trend.unit}`
  const arrow = fmt(to) === fmt(from) ? '=' : to > from ? '↑' : '↓'
  const worse = rule.tier !== 'INFO' && arrow !== '=' && (arrow === '↑') !== (trend.better === 'up')
  return { from: fmt(from), to: fmt(to), arrow, worse }
}

function row(kind: string, pulls: SharedPull[], fired: Set<string>, spec: Spec, prev: LastNight | undefined): FindingRow {
  const rule = spec.rules.spec.findings[kind]
  const strip = pulls.map((p) => ({ pull: p.pull, hit: fired.has(`${p.pull}:${kind}`) }))
  return {
    kind,
    label: rule.label,
    icon: rule.icon,
    strip,
    fired: strip.filter((s) => s.hit).length,
    evidence: spec.findings[kind].evidence(pulls, rule, spec.rules),
    trend: trendOf(kind, pulls, spec),
    last: prev && (prev.fired[kind] === null ? '—' : `${prev.fired[kind] ?? 0}/${prev.pulls}`),
  }
}

const pullList = (ns: number[]) => `${ns.length === 1 ? 'pull' : 'pulls'} ${ns.join(', ')}`

function scoreRow(pulls: SharedPull[], spec: Spec, prev: LastNight | undefined): ScoreRow {
  const spark = pulls.map((p) => {
    const score = spec.scorePull(p, spec.rules).score
    return { pull: p.pull, score, band: score === null ? undefined : bandOf(score, spec.rules) }
  })
  const scored = spark.flatMap((s) => (s.score === null ? [] : [{ pull: s.pull, score: s.score }]))
  const night = meanScore(pulls, spec)
  const at = (v: number) => pullList(scored.filter((s) => s.score === v).map((s) => s.pull))
  const hi = Math.max(...scored.map((s) => s.score))
  const lo = Math.min(...scored.map((s) => s.score))

  const [a, b] = halvesOf(pulls).map((h) => meanScore(h, spec))
  const trend: Trend | undefined =
    pulls.length >= 2 && a !== null && b !== null
      ? { from: String(a), to: String(b), arrow: a === b ? '=' : b > a ? '↑' : '↓', worse: b < a }
      : undefined

  const d = night !== null && prev && prev.score !== null ? night - prev.score : undefined
  return {
    night: scoreValue(night, spec),
    delta: d === undefined ? undefined : { text: d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0', sign: d > 0 ? 'up' : d < 0 ? 'down' : 'same' },
    spark,
    scored: scored.length,
    evidence: scored.length ? `best ${hi} (${at(hi)}), worst ${lo} (${at(lo)})` : 'no pull long enough to score',
    trend,
    last: prev && scoreValue(prev.score, spec),
  }
}

function tierCounts(findings: Finding[]): Record<Tier, number> {
  return Object.fromEntries(TIERS.map((t) => [t, findings.filter((f) => f.tier === t).length])) as Record<Tier, number>
}

const diedTo = (p: SharedPull): DiedTo =>
  p.died_at_s === null ? undefined : { ability: p.deaths[0]?.killing_blow?.ability ?? 'unknown', at: `${f1(p.died_at_s)} s` }

const otherRow = (p: SharedPull, build: string): OtherRow =>
  ({ pull: p.pull, build, diedTo: diedTo(p), avoidable: sum(Object.values(p.avoidable_hits).map((h) => h.me)) })

function pullRow(p: SharedPull, findings: Finding[], spec: Spec): PullRow {
  const { summary, rules } = spec
  const mine = findings.filter((f) => f.pull === p.pull)
  const auras = summary.auras(rules)
  const isBad = (aura: string, pct: number) => 'finding' in auras ? mine.some((f) => f.kind === auras.finding) : pct < (lineOf(auras, aura) ?? 0)
  const spell = summary.castSpell(rules)
  const { casts, possible } = summary.castCounts?.of(p, rules) ?? { casts: p.casts_on_boss[spell], possible: p.possible[spell] ?? 0 }
  const bar = (a: number, b: number) => ({ left: (a / p.duration_s) * 100, width: ((b - a) / p.duration_s) * 100 })
  return {
    pull: p.pull,
    segments: p.alive_segments.map(([a, b]) => bar(a, b)),
    feigns: feignSpans(p).map((x) => ({ ...bar(x.from, x.to), title: x.title })),
    alive: `${f1(p.alive_s)}/${f1(p.duration_s)} s`,
    dps: p.alive_s === 0 ? '—' : f1(shownDamage(p, spec).dps),
    rank: `${p.raid_rank.rank}/${p.raid_rank.of}`,
    uptimes: limitNames(auras).map((a) => {
      const u = p.uptime_pct[a]
      return p.boss_s === 0 || u === undefined ? { value: '—', bad: false } : { value: f1(u), bad: isBad(a, u) }
    }),
    casts: String(casts),
    possible: `≤${possible}`,
    diedTo: diedTo(p),
    tiers: tierCounts(mine),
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

function outcome(pulls: SharedPull[]): string {
  const kills = pulls.filter((p) => p.kill).length
  const wipes = pulls.length - kills
  return [plural(pulls.length, 'pull'), kills && plural(kills, 'kill'), wipes && plural(wipes, 'wipe')]
    .filter(Boolean)
    .join(', ')
}

// `all` holds the boss's pulls in any build, `pulls` those in the spec's own (plan 013 D12).
function section(id: string, all: SharedPull[], pulls: SharedPull[], input: SummaryInput): BossSection {
  const { findings, report, spec } = input
  const prev = input.previous?.get(id)
  const nums = pulls.map((p) => p.pull)
  const mine = findings.filter((f) => nums.includes(f.pull))
  const fired = new Set(mine.map((f) => `${f.pull}:${f.kind}`))
  const byPull = (n: number) => mine.filter((f) => f.pull === n)
  const fixKinds = nums.map((n) => byPull(n).filter((f) => f.tier === 'FIX').length)

  const alive = sum(pulls.map((p) => p.alive_s))
  const duration = sum(pulls.map((p) => p.duration_s))
  const died = pulls.filter((p) => p.died_at_s !== null)
  const kpis: Kpi[] = pulls.length === 0 ? [] : [
    { label: 'Pulls with a FIX', value: `${fixKinds.filter((n) => n > 0).length}/${pulls.length}` },
    { label: 'Alive', value: `${duration ? Math.round((alive / duration) * 100) : 0}%` },
    { label: 'Died', value: `${died.length}/${plural(pulls.length, 'pull')}` },
    ...spec.summary.kpis(pulls, spec.rules),
    { label: 'Raid rank', value: `#1 in ${pulls.filter((p) => p.raid_rank.rank === 1).length}` },
  ]

  const halves = halvesOf(nums)

  return {
    encounterId: id,
    encounter: all[0].encounter,
    note: outcome(all),
    pulls: nums,
    span: pullRange(nums),
    axis: nums.length ? [...new Set([nums[0], nums[(nums.length - 1) >> 1], nums.at(-1) as number])] : [],
    halves: nums.length >= 2 ? `${pullRange(halves[0])} → ${span(halves[1])}` : undefined,
    lastNight:
      prev && new Date(`${prev.night}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
    kpis,
    score: scoreRow(pulls, spec, prev),
    chart: nums.map((n) => ({ pull: n, tiers: tierCounts(byPull(n)) })),
    tables: pulls.length === 0 ? [] : TIERS.map((tier) => {
      const rows = Object.keys(spec.findings).filter((k) => spec.rules.spec.findings[k].tier === tier).map((k) => row(k, pulls, fired, spec, prev))
      return { tier, fired: rows.filter((r) => r.fired > 0).length, rows }
    }),
    uptimeAuras: limitNames(spec.summary.auras(spec.rules)),
    castsSpell: spec.summary.castSpell(spec.rules),
    castsLabel: spec.summary.castCounts?.label ?? `${spec.summary.castSpell(spec.rules)} casts`,
    rows: all.map((p) => (pulls.includes(p) ? pullRow(p, mine, spec) : otherRow(p, report.builds[report.pulls.indexOf(p)]!.tree))),
    unclassified: unclassifiedOf(input.unclassified.find((u) => u.encounterId === id), id, input.source(id, all[0].encounter)),
  }
}

export function buildSummary(input: SummaryInput): Summary {
  const { report, spec } = input
  const groups = new Map<string, SharedPull[]>()
  for (const p of report.pulls) groups.set(p.encounter_id, [...(groups.get(p.encounter_id) ?? []), p])
  const own = ownReport(report, spec.rules.spec).pulls
  const sections = [...groups].map(([id, pulls]) => section(id, pulls, own.filter((p) => p.encounter_id === id), input))

  const date =
    input.startedAt === undefined
      ? undefined
      : new Date(input.startedAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

  return {
    eyebrow: `Night summary · ${spec.rules.spec.spec}`,
    title: nightName(report.pulls.map((p, i) => ({ zone: input.zones?.[i], encounterId: p.encounter_id, encounter: p.encounter })), input.source),
    sub: [date, outcome(report.pulls)].filter(Boolean).join(' · '),
    overview: sections.map((s) => {
      const pulls = groups.get(s.encounterId) as SharedPull[]
      return {
        encounterId: s.encounterId,
        encounter: s.encounter,
        pulls: pulls.length,
        kills: pulls.filter((p) => p.kill).length,
        score: s.score.night,
        delta: s.score.delta,
        tiers: s.tables.map((t) => ({ tier: t.tier, fired: t.fired, of: t.rows.length })),
      }
    }),
    sections,
    leftOut: leftOutRows(input.leftOut ?? []),
  }
}
