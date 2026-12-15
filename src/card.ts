// What a pull card shows, from the report, the findings and the rules (plan 004 T06).
// Pure: no Preact, no DOM. The alive bar and the wait table read the pull directly.
import type { Finding, FindingKind } from './specs/deep-sub/findings.ts'
import type { Pull, Report } from './specs/deep-sub/report.ts'
import type { Rules, Tier } from './specs/deep-sub/rules.ts'
import { and, f1, plural, range, sum, TIERS } from './summary.ts'

export type Part = string | { strong: string; bad?: boolean }
export type Text = Part[]

export interface CardKpi { label: string; value: string; of?: string; bad?: boolean; sub: string }

export interface RecapRow { dt: string; ability: string; amount: string; tag: string; avoidable: boolean }
export interface DeathEvidence { at: number; title: string | undefined; text: Text; recap: RecapRow[]; note: string }
export interface HitRow { ability: string; me: number; median: string; max: number; bad: boolean }

export interface Article {
  tier: Tier
  kind: FindingKind
  title: string
  body: Text[]
  waits?: boolean
  deaths?: DeathEvidence[]
  hits?: HitRow[]
  notes: string[]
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
  articles: Article[]
  // Thresholds the wait table highlights against.
  readyCp: number
  waitFix: number
  waitNear: [number, number]
  uptimes: { aura: string; value: string; width: number; line: boolean; bad: boolean }[]
  uptimeNote: string
  lineAt: number
  share: { ability: string; value: string; width: number }[]
  passed: string[]
  cpCheck: string
}

export interface CardInput { report: Report; findings: Finding[]; rules: Rules; pull: number }

interface Ctx {
  p: Pull
  rules: Rules
  report: Report
  findings: Finding[]
  fired: Map<FindingKind, Finding>
  dm: string
  cp: number
  dead: number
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
  const { p, rules, fired, dm, cp } = c
  const fix = rules.spec.findings['dm-wait']
  const rup = rules.spec.findings['rupture-while-dm-ready']
  const n = p.death_mark_waits.length
  const held = fired.get('dm-wait')
  const rupture = fired.get('rupture-while-dm-ready')
  const heldText = held && `${held.count} of ${plural(n, 'wait')} at ${cp}+ CP for ${fix.min_s} s or more`
  const ruptureText = rupture && `${rupture.count} of ${plural(n, 'wait')}`
  if (held && rupture) {
    return {
      title: `${dm} held ${f1(held.value ?? 0)} s at ${cp}+ CP, and Rupture was cast meanwhile`,
      body: [['Two findings share this evidence: ', { strong: fix.label }, ` (${heldText}) and `, { strong: rup.label }, ` (${ruptureText}).`]],
      waits: true,
      notes: [],
    }
  }
  if (f.kind === 'dm-wait') {
    return {
      title: `${dm} held ${f1(f.value ?? 0)} s at ${cp}+ CP`,
      body: [[`${heldText}.`.replace(/^./, (s) => s.toUpperCase())]],
      waits: true,
      notes: [],
    }
  }
  return {
    title: `Rupture cast while ${dm} was ready`,
    body: [[`In ${ruptureText}: Rupture spends the CP ${dm} needed.`]],
    waits: true,
    notes: [],
  }
}

function deathEvidence(c: Ctx): DeathEvidence[] {
  const { p, rules } = c
  const abilities = rules.encounters[p.encounter_id]?.abilities ?? {}
  const tag = (id: number | null) => (id === null ? undefined : abilities[id]?.tag)
  const recapS = rules.spec.death_recap_s
  const qualifying = p.deaths.filter((d) => d.recap.some((h) => tag(h.spell_id) === 'avoidable'))
  return qualifying.map((d) => {
    const kb = d.killing_blow
    const kbTag = kb && tag(kb.spell_id)
    const text: Text = kb
      ? [
          'Killing blow: ',
          { strong: kb.ability },
          `, ${thousands(kb.amount)} damage, ${f1(-(d.recap.at(-1)?.dt ?? 0))} s before death. `,
          kbTag ? `It is tagged ${kbTag} for ${p.encounter}.` : `It has no tag for ${p.encounter}.`,
        ]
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
      note:
        d.at_s < recapS
          ? `This death came ${f1(d.at_s)} s into the pull, so the recap starts at the pull, not ${recapS} s before.`
          : `Recap covers the last ${recapS} s: creature damage taken, in time order.`,
    }
  })
}

type Build = (c: Ctx, f: Finding) => Omit<Article, 'tier' | 'kind'>

// Key order is the order articles are listed in within a tier.
const builders: Record<FindingKind, Build> = {
  'dm-wait': waitsArticle,
  'rupture-while-dm-ready': waitsArticle,
  'late-first-dm': ({ p, rules, report, findings, dm }, f) => {
    const r = rules.spec.findings['late-first-dm']
    const boss = report.pulls.filter((x) => x.encounter_id === p.encounter_id)
    const late = findings.filter((x) => x.kind === 'late-first-dm' && boss.some((b) => b.pull === x.pull)).length
    return {
      // With no cast, the report puts the first one at the pull's end.
      title: p.casts[dm] ? `First ${dm} at ${f1(f.value ?? 0)} s` : `No ${dm} cast`,
      body: [
        [
          `Limit ${r.max_s} s; the guide opener lands it at about ${r.guide_s} s. ` +
            `Late in ${late} of ${plural(boss.length, 'pull')} on ${p.encounter} (${range(boss.map((b) => b.first_death_mark_s))} s).`,
        ],
      ],
      notes: [],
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
      notes: [`Hits each tick; median and max over all ${p.raid_rank.of} raid members, zeros included.`],
    }
  },
  'tank-hit-while-tank-alive': ({ p }) => {
    const hits = p.tank_hits.filter((h) => h.tank_alive !== false)
    const unknown = hits.some((h) => h.tank_alive === null)
    return {
      title: `Hit by ${and([...new Set(hits.map((h) => h.ability))])} while a tank was up`,
      body: [
        [hits.map((h) => `${h.ability} at ${f1(h.at_s)} s`).join(' · ') + '.'],
        ['A tank ability is aimed at the boss’s current target, so a hit while a tank lives means aggro was pulled or you stood in the wrong spot.'],
      ],
      notes: [
        unknown
          ? 'No tank could be identified in this pull, so every hit counts.'
          : 'Tanks are inferred from who the ability hits; the log has no roles.',
      ],
    }
  },
  'deadly-drop-in-melee': ({ p, rules }, f) => {
    const d = rules.spec.deadly
    const drops: Part[] = p.deadly.drops.flatMap((x, i) => [
      ...(i ? [' · '] : []),
      x.cause === 'in_melee' ? { strong: `${f1(x.at)} s in melee`, bad: true } : `${f1(x.at)} s movement`,
      ` (${f1(x.off_s)} s off)`,
    ])
    return {
      title: rules.spec.findings['deadly-drop-in-melee'].label,
      body: [[`${f.count} of ${plural(p.deadly.drops.length, 'drop')} had no swing gap over ${d.movement_gap_s} s in the ${d.swing_window_s} s before: `, ...drops, '.']],
      notes: [`Average ${p.deadly.avg_stacks.toFixed(2)} stacks, ${f1(p.deadly.pct_at_5)}% of alive time at ${d.max_stacks}.`],
    }
  },
  'energy-capped': ({ p, rules }, f) => ({
    title: `Energy capped ${f1(f.value ?? 0)}% of alive time`,
    body: [
      [
        `${f1(p.energy_capped_s)} s at ${rules.spec.energy_cap} energy over ${f1(p.alive_s)} s alive; ` +
          `limit ${rules.spec.findings['energy-capped'].max_pct}%.` + (p.energy_wasted > 0 ? ` ${p.energy_wasted} energy wasted.` : ''),
      ],
    ],
    notes: [],
  }),
  'bleed-uptime': ({ p, rules }) => {
    const r = rules.spec.findings['bleed-uptime']
    const low = r.auras.filter((a) => (p.uptime_pct[a] ?? 0) < r.min_pct)
    return {
      title: `Low bleed uptime: ${low.map((a) => `${a} ${f1(p.uptime_pct[a] ?? 0)}%`).join(', ')}`,
      body: [[`Below ${r.min_pct}% of alive time. Uptime is clipped to alive time, so time dead does not count against it.`]],
      notes: [],
    }
  },
  'dm-wait-near': ({ p, rules, fired, dm, cp }, f) => {
    const r = rules.spec.findings['dm-wait-near']
    const near = p.death_mark_waits
      .map((w, i) => ({ i: i + 1, s: w.ready_4cp_s }))
      .filter((w) => w.s >= r.min_s && w.s < r.max_s)
    return {
      title: `${dm} held at ${cp}+ CP for ${r.min_s}–${r.max_s} s, ${times(f.count)}`,
      body: [[`${near.map((w) => `wait #${w.i}: ${f1(w.s)} s`).join(' · ')}. Under the ${rules.spec.findings['dm-wait'].min_s} s FIX limit.`]],
      waits: !fired.has('dm-wait') && !fired.has('rupture-while-dm-ready'),
      notes: [],
    }
  },
  'wasted-cp': ({ p }, f) => ({
    title: `Wasted ${f.value ?? 0} combo ${f.value === 1 ? 'point' : 'points'}`,
    body: [[Object.entries(p.cp_wasted).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(', ') + '.']],
    notes: ['Any source, procs included.'],
  }),
  'shank-late': ({ p, rules }, f) => {
    const r = rules.spec.findings['shank-late']
    const late = p.lateness_s[r.spell] ?? []
    return {
      title: `Mean ${r.spell} lateness ${f1(f.value ?? 0)} s`,
      body: [
        [
          `${plural(late.length, 'gap')} after cooldown; worst ${f1(Math.max(...late))} s; limit ${r.max_mean_s} s mean. ` +
            'Counted within one life, so the time dead is excluded.',
        ],
      ],
      notes: [],
    }
  },
  'ghostly-strike-late': ({ p, rules, dm, cp }, f) => {
    const spell = rules.spec.findings['ghostly-strike-late'].spell
    const late = (p.lateness_s[spell] ?? []).filter((s) => s > 0)
    return {
      title: `${spell} late ${times(f.count)}`,
      body: [[`${late.map((s) => `${f1(s)} s`).join(', ')} after its cooldown.`]],
      notes: [
        `Not flagged: pressing it late to refresh a bleed on expiry, or early to reach ${cp} CP for ${dm}, is fine. ` +
          `The guides disagree on its timing (${and(rules.spec.sources.map((s) => s.split(',')[0]))}).`,
      ],
    }
  },
  'casts-vs-possible': ({ p, rules, dead }) => ({
    title: rules.spec.findings['casts-vs-possible'].label,
    body: [[Object.keys(rules.spec.cooldowns_s).map((s) => `${s} ${p.casts[s] ?? 0}/${p.possible[s] ?? 0}`).join(' · ') + '.']],
    notes: [
      '“Possible” ignores forced movement, so it is a ceiling, not a target' +
        (dead > 0 ? `; you were dead for ${f1(dead)} s of this pull.` : '.'),
    ],
  }),
}

const kinds = Object.keys(builders) as FindingKind[]

// Each checked rule that did not fire, with its value and limit. INFO kinds are not pass/fail.
function passedLines(c: Ctx): string[] {
  const { p, rules, fired, dm, cp } = c
  const r = rules.spec.findings
  const alive = p.alive_s > 0
  const waits = p.death_mark_waits
  const longest = waits.length ? ` (longest ${f1(Math.max(...waits.map((w) => w.ready_4cp_s)))} s)` : ''
  const lines: Partial<Record<FindingKind, string | undefined>> = {
    'dm-wait': `No ${dm} wait held at ${cp}+ CP for ${r['dm-wait'].min_s} s or more${longest}`,
    'rupture-while-dm-ready': `No Rupture while ${dm} was ready (${plural(waits.length, 'wait')})`,
    'late-first-dm': `First ${dm} at ${f1(p.first_death_mark_s)} s (limit ${r['late-first-dm'].max_s} s)`,
    'avoidable-death': p.deaths.length ? 'No avoidable hit in a death recap' : 'No death',
    'tank-hit-while-tank-alive': p.tank_hits.length
      ? `No tank-ability hit while a tank was up (${plural(p.tank_hits.length, 'hit')} after the tanks died)`
      : 'No tank-ability hit',
    'deadly-drop-in-melee': p.deadly.drops.length
      ? `No ${rules.spec.deadly.aura} drop in melee (${plural(p.deadly.drops.length, 'drop')}, all on movement)`
      : `${rules.spec.deadly.aura} never dropped`,
    'energy-capped': alive
      ? `Energy capped ${f1(p.energy_capped_s)} s, ${f1((p.energy_capped_s / p.alive_s) * 100)}% of alive time (limit ${r['energy-capped'].max_pct}%)`
      : undefined,
    'bleed-uptime': alive
      ? `${r['bleed-uptime'].auras.map((a) => `${a} ${f1(p.uptime_pct[a] ?? 0)}%`).join(', ')} (limit ${r['bleed-uptime'].min_pct}%)`
      : undefined,
    'dm-wait-near': `No ${dm} wait held at ${cp}+ CP for ${r['dm-wait-near'].min_s}–${r['dm-wait-near'].max_s} s`,
    'wasted-cp': 'No combo points wasted',
    'shank-late': (p.lateness_s[r['shank-late'].spell] ?? []).length
      ? `Mean ${r['shank-late'].spell} lateness ${f1(sum(p.lateness_s[r['shank-late'].spell]) / p.lateness_s[r['shank-late'].spell].length)} s (limit ${r['shank-late'].max_mean_s} s)`
      : `No repeated ${r['shank-late'].spell} casts in one life`,
  }
  return kinds.filter((k) => r[k].tier !== 'INFO' && !fired.has(k)).flatMap((k) => lines[k] ?? [])
}

export function buildCard({ report, findings, rules, pull }: CardInput): Card | undefined {
  const i = report.pulls.findIndex((x) => x.pull === pull)
  if (i < 0) return undefined
  const p = report.pulls[i]
  const mine = findings.filter((f) => f.pull === pull)
  const fired = new Map(mine.map((f) => [f.kind, f]))
  const dm = rules.spec.findings['casts-vs-possible'].spell
  const dead = p.duration_s - p.alive_s
  const c: Ctx = { p, rules, report, findings, fired, dm, cp: rules.spec.death_mark_ready_cp, dead }
  const alive = p.alive_s > 0

  const articles: Article[] = TIERS.flatMap((tier) =>
    kinds
      .filter((k) => fired.get(k)?.tier === tier && !(k === 'rupture-while-dm-ready' && fired.has('dm-wait')))
      .map((k) => ({ tier, kind: k, ...builders[k](c, fired.get(k) as Finding) })),
  )

  const best = report.pulls.filter((x) => x.alive_s > 0).reduce<Pull | undefined>((a, b) => (!a || b.boss_dps_alive > a.boss_dps_alive ? b : a), undefined)
  const late = rules.spec.findings['late-first-dm']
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
      {
        label: 'DPS while alive',
        value: alive ? f1(p.boss_dps_alive) : '—',
        sub: !alive ? 'not alive in this pull' : best === p ? 'best pull of the night' : `night best ${f1(best?.boss_dps_alive ?? 0)} (pull ${best?.pull})`,
      },
      { label: 'Raid rank', value: `${p.raid_rank.rank}/${p.raid_rank.of}`, sub: 'boss damage, whole pull' },
      {
        label: `First ${dm}`,
        value: castDm ? `${f1(p.first_death_mark_s)} s` : 'none',
        bad: fired.has('late-first-dm'),
        sub: `limit ${late.max_s} s · guide ≈${late.guide_s} s`,
      },
      {
        label: `${dm} casts`,
        value: String(castDm),
        of: alive ? ` / ${p.possible[dm] ?? 0} possible` : undefined,
        sub: alive
          ? `possible is an upper bound: ignores forced movement${dead > 0 ? `; ${f1(dead)} s dead` : ''}`
          : 'not alive in this pull',
      },
    ],
    aliveNote: `alive ${f1(p.alive_s)} of ${f1(p.duration_s)} s · ${plural(p.alive_segments.length, 'segment')}`,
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
    uptimeNote: `clipped to alive time · line = ${bleed.min_pct}%`,
    lineAt: bleed.min_pct,
    share: shares.map(([ability, v]) => ({ ability, value: `${f1(v)}%`, width: top ? (v / top) * 100 : 0 })),
    passed: passedLines(c),
    cpCheck: `CP rebuild matched ${p.cp_check.matched}/${p.cp_check.total} finishers in this pull.`,
  }
}
