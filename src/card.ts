// What a pull card shows, from the report, the findings and the rules (plan 004 T06).
// Pure: no Preact, no DOM. The wait table reads the pull directly.
import { lowRankCasts, type Finding, type FindingKind } from './specs/deep-sub/findings.ts'
import type { Pull, Report } from './specs/deep-sub/report.ts'
import type { Rules, Tier } from './specs/deep-sub/rules.ts'
import type { Timeline } from './specs/deep-sub/timeline.ts'
import { and, f1, plural, range, TIERS } from './summary.ts'
import { timelineView, type TimelineView } from './timeline.ts'

export type Part = string | { strong: string; bad?: boolean }
export type Text = Part[]

export interface CardKpi { label: string; value: string; of?: string; bad?: boolean }

export interface RecapRow { dt: string; ability: string; amount: string; tag: string; avoidable: boolean }
export interface DeathEvidence { at: number; title: string | undefined; text: Text; recap: RecapRow[] }
export interface HitRow { ability: string; me: number; median: string; max: number; bad: boolean }

export interface Article {
  tier: Tier
  kind: FindingKind
  title: string
  body: Text[]
  waits?: boolean
  deaths?: DeathEvidence[]
  hits?: HitRow[]
}

export interface Card {
  pull: Pull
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
  // Thresholds the wait table highlights against.
  readyCp: number
  waitFix: number
  waitNear: [number, number]
  uptimes: { aura: string; value: string; width: number; line: boolean; bad: boolean }[]
  lineAt: number
  share: { ability: string; value: string; width: number }[]
  passed: string[]
}

// timelines[pull - 1] is undefined for a pull saved before timelines were stored (plan 007 D3).
export interface CardInput { report: Report; findings: Finding[]; rules: Rules; pull: number; timelines?: (Timeline | undefined)[] }

interface Ctx {
  p: Pull
  rules: Rules
  report: Report
  findings: Finding[]
  fired: Map<FindingKind, Finding>
  dm: string
  cp: number
}

const times = (n: number) => ['once', 'twice'][n - 1] ?? `${n} times`
const thousands = (n: number) => n.toLocaleString('en-GB')

function lifeLine(p: Pull): string {
  const end = p.kill ? 'kill' : 'wipe'
  if (!p.deaths.length) return 'survived'
  const died = p.deaths.length === 1 ? `died at ${f1(p.deaths[0].at_s)} s` : `died ${times(p.deaths.length)}`
  const rezzes = p.alive_segments.length - 1
  const rez = rezzes > 0 ? `, battle-rezzed${rezzes > 1 ? ` ${times(rezzes)}` : ''}` : ''
  const aliveAtEnd = p.alive_segments.length > p.deaths.length
  return `${died}${rez}, ${aliveAtEnd ? 'alive' : 'dead'} at the ${end}`
}

function waitsArticle(c: Ctx, f: Finding): Omit<Article, 'tier' | 'kind'> {
  const { fired, dm, cp } = c
  const held = fired.get('dm-wait')
  const title =
    held && fired.has('rupture-while-dm-ready')
      ? `${dm} held ${f1(held.value ?? 0)} s at ${cp}+ CP, and Rupture was cast meanwhile`
      : f.kind === 'dm-wait'
        ? `${dm} held ${f1(f.value ?? 0)} s at ${cp}+ CP`
        : `Rupture cast while ${dm} was ready`
  return { title, body: [], waits: true }
}

function deathEvidence(c: Ctx): DeathEvidence[] {
  const { p, rules } = c
  const abilities = rules.encounters[p.encounter_id]?.abilities ?? {}
  const tag = (id: number | null) => (id === null ? undefined : abilities[id]?.tag)
  const qualifying = p.deaths.filter((d) => d.recap.some((h) => tag(h.spell_id) === 'avoidable'))
  return qualifying.map((d) => {
    const kb = d.killing_blow
    const text: Text = kb
      ? ['Killing blow: ', { strong: kb.ability }, `, ${thousands(kb.amount)} damage, ${f1(-(d.recap.at(-1)?.dt ?? 0))} s before death.`]
      : ['No creature damage in the recap.']
    return {
      at: d.at_s,
      title: qualifying.length > 1 ? `Death at ${f1(d.at_s)} s` : undefined,
      text,
      recap: d.recap.map((h) => ({
        dt: `${f1(h.dt)} s`,
        ability: h.ability,
        amount: thousands(h.amount),
        tag: tag(h.spell_id) ?? (h.spell_id === null ? 'melee' : 'unclassified'),
        avoidable: tag(h.spell_id) === 'avoidable',
      })),
    }
  })
}

type Build = (c: Ctx, f: Finding) => Omit<Article, 'tier' | 'kind'>

// Key order is the order articles are listed in within a tier.
const builders: Record<FindingKind, Build> = {
  'dm-wait': waitsArticle,
  'rupture-while-dm-ready': waitsArticle,
  'late-first-dm': ({ p, report, findings, dm }, f) => {
    const boss = report.pulls.filter((x) => x.encounter_id === p.encounter_id)
    const late = findings.filter((x) => x.kind === 'late-first-dm' && boss.some((b) => b.pull === x.pull)).length
    return {
      // With no cast, the report puts the first one at the pull's end.
      title: p.casts[dm] ? `First ${dm} at ${f1(f.value ?? 0)} s` : `No ${dm} cast`,
      body: [[`Late in ${late} of ${plural(boss.length, 'pull')} on ${p.encounter} (${range(boss.map((b) => b.first_death_mark_s))} s).`]],
    }
  },
  'avoidable-death': (c, f) => {
    const { p } = c
    const deaths = deathEvidence(c)
    return {
      title: `Died ${deaths.length === 1 ? `at ${f1(deaths[0].at)} s` : times(f.count)} with avoidable damage first`,
      body: [],
      deaths,
      hits: Object.entries(p.avoidable_hits).map(([ability, h]) => ({
        ability,
        me: h.me,
        median: f1(h.raid_median),
        max: h.raid_max,
        bad: h.me > h.raid_median,
      })),
    }
  },
  'tank-hit-while-tank-alive': ({ p }) => {
    const hits = p.tank_hits.filter((h) => h.tank_alive !== false)
    return {
      title: `Hit by ${and([...new Set(hits.map((h) => h.ability))])} while a tank was up`,
      body: [[hits.map((h) => `${h.ability} at ${f1(h.at_s)} s`).join(' · ') + '.']],
    }
  },
  'deadly-drop-in-melee': ({ p, rules }, f) => {
    const drops: Part[] = p.deadly.drops.flatMap((x, i) => [
      ...(i ? [' · '] : []),
      x.cause === 'in_melee' ? { strong: `${f1(x.at)} s in melee`, bad: true } : `${f1(x.at)} s movement`,
      ` (${f1(x.off_s)} s off)`,
    ])
    return {
      title: rules.spec.findings['deadly-drop-in-melee'].label,
      body: [[`${f.count} of ${plural(p.deadly.drops.length, 'drop')} in melee: `, ...drops, '.']],
    }
  },
  'energy-capped': ({ p }, f) => ({
    title: `Energy capped ${f1(f.value ?? 0)}% of alive time`,
    body: [[`${f1(p.energy_capped_s)} s capped of ${f1(p.alive_s)} s alive.` + (p.energy_wasted > 0 ? ` ${p.energy_wasted} energy wasted.` : '')]],
  }),
  'bleed-uptime': ({ p, rules }) => {
    const r = rules.spec.findings['bleed-uptime']
    const low = r.auras.filter((a) => (p.uptime_pct[a] ?? 0) < r.min_pct)
    return {
      title: `Low bleed uptime: ${low.map((a) => `${a} ${f1(p.uptime_pct[a] ?? 0)}%`).join(', ')}`,
      body: [],
    }
  },
  'dm-wait-near': ({ p, rules, fired, dm, cp }, f) => {
    const r = rules.spec.findings['dm-wait-near']
    const near = p.death_mark_waits
      .map((w, i) => ({ i: i + 1, s: w.ready_4cp_s }))
      .filter((w) => w.s >= r.min_s && w.s < r.max_s)
    return {
      title: `${dm} held at ${cp}+ CP for ${r.min_s}–${r.max_s} s, ${times(f.count)}`,
      body: [[`${near.map((w) => `wait #${w.i}: ${f1(w.s)} s`).join(' · ')}.`]],
      waits: !fired.has('dm-wait') && !fired.has('rupture-while-dm-ready'),
    }
  },
  'wasted-cp': ({ p }, f) => ({
    title: `Wasted ${f.value ?? 0} combo ${f.value === 1 ? 'point' : 'points'}`,
    body: [[Object.entries(p.cp_wasted).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(', ') + '.']],
  }),
  'shank-late': ({ p, rules }, f) => {
    const r = rules.spec.findings['shank-late']
    const late = p.lateness_s[r.spell] ?? []
    return {
      title: `Mean ${r.spell} lateness ${f1(f.value ?? 0)} s`,
      body: [[`${plural(late.length, 'gap')}; worst ${f1(Math.max(...late))} s.`]],
    }
  },
  'ghostly-strike-late': ({ p, rules }, f) => {
    const spell = rules.spec.findings['ghostly-strike-late'].spell
    const late = (p.lateness_s[spell] ?? []).filter((s) => s > 0)
    return {
      title: `${spell} late ${times(f.count)}`,
      body: [[`${late.map((s) => `${f1(s)} s`).join(', ')} after its cooldown.`]],
    }
  },
  'casts-vs-possible': ({ p, rules }) => ({
    title: rules.spec.findings['casts-vs-possible'].label,
    body: [[Object.keys(rules.spec.cooldowns_s).map((s) => `${s} ${p.casts[s] ?? 0}/≤${p.possible[s] ?? 0}`).join(' · ') + '.']],
  }),
  'low-rank': ({ p, rules }) => {
    const low = lowRankCasts(p, rules)
    return {
      title: `Cast below top rank: ${and([...new Set(low.map((l) => l.spell))])}`,
      body: low.map((l) => [
        { strong: l.spell },
        ` ${plural(l.count, 'cast')} at ID ${l.id}; top rank is ${l.top.join(' or ')}.`,
      ]),
    }
  },
}

const kinds = Object.keys(builders) as FindingKind[]

// The label of each checked rule that did not fire. INFO kinds are not pass/fail; with no alive
// time, energy and bleed uptime are not checked; with no stored spell IDs, ranks are not checked.
function passedLines({ p, rules, fired }: Ctx): string[] {
  const r = rules.spec.findings
  const unchecked: FindingKind[] = [
    ...(p.alive_s > 0 ? [] : (['energy-capped', 'bleed-uptime'] as const)),
    ...(p.cast_ids === null ? (['low-rank'] as const) : []),
  ]
  return kinds.filter((k) => r[k].tier !== 'INFO' && !fired.has(k) && !unchecked.includes(k)).map((k) => r[k].label)
}

export function buildCard({ report, findings, rules, pull, timelines }: CardInput): Card | undefined {
  const i = report.pulls.findIndex((x) => x.pull === pull)
  if (i < 0) return undefined
  const p = report.pulls[i]
  const mine = findings.filter((f) => f.pull === pull)
  const fired = new Map(mine.map((f) => [f.kind, f]))
  const dm = rules.spec.findings['casts-vs-possible'].spell
  const c: Ctx = { p, rules, report, findings, fired, dm, cp: rules.spec.death_mark_ready_cp }
  const alive = p.alive_s > 0

  const articles: Article[] = TIERS.flatMap((tier) =>
    kinds
      .filter((k) => fired.get(k)?.tier === tier && !(k === 'rupture-while-dm-ready' && fired.has('dm-wait')))
      .map((k) => ({ tier, kind: k, ...builders[k](c, fired.get(k) as Finding) })),
  )

  const castDm = p.casts[dm] ?? 0
  const bleed = rules.spec.findings['bleed-uptime']
  const shares = Object.entries(p.damage_share)
  const top = Math.max(0, ...shares.map(([, v]) => v))

  return {
    pull: p,
    prev: report.pulls[i - 1]?.pull,
    next: report.pulls[i + 1]?.pull,
    position: `${i + 1} of ${report.pulls.length}`,
    title: `Pull ${p.pull} · ${p.encounter}`,
    outcome: `${p.kill ? 'Kill' : 'Wipe'} at ${f1(p.duration_s)} s · ${lifeLine(p)}`,
    tiers: Object.fromEntries(TIERS.map((t) => [t, mine.filter((f) => f.tier === t).length])) as Record<Tier, number>,
    kpis: [
      { label: 'DPS while alive', value: alive ? f1(p.boss_dps_alive) : '—' },
      { label: 'Raid rank', value: `${p.raid_rank.rank}/${p.raid_rank.of}` },
      { label: `First ${dm}`, value: castDm ? `${f1(p.first_death_mark_s)} s` : 'none', bad: fired.has('late-first-dm') },
      { label: `${dm} casts`, value: String(castDm), of: alive ? ` / ≤${p.possible[dm] ?? 0}` : undefined },
    ],
    aliveNote: `${f1(p.alive_s)}/${f1(p.duration_s)} s`,
    timeline: timelineView(p, timelines?.[pull - 1], rules),
    articles,
    readyCp: rules.spec.death_mark_ready_cp,
    waitFix: rules.spec.findings['dm-wait'].min_s,
    waitNear: [rules.spec.findings['dm-wait-near'].min_s, rules.spec.findings['dm-wait-near'].max_s],
    uptimes: alive
      ? rules.spec.uptime_auras.map((a) => {
          const u = p.uptime_pct[a] ?? 0
          const line = bleed.auras.includes(a)
          return { aura: a, value: `${f1(u)}%`, width: Math.min(u, 100), line, bad: line && u < bleed.min_pct }
        })
      : [],
    lineAt: bleed.min_pct,
    share: shares.map(([ability, v]) => ({ ability, value: `${f1(v)}%`, width: top ? (v / top) * 100 : 0 })),
    passed: passedLines(c),
  }
}
