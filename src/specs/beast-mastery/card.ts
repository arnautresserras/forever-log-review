// What Beast Mastery puts on a pull card.
import type { Cell, Part, Table } from '../../card.ts'
import { round1 } from '../../core/num.ts'
import { f1, pct1, plural, times } from '../../format.ts'
import { addTimeArticle, castsArticle, sharedArticles } from '../shared-articles.ts'
import type { CardContent, CardCtx, Finding } from '../spec.ts'
import { autoShotGapS, judgedStingPct, perMin } from './findings.ts'
import type { Gap } from './gaps.ts'
import type { OwnPull } from './report.ts'
import type { SpecRules } from './rules.ts'
import { killingHit } from './timeline-view.ts'

type Ctx = CardCtx<OwnPull, SpecRules>

const GAPS_SHOWN = 5

const seconds = (s: number): Cell => ({ class: 'num left', text: `${f1(s)} s` })
const words = (text: string): Cell => ({ class: 'left', text })

const table = (columns: string[], rows: Cell[][]): Table => ({
  class: 'holds',
  columns: columns.map((label) => ({ label, left: true })),
  rows,
})
const gapsTable = (gaps: Gap[]) => table(['From', 'Length'], gaps.map((g) => [seconds(g.from_s), seconds(g.gap_s)]))

const longHolds = ({ p, rules }: Ctx) =>
  rules.spec.held_cooldowns.flatMap((spell) =>
    p.cooldown_holds[spell].filter((h) => h.affordable_s >= rules.spec.findings['cooldown-held'].min_s).map((h) => ({ ...h, spell })))

const idleBody = (p: OwnPull, idle: number, mana: string): Part[] =>
  [`${f1(idle)} s off cooldown with ${mana}, of ${f1(p.boss_s)} s on the boss.`]

// Summon Hawk and Arcane Shot are one entry (plan 014 D4); a trinket nobody used that night is left out.
function castEntries({ report, rules }: Ctx): (string | string[])[] {
  const { cooldowns_s, hawk_slot, aimed_shot, trinkets } = rules.spec
  const listed = [...hawk_slot, aimed_shot.spell]
  const rest = Object.keys(cooldowns_s).filter((s) => !listed.includes(s) && (!trinkets.includes(s) || report.pulls.some((p) => p.casts[s])))
  return [hawk_slot, aimed_shot.spell, ...rest]
}

export const card: CardContent<OwnPull, SpecRules> = {
  kpis: ({ p, rules, fired }) => {
    const { auto_shot, hawk_slot, sting } = rules.spec
    const rate = (s: number) => (p.boss_s > 0 ? { value: f1(round1(perMin(p, s))), of: ' s/min' } : { value: '—' })
    return [
      { label: `${auto_shot.spell} gaps`, icon: auto_shot.spell, ...rate(autoShotGapS(p)), bad: fired.has('auto-shot-gaps') },
      { label: 'Hawk slot unused', icon: hawk_slot[0], ...rate(p.hawk_idle_s), bad: fired.has('hawk-idle') },
      { label: sting, icon: sting, value: p.boss_s > 0 ? pct1(p.uptime_pct[sting] ?? 0) : '—', bad: fired.has('sting-uptime') },
    ]
  },
  articles: {
    'sting-uptime': ({ p, rules }, f) => {
      const { sting, findings } = rules.spec
      const unpaid = Math.max(0, p.sting.down_s - p.sting.down_affordable_s)
      return {
        title: `Low ${sting} uptime: ${pct1(f.value ?? 0)} while the mana covered it`,
        body: [[
          `The limit is ${findings['sting-uptime'].min_pct}%. It was up ${pct1(p.uptime_pct[sting] ?? 0)} of the time on the boss; `
          + `${f1(unpaid)} s down without the mana for it are not judged.`,
        ]],
      }
    },
    'cooldown-held': (c, f) => {
      const holds = longHolds(c)
      const longest = holds.reduce((a, b) => (b.affordable_s > a.affordable_s ? b : a))
      return {
        icons: [...new Set(holds.map((h) => h.spell))],
        title: `${longest.spell} held ${f1(f.value ?? 0)} s`,
        body: [[`${plural(f.count, 'hold')} of ${c.rules.spec.findings['cooldown-held'].min_s} s or more on the boss with the mana for it.`]],
        table: table(['Cooldown', 'Ready at', 'Held with the mana', 'Used'], holds.map((h) => [
          { class: 'left', spells: [{ name: h.spell, bad: false }] },
          seconds(h.ready_s),
          seconds(h.affordable_s),
          words(h.used ? 'yes' : c.p.casts[h.spell] ? 'not again' : 'never'),
        ])),
      }
    },
    'pet-death': ({ p }) => {
      const { deaths } = p.pet
      return {
        title: `Pet died ${deaths.length === 1 ? `at ${f1(deaths[0].at_s)} s` : times(deaths.length)}`,
        body: [],
        table: table(['Died at', 'Killing hit', 'Back at'], deaths.map((d) => [
          seconds(d.at_s),
          words(killingHit(d.killing_blow)),
          d.back_s === null ? words('not in this pull') : seconds(d.back_s),
        ])),
      }
    },
    'auto-shot-gaps': ({ p, rules }, f) => {
      const { spell, min_gap_s } = rules.spec.auto_shot
      const n = p.auto_shot_gaps.length
      return {
        title: `${spell} gaps: ${f1(f.value ?? 0)} s per minute`,
        body: [[`${plural(n, 'gap')} of ${min_gap_s} s or more on the boss${n > GAPS_SHOWN ? `; the ${GAPS_SHOWN} longest` : ''}.`]],
        table: gapsTable([...p.auto_shot_gaps].sort((a, b) => b.gap_s - a.gap_s).slice(0, GAPS_SHOWN)),
      }
    },
    'hawk-idle': ({ p, rules }, f) => ({
      icons: rules.spec.hawk_slot,
      title: `${rules.spec.hawk_slot.join(' or ')} unused ${f1(f.value ?? 0)} s per minute`,
      body: [idleBody(p, p.hawk_idle_s, 'the mana for it')],
    }),
    'aimed-idle': ({ p, rules }, f) => {
      const { spell, top_mana } = rules.spec.aimed_shot
      return {
        title: `${spell} unused ${f1(f.value ?? 0)} s per minute`,
        body: [idleBody(p, p.aimed_idle_s[top_mana], `${top_mana} mana or more`)],
      }
    },
    'pet-idle': ({ p, rules }, f) => {
      const { min_s } = rules.spec.findings['pet-idle']
      return {
        title: `Pet idle ${f1(f.value ?? 0)} s`,
        body: [[`${plural(f.count, 'gap')} of ${min_s} s or more on the boss without a swing or a cast.`]],
        table: gapsTable(p.pet.idle_gaps.filter((g) => g.gap_s >= min_s)),
      }
    },
    'aimed-mana': ({ p, rules }, f: Finding) => {
      const { spell, low_mana, top_mana } = rules.spec.aimed_shot
      const lowOnly = round1(p.aimed_idle_s[low_mana] - p.aimed_idle_s[top_mana])
      return {
        title: `${f.value} mana on ${plural(f.count, `top-rank ${spell}`)}`,
        body: lowOnly >= rules.spec.findings['aimed-mana'].tip_min_s
          ? [[`Rank 1 costs ${low_mana} mana. ${spell} was ready for ${f1(lowOnly)} s with the mana for rank 1 but not for the top rank.`]]
          : [],
      }
    },
    'avoidable-death': sharedArticles['avoidable-death'],
    'avoidable-hits': sharedArticles['avoidable-hits'],
    'tank-hit-while-tank-alive': sharedArticles['tank-hit-while-tank-alive'],
    'casts-vs-possible': castsArticle(castEntries),
    'low-rank': sharedArticles['low-rank'],
    'add-time': addTimeArticle('uptimes, holds, possible casts, gaps, unused time and the score'),
  },
  // With no boss time, none of these can fire.
  unchecked: (p) =>
    p.boss_s > 0
      ? judgedStingPct(p) === undefined ? ['sting-uptime'] : []
      : ['sting-uptime', 'cooldown-held', 'auto-shot-gaps', 'hawk-idle', 'aimed-idle', 'pet-idle'],
  // Red only with its finding, which leaves out time without the mana (plan 014 D18).
  uptimeLine: ({ spec }) => ({ names: [spec.sting], finding: 'sting-uptime' }),
  scoreFormats: {
    auto_shot: { auto_shot_gap_per_min: f1 },
    serpent_sting: { serpent_sting_uptime: pct1 },
    cooldowns: { bestial_wrath_hold_s: f1, rapid_fire_hold_s: f1 },
    hawk_slot: { hawk_idle_per_min: f1 },
  },
  skippedItem: 'Not judged',
  newLife: { marker: 'Battle-rez', outcome: 'battle-rezzed' },
  feignMarker: 'Feign Death',
}

// The pet's and the hawks' damage with the hunter's own (plan 014 D12).
export function damage({ pet, damage_share }: OwnPull) {
  const own = 1 - (pet.damage_pct + pet.hawk_damage_pct) / 100
  const parts: [string, number][] = [
    ...Object.entries(damage_share).map(([ability, pct]): [string, number] => [ability, pct * own]),
    ['Pet', pet.damage_pct],
    ['Hawks', pet.hawk_damage_pct],
  ]
  return { dps: pet.dps_alive, share: Object.fromEntries(parts.filter(([, pct]) => pct > 0).sort((a, b) => b[1] - a[1])) }
}
