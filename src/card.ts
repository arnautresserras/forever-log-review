// What a pull card shows, from the report, the findings and the rules (plan 004 T06).
// Pure: no Preact, no DOM.
import { ownReport } from './core/build.ts'
import type { Report, SharedPull } from './core/shared.ts'
import { f1, times } from './format.ts'
import { bandOf, type Band } from './specs/score.ts'
import type { CardCtx, Finding, SharedTimeline, Spec, Tier } from './specs/spec.ts'
import { TIERS } from './summary.ts'
import { feignSpans, newLives, timelineView, type TimelineView } from './timeline.ts'

// A `spell` part shows as its icon and name.
export type Part = string | { strong: string; bad?: boolean } | { spell: string }
export type Text = Part[]

export interface CardKpi { label: string; icon?: string; value: string; of?: string; bad?: boolean }

export interface RecapRow { dt: string; ability: string; amount: string; tag: string; avoidable: boolean }
export interface DeathEvidence { at: number; title: string | undefined; text: Text; recap: RecapRow[] }
export interface HitRow { ability: string; me: number; median: string; max: number; bad: boolean }

// A spec's own evidence. The first cell of a row is its header; `class` holds the cell's CSS classes.
export type Cell = { class: string } & (
  | { text: string; dim?: boolean }
  | { chip: Tier; text: string }
  | { spells: { name: string; bad: boolean }[] }
)
export interface Table { class: string; columns: { label: string; left?: boolean }[]; rows: Cell[][] }

// Rows under a heading in the card's "Not judged" table.
export interface FactGroup { title: string; rows: { label: string; icon: string; value: string }[] }

export interface Article {
  tier: Tier
  kind: string
  // What the finding is about in this pull: the spells involved, else the rule's own icon.
  icons: string[]
  title: string
  body: Text[]
  table?: Table
  deaths?: DeathEvidence[]
  hits?: HitRow[]
}

// One row of a group's hover panel: your value, the sim's, and the points earned (plan 008 T06 mock).
// A skipped item has no `of` and no band.
export interface ScoreItemView {
  label: string
  icon: string
  value: string
  baseline: string
  points: string
  of: string | undefined
  band: Band | undefined
}
// `pct` is the group's points as a % of its `of`, the bar's fill. A group with every item skipped has no `of`,
// `pct` or band.
export interface ScoreGroupView { label: string; points: string; of: string | undefined; pct: number | undefined; band: Band | undefined; items: ScoreItemView[] }
export type CardScore =
  | { value: string; band: Band; groups: ScoreGroupView[] }
  | { value: '—'; note: 'Too short to score'; alive: string; needs: string }

export interface Card {
  score: CardScore
  prev: number | undefined
  next: number | undefined
  position: string
  title: string
  outcome: string
  tiers: Record<Tier, number>
  kpis: CardKpi[]
  aliveNote: string
  timeline: TimelineView
  articles: Article[]
  uptimes: { aura: string; value: string; width: number; line: boolean; bad: boolean }[]
  lineAt: number | undefined
  share: { ability: string; value: string; width: number }[]
  passed: { label: string; icon: string }[]
  facts: FactGroup[]
}

// timelines[pull - 1] is undefined for a pull saved before timelines were stored (plan 007 D3).
export interface CardInput { report: Report; findings: Finding[]; spec: Spec; pull: number; timelines?: (object | undefined)[] }

function lifeLine(p: SharedPull, newLife: string): string {
  const end = p.kill ? 'kill' : 'wipe'
  if (!p.deaths.length) return 'survived'
  const died = p.deaths.length === 1 ? `died at ${f1(p.deaths[0].at_s)} s` : `died ${times(p.deaths.length)}`
  const rezzes = newLives(p.alive_segments, feignSpans(p)).length
  const rez = rezzes > 0 ? `, ${newLife}${rezzes > 1 ? ` ${times(rezzes)}` : ''}` : ''
  const aliveAtEnd = p.alive_segments[p.alive_segments.length - 1][1] > p.deaths[p.deaths.length - 1].at_s
  return `${died}${rez}, ${aliveAtEnd ? 'alive' : 'dead'} at the ${end}`
}

const ofText = (of: number) => f1(of).replace(/\.0$/, '')

function scoreView(p: SharedPull, { rules, scorePull, card }: Spec): CardScore {
  const { groups, min_alive_s } = rules.spec.score
  const s = scorePull(p, rules)
  if (s.score === null) return { value: '—', note: 'Too short to score', alive: `${f1(p.boss_s)} s`, needs: `${min_alive_s} s` }
  return {
    value: String(s.score),
    band: bandOf(s.score, rules),
    groups: s.groups.map((g) => {
      const fmt = card.scoreFormats[g.group]
      const pct = g.of > 0 ? (g.points / g.of) * 100 : undefined
      return {
        label: groups[g.group].label,
        ...(pct === undefined
          ? { points: '—', of: undefined, pct, band: undefined }
          : { points: f1(g.points), of: ofText(g.of), pct, band: bandOf(pct, rules) }),
        items: g.items.map((i) => ({
          label: groups[g.group].items[i.item].label,
          icon: groups[g.group].items[i.item].icon,
          baseline: fmt[i.item](i.baseline),
          ...(i.skipped
            ? { value: card.skippedItem, points: '—', of: undefined, band: undefined }
            : { value: fmt[i.item](i.value), points: f1(i.points), of: ofText(i.of), band: bandOf((i.points / i.of) * 100, rules) }),
        })),
      }
    }),
  }
}

// The label and icon of each checked rule that did not fire. INFO kinds are not pass/fail; with no stored
// spell IDs, ranks are not checked.
function passedLines({ p, rules, fired }: CardCtx, spec: Spec): Card['passed'] {
  const r = rules.spec.findings
  const unchecked = [...spec.card.unchecked(p), ...(p.cast_ids === null ? ['low-rank'] : [])]
  return Object.keys(spec.findings)
    .filter((k) => r[k].tier !== 'INFO' && !fired.has(k) && !unchecked.includes(k))
    .map((k) => ({ label: r[k].label, icon: r[k].icon }))
}

// Undefined for a pull in another build too; previous, next and the position skip those (plan 013 D12).
export function buildCard({ report: night, findings, spec, pull, timelines }: CardInput): Card | undefined {
  const { rules } = spec
  const report = ownReport(night, rules.spec)
  const i = report.pulls.findIndex((x) => x.pull === pull)
  if (i < 0) return undefined
  const p = report.pulls[i]
  const mine = findings.filter((f) => f.pull === pull)
  const fired = new Map(mine.map((f) => [f.kind, f]))
  const c: CardCtx = { p, rules, report, findings, fired }

  const articles = TIERS.flatMap((tier) =>
    Object.keys(spec.findings).flatMap((kind): Article[] => {
      const f = fired.get(kind)
      const built = f?.tier === tier ? spec.card.articles[kind](c, f) : undefined
      return built ? [{ tier, kind, icons: [rules.spec.findings[kind].icon], ...built }] : []
    }),
  )

  const line = spec.card.uptimeLine(rules)
  const lineAt = 'min_pct' in line ? line.min_pct : undefined
  const lineFired = 'finding' in line && fired.has(line.finding)
  const damage = spec.damage?.(p) ?? { dps: p.boss_dps_alive, share: p.damage_share }
  const shares = Object.entries(damage.share)
  const top = Math.max(0, ...shares.map(([, v]) => v))

  return {
    score: scoreView(p, spec),
    prev: report.pulls[i - 1]?.pull,
    next: report.pulls[i + 1]?.pull,
    position: `${i + 1} of ${report.pulls.length}`,
    title: `Pull ${p.pull} · ${p.encounter}`,
    outcome: `${p.kill ? 'Kill' : 'Wipe'} at ${f1(p.duration_s)} s · ${lifeLine(p, spec.card.newLife.outcome)}`,
    tiers: Object.fromEntries(TIERS.map((t) => [t, mine.filter((f) => f.tier === t).length])) as Record<Tier, number>,
    kpis: [
      { label: 'DPS while alive', value: p.alive_s > 0 ? f1(damage.dps) : '—' },
      { label: 'Raid rank', value: `${p.raid_rank.rank}/${p.raid_rank.of}` },
      ...spec.card.kpis(c),
    ],
    aliveNote: `${f1(p.alive_s)}/${f1(p.duration_s)} s`,
    timeline: timelineView(p, timelines?.[pull - 1] as SharedTimeline | undefined, spec),
    articles,
    uptimes: p.boss_s > 0
      ? rules.spec.uptime_auras.map((a) => {
          const u = p.uptime_pct[a] ?? 0
          const has = line.names.includes(a)
          return { aura: a, value: `${f1(u)}%`, width: Math.min(u, 100), line: has && lineAt !== undefined, bad: has && (lineAt === undefined ? lineFired : u < lineAt) }
        })
      : [],
    lineAt,
    share: shares.map(([ability, v]) => ({ ability, value: `${f1(v)}%`, width: top ? (v / top) * 100 : 0 })),
    passed: passedLines(c, spec),
    facts: spec.card.facts?.(c) ?? [],
  }
}
