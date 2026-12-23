// What a pull card shows, from the report, the findings and the rules (plan 004 T06).
// Pure: no Preact, no DOM. The wait table reads the pull directly.
import { encounterRules, tagOf } from './core/rules.ts'
import type { Report as SharedReport } from './core/shared.ts'
import { and, f1, plural, range } from './format.ts'
import type { FindingKind } from './specs/deep-sub/findings.ts'
import type { Pull, Report } from './specs/deep-sub/report.ts'
import type { Rules } from './specs/deep-sub/rules.ts'
import { scorePull, type ItemValues, type ScoreGroupKey } from './specs/deep-sub/score.ts'
import type { Timeline } from './specs/deep-sub/timeline.ts'
import { bandOf, type Band, type BaseScoreRules } from './specs/score.ts'
import { excessHits, lowRankCasts } from './specs/shared-findings.ts'
import type { Finding, Tier } from './specs/spec.ts'
import { TIERS } from './summary.ts'
import { timelineView, type TimelineView } from './timeline.ts'

// A `spell` part shows as its icon and name.
export type Part = string | { strong: string; bad?: boolean } | { spell: string }
export type Text = Part[]

export interface CardKpi { label: string; icon?: string; value: string; of?: string; bad?: boolean }

export interface RecapRow { dt: string; ability: string; amount: string; tag: string; avoidable: boolean }
export interface DeathEvidence { at: number; title: string | undefined; text: Text; recap: RecapRow[] }
export interface HitRow { ability: string; me: number; median: string; max: number; bad: boolean }

export interface Article {
  tier: Tier
  kind: FindingKind
  // What the finding is about in this pull: the spells involved, else the rule's own icon.
  icons: string[]
  title: string
  body: Text[]
  waits?: boolean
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
// `pct` is the group's points as a % of its `of`, the bar's fill.
export interface ScoreGroupView { label: string; points: string; of: string; pct: number; band: Band; items: ScoreItemView[] }
export type CardScore =
  | { value: string; band: Band; groups: ScoreGroupView[] }
  | { value: '—'; note: 'Too short to score'; alive: string; needs: string }

export interface Card {
  pull: Pull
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
  // Thresholds the wait table highlights against.
  readyCp: number
  waitFix: number
  waitNear: [number, number]
  uptimes: { aura: string; value: string; width: number; line: boolean; bad: boolean }[]
  lineAt: number
  share: { ability: string; value: string; width: number }[]
  passed: { label: string; icon: string }[]
}

// timelines[pull - 1] is undefined for a pull saved before timelines were stored (plan 007 D3).
export interface CardInput { report: SharedReport; findings: Finding[]; rules: Rules; pull: number; timelines?: (object | undefined)[] }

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

function waitsArticle(c: Ctx, f: Finding): Built {
  const { fired, dm, cp } = c
  const held = fired.get('dm-wait')
  const title =
    held && fired.has('rupture-while-dm-ready')
      ? `${dm} held ${f1(held.value ?? 0)} s at ${cp}+ CP, and Rupture was cast meanwhile`
      : f.kind === 'dm-wait'
        ? `${dm} held ${f1(f.value ?? 0)} s at ${cp}+ CP`
        : `Rupture cast while ${dm} was ready`
  return {
    title,
    icons: fired.has('rupture-while-dm-ready') ? [dm, c.rules.spec.findings['rupture-while-dm-ready'].icon] : [dm],
    body: [],
    waits: true,
  }
}

function deathEvidence(c: Ctx): DeathEvidence[] {
  const { p, rules } = c
  const enc = encounterRules(rules, p.encounter_id, p.encounter)
  const tag = (h: Pull['deaths'][number]['recap'][number]) => tagOf(enc, h.spell_id, h.ability)
  const qualifying = p.deaths.filter((d) => d.recap.some((h) => tag(h) === 'avoidable'))
  return qualifying.map((d) => {
    const kb = d.killing_blow
    const text: Text = kb
      ? ['Killing blow: ', { spell: kb.ability }, `, ${thousands(kb.amount)} damage, ${f1(-(d.recap.at(-1)?.dt ?? 0))} s before death.`]
      : ['No creature damage in the recap.']
    return {
      at: d.at_s,
      title: qualifying.length > 1 ? `Death at ${f1(d.at_s)} s` : undefined,
      text,
      recap: d.recap.map((h) => ({
        dt: `${f1(h.dt)} s`,
        ability: h.ability,
        amount: thousands(h.amount),
        tag: tag(h) ?? (h.spell_id === null ? 'melee' : 'unclassified'),
        avoidable: tag(h) === 'avoidable',
      })),
    }
  })
}

// Red marks the abilities the avoidable-hits finding counts, whichever article carries the table.
function hitRows({ p, rules }: Ctx): HitRow[] {
  const over = new Set(excessHits(p, rules.spec.findings['avoidable-hits']).map((h) => h.ability))
  return Object.entries(p.avoidable_hits).map(([ability, h]) => ({
    ability,
    me: h.me,
    median: f1(h.raid_median),
    max: h.raid_max,
    bad: over.has(ability),
  }))
}

type Built = Omit<Article, 'tier' | 'kind' | 'icons'> & { icons?: string[] }
type Build = (c: Ctx, f: Finding) => Built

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
    const deaths = deathEvidence(c)
    return {
      title: `Died ${deaths.length === 1 ? `at ${f1(deaths[0].at)} s` : times(f.count)} with avoidable damage first`,
      body: [],
      deaths,
      // The table is shown once: the avoidable-hits article has it when that finding fires.
      hits: c.fired.has('avoidable-hits') ? undefined : hitRows(c),
    }
  },
  'avoidable-hits': (c) => {
    const over = excessHits(c.p, c.rules.spec.findings['avoidable-hits'])
    return {
      icons: over.map((h) => h.ability),
      title:
        over.length === 1
          ? `${over[0].me} ${over[0].ability} hits, raid median ${over[0].median}`
          : `Avoidable hits above the raid: ${over.map((h) => h.ability).join(', ')}`,
      body: [],
      hits: hitRows(c),
    }
  },
  'tank-hit-while-tank-alive': ({ p }) => {
    const hits = p.tank_hits.filter((h) => h.tank_alive !== false)
    const abilities = [...new Set(hits.map((h) => h.ability))]
    return {
      icons: abilities,
      title: `Hit by ${and(abilities)} while a tank was up`,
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
    title: `Energy capped ${f1(f.value ?? 0)}% of ${p.add_segments.length ? 'the time on the boss' : 'alive time'}`,
    body: [[`${f1(p.energy_capped_s)} s capped of ${f1(p.boss_s)} s ${p.add_segments.length ? 'on the boss' : 'alive'}.` + (p.energy_wasted > 0 ? ` ${p.energy_wasted} energy wasted.` : '')]],
  }),
  'bleed-uptime': ({ p, rules }) => {
    const r = rules.spec.findings['bleed-uptime']
    const low = r.auras.filter((a) => (p.uptime_pct[a] ?? 0) < r.min_pct)
    return {
      icons: low,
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
    body: [Object.entries(p.cp_wasted).sort((a, b) => b[1] - a[1]).flatMap(([s, n], i): Part[] => [...(i ? [' · '] : []), { spell: s }, ` ${n}`])],
  }),
  'shank-late': ({ p, rules }, f) => {
    const r = rules.spec.findings['shank-late']
    const late = p.lateness_s[r.spell] ?? []
    return {
      title: `Mean ${r.spell} lateness ${f1(f.value ?? 0)} s`,
      body: [[`${plural(late.length, 'gap')}; worst ${f1(Math.max(...late))} s.`]],
    }
  },
  'casts-vs-possible': ({ p, rules }) => ({
    title: rules.spec.findings['casts-vs-possible'].label,
    body: [Object.keys(rules.spec.cooldowns_s).flatMap((s, i): Part[] => [...(i ? [' · '] : []), { spell: s }, ` ${p.casts_on_boss[s]}/≤${p.possible[s] ?? 0}`])],
  }),
  'low-rank': ({ p, rules }) => {
    const low = lowRankCasts(p, rules)
    const spells = [...new Set(low.map((l) => l.spell))]
    return {
      icons: spells,
      title: `Cast below top rank: ${and(spells)}`,
      body: low.map((l) => [
        { spell: l.spell },
        ` ${plural(l.count, 'cast')} at ID ${l.id}; top rank is ${l.top.join(' or ')}.`,
      ]),
    }
  },
  'add-time': ({ p }, f) => ({
    title: `${f1(f.value ?? 0)} s on adds`,
    body: [[`${p.add_units.join(', ')}. Left out of uptimes, Death Mark holds, possible casts, energy capping and the score.`]],
  }),
}

const kinds = Object.keys(builders) as FindingKind[]

const pct1 = (v: number) => `${f1(v)}%`
const ratio = (v: number) => `${Math.round(v * 100)}%`
const f2 = (v: number) => v.toFixed(2)
const ofText = (of: number) => f1(of).replace(/\.0$/, '')

// How each item's value and baseline read, as in the approved mock.
const formats: { [G in ScoreGroupKey]: Record<keyof ItemValues[G], (v: number) => string> } = {
  uptimes: { garrote_uptime: pct1, rupture_uptime: pct1, hemorrhage_uptime: pct1, death_mark_uptime: pct1, deadly_at_5: pct1 },
  cooldowns: { death_mark_use: ratio, shank_use: ratio },
  dm_timing: { held_4cp_per_min: f1, rupture_while_ready_per_min: f2, first_death_mark_s: f1 },
  waste: { energy_capped_pct: pct1, cp_wasted_per_min: f2 },
}

function scoreView(p: Pull, rules: Rules): CardScore {
  const r = rules.spec.score
  const s = scorePull(p, rules)
  if (s.score === null) return { value: '—', note: 'Too short to score', alive: `${f1(p.boss_s)} s`, needs: `${r.min_alive_s} s` }
  const { groups } = r as BaseScoreRules
  return {
    value: String(s.score),
    band: bandOf(s.score, rules),
    groups: s.groups.map((g) => {
      const fmt = formats[g.group as ScoreGroupKey] as Record<string, (v: number) => string>
      const pct = (g.points / g.of) * 100
      return {
        label: groups[g.group].label,
        points: f1(g.points),
        of: ofText(g.of),
        pct,
        band: bandOf(pct, rules),
        items: g.items.map((i) => ({
          label: groups[g.group].items[i.item].label,
          icon: groups[g.group].items[i.item].icon,
          baseline: fmt[i.item](i.baseline),
          ...(i.skipped
            ? { value: 'Crippling on', points: '—', of: undefined, band: undefined }
            : { value: fmt[i.item](i.value), points: f1(i.points), of: ofText(i.of), band: bandOf((i.points / i.of) * 100, rules) }),
        })),
      }
    }),
  }
}

// The label and icon of each checked rule that did not fire. INFO kinds are not pass/fail; with no boss
// time, energy and bleed uptime are not checked; with no stored spell IDs, ranks are not checked.
function passedLines({ p, rules, fired }: Ctx): Card['passed'] {
  const r = rules.spec.findings
  const unchecked: FindingKind[] = [
    ...(p.boss_s > 0 ? [] : (['energy-capped', 'bleed-uptime'] as const)),
    ...(p.cast_ids === null ? (['low-rank'] as const) : []),
  ]
  return kinds.filter((k) => r[k].tier !== 'INFO' && !fired.has(k) && !unchecked.includes(k)).map((k) => ({ label: r[k].label, icon: r[k].icon }))
}

export function buildCard({ report: shared, findings, rules, pull, timelines }: CardInput): Card | undefined {
  // Cards are Deep Sub's until the spec builds them (plan 012 T05).
  const report = shared as Report
  const i = report.pulls.findIndex((x) => x.pull === pull)
  if (i < 0) return undefined
  const p = report.pulls[i]
  const mine = findings.filter((f) => f.pull === pull)
  const fired = new Map(mine.map((f) => [f.kind as FindingKind, f]))
  const dm = rules.spec.findings['casts-vs-possible'].spell
  const c: Ctx = { p, rules, report, findings, fired, dm, cp: rules.spec.death_mark_ready_cp }
  const alive = p.alive_s > 0

  const articles: Article[] = TIERS.flatMap((tier) =>
    kinds
      .filter((k) => fired.get(k)?.tier === tier && !(k === 'rupture-while-dm-ready' && fired.has('dm-wait')))
      .map((k) => ({ tier, kind: k, icons: [rules.spec.findings[k].icon], ...builders[k](c, fired.get(k) as Finding) })),
  )

  const bleed = rules.spec.findings['bleed-uptime']
  const shares = Object.entries(p.damage_share)
  const top = Math.max(0, ...shares.map(([, v]) => v))

  return {
    pull: p,
    score: scoreView(p, rules),
    prev: report.pulls[i - 1]?.pull,
    next: report.pulls[i + 1]?.pull,
    position: `${i + 1} of ${report.pulls.length}`,
    title: `Pull ${p.pull} · ${p.encounter}`,
    outcome: `${p.kill ? 'Kill' : 'Wipe'} at ${f1(p.duration_s)} s · ${lifeLine(p)}`,
    tiers: Object.fromEntries(TIERS.map((t) => [t, mine.filter((f) => f.tier === t).length])) as Record<Tier, number>,
    kpis: [
      { label: 'DPS while alive', value: alive ? f1(p.boss_dps_alive) : '—' },
      { label: 'Raid rank', value: `${p.raid_rank.rank}/${p.raid_rank.of}` },
      { label: `First ${dm}`, icon: dm, value: p.casts[dm] ? `${f1(p.first_death_mark_s)} s` : 'none', bad: fired.has('late-first-dm') },
      { label: `${dm} casts`, icon: dm, value: String(p.casts_on_boss[dm]), of: p.boss_s > 0 ? ` / ≤${p.possible[dm] ?? 0}` : undefined },
    ],
    aliveNote: `${f1(p.alive_s)}/${f1(p.duration_s)} s`,
    timeline: timelineView(p, timelines?.[pull - 1] as Timeline | undefined, rules),
    articles,
    readyCp: rules.spec.death_mark_ready_cp,
    waitFix: rules.spec.findings['dm-wait'].min_s,
    waitNear: [rules.spec.findings['dm-wait-near'].min_s, rules.spec.findings['dm-wait-near'].max_s],
    uptimes: p.boss_s > 0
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
