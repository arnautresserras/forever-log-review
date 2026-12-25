// What Deep Sub puts on a pull card.
import type { Part, Table } from '../../card.ts'
import { f1, f2, pct1, plural, range, ratio, times } from '../../format.ts'
import { addTimeArticle, sharedArticles } from '../shared-articles.ts'
import type { BuiltArticle, CardContent, CardCtx, Finding } from '../spec.ts'
import { waitKind } from './findings.ts'
import type { Pull } from './report.ts'
import type { Rules, SpecRules } from './rules.ts'
import { paidTime } from './score.ts'

type Ctx = CardCtx<Pull, SpecRules>

const dmOf = (rules: Rules) => rules.spec.findings['casts-vs-possible'].spell

function waitsTable({ p, rules }: Ctx): Table {
  const { death_mark_ready_cp, cp_cap } = rules.spec
  return {
    class: 'waits',
    columns: [
      { label: '#', left: true },
      { label: 'Waited' },
      { label: `At ${death_mark_ready_cp}+ CP` },
      { label: `At ${cp_cap} CP` },
      { label: 'CP at ready' },
      { label: 'Rupture', left: true },
      { label: 'Cast while ready', left: true },
    ],
    rows: p.death_mark_waits.map((w, i) => [
      { class: 'num left', text: String(i + 1) },
      { class: 'num', text: `${f1(w.wait_s)} s` },
      { class: `num ${waitKind(w, rules.spec) === 'dm-wait-near' ? 'watch-text' : ''}`, text: `${f1(w.ready_4cp_s)} s` },
      { class: `num ${waitKind(w, rules.spec) === 'dm-wait' ? 'bad' : ''}`, text: w.ready_5cp_s === null ? '—' : `${f1(w.ready_5cp_s)} s` },
      { class: 'num', text: String(w.cp_when_ready) },
      w.rupture_while_ready ? { class: 'left', chip: 'FIX', text: 'YES' } : { class: 'left', text: 'no', dim: true },
      { class: 'left soft', spells: w.casts_while_ready.map((name) => ({ name, bad: name === 'Rupture' })) },
    ]),
  }
}

function waitsArticle(c: Ctx, f: Finding): BuiltArticle {
  const { fired, rules } = c
  const dm = dmOf(rules)
  const cp = rules.spec.cp_cap
  const held = fired.get('dm-wait')
  const title =
    held && fired.has('rupture-while-dm-ready')
      ? `${dm} held ${f1(held.value ?? 0)} s at ${cp} CP, and Rupture was cast meanwhile`
      : f.kind === 'dm-wait'
        ? `${dm} held ${f1(f.value ?? 0)} s at ${cp} CP`
        : `Rupture cast while ${dm} was ready`
  return {
    title,
    icons: fired.has('rupture-while-dm-ready') ? [dm, rules.spec.findings['rupture-while-dm-ready'].icon] : [dm],
    body: [],
    table: waitsTable(c),
  }
}

export const card: CardContent<Pull, SpecRules> = {
  kpis: ({ p, rules, fired }) => {
    const dm = dmOf(rules)
    return [
      { label: `First ${dm}`, icon: dm, value: p.casts[dm] ? `${f1(p.first_death_mark_s)} s` : 'none', bad: fired.has('late-first-dm') },
      { label: `${dm} casts`, icon: dm, value: String(p.casts_on_boss[dm]), of: p.boss_s > 0 ? ` / ≤${p.possible[dm] ?? 0}` : undefined },
    ]
  },
  articles: {
    'dm-wait': waitsArticle,
    // One article covers both kinds when both fire.
    'rupture-while-dm-ready': (c, f) => (c.fired.has('dm-wait') ? undefined : waitsArticle(c, f)),
    'late-first-dm': ({ p, report, findings, rules }, f) => {
      const dm = dmOf(rules)
      const boss = report.pulls.filter((x) => x.encounter_id === p.encounter_id)
      const late = findings.filter((x) => x.kind === 'late-first-dm' && boss.some((b) => b.pull === x.pull)).length
      return {
        // With no cast, the report puts the first one at the pull's end.
        title: p.casts[dm] ? `First ${dm} at ${f1(f.value ?? 0)} s` : `No ${dm} cast`,
        body: [[`Late in ${late} of ${plural(boss.length, 'pull')} on ${p.encounter} (${range(boss.map((b) => b.first_death_mark_s))} s).`]],
      }
    },
    'avoidable-death': sharedArticles['avoidable-death'],
    'avoidable-hits': sharedArticles['avoidable-hits'],
    'tank-hit-while-tank-alive': sharedArticles['tank-hit-while-tank-alive'],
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
    'energy-capped': ({ p }, f) => {
      const [time, of] = p.free_casts_s > 0
        ? ['the time abilities cost energy', `in which abilities cost energy; ${f1(p.free_casts_s)} s of free casts left out`]
        : p.add_segments.length ? ['the time on the boss', 'on the boss'] : ['alive time', 'alive']
      return {
        title: `Energy capped ${f1(f.value ?? 0)}% of ${time}`,
        body: [[`${f1(p.energy_capped_s)} s capped of ${f1(paidTime(p))} s ${of}.` + (p.energy_wasted > 0 ? ` ${p.energy_wasted} energy wasted.` : '')]],
      }
    },
    'bleed-uptime': ({ p, rules }) => {
      const lines = Object.entries(rules.spec.findings['bleed-uptime'].min_pct)
      const low = lines.filter(([a, min]) => (p.uptime_pct[a] ?? 0) < min).map(([a]) => a)
      return {
        icons: low,
        title: `Low bleed uptime: ${low.map((a) => `${a} ${f1(p.uptime_pct[a] ?? 0)}%`).join(', ')}`,
        body: [],
      }
    },
    'dm-wait-near': (c, f) => {
      const { p, rules, fired } = c
      const r = rules.spec.findings['dm-wait-near']
      const near = p.death_mark_waits
        .map((w, i) => ({ i: i + 1, s: w.ready_4cp_s, kind: waitKind(w, rules.spec) }))
        .filter((w) => w.kind === 'dm-wait-near')
      return {
        title: `${dmOf(rules)} held at ${rules.spec.death_mark_ready_cp}+ CP for ${r.min_s} s or more, ${times(f.count)}`,
        body: [[`${near.map((w) => `wait #${w.i}: ${f1(w.s)} s`).join(' · ')}.`]],
        table: fired.has('dm-wait') || fired.has('rupture-while-dm-ready') ? undefined : waitsTable(c),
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
    'casts-vs-possible': sharedArticles['casts-vs-possible'],
    'low-rank': sharedArticles['low-rank'],
    'add-time': addTimeArticle('uptimes, Death Mark holds, possible casts, energy capping and the score'),
  },
  // With no boss time, energy and bleed uptime are not checked; with free casts through all of it, energy is not.
  unchecked: (p) => (p.boss_s === 0 ? ['energy-capped', 'bleed-uptime'] : paidTime(p) > 0 ? [] : ['energy-capped']),
  uptimeLine: ({ spec }) => ({ min_pct: spec.findings['bleed-uptime'].min_pct }),
  // As in the approved mock.
  scoreFormats: {
    uptimes: { garrote_uptime: pct1, rupture_uptime: pct1, hemorrhage_uptime: pct1, death_mark_uptime: pct1, deadly_at_5: pct1 },
    cooldowns: { death_mark_use: ratio, shank_use: ratio },
    dm_timing: { held_4cp_per_min: f1, rupture_while_ready_per_min: f2, first_death_mark_s: f1 },
    waste: { energy_capped_pct: pct1, cp_wasted_per_min: f2 },
  },
  skippedItem: 'Crippling on',
  newLife: { marker: 'Battle-rez', outcome: 'battle-rezzed' },
}
