// What Enhancement puts on a pull card.
import type { FactGroup, Table } from '../../card.ts'
import { f1, f2, mean, pct1, plural, ratio } from '../../format.ts'
import { addTimeArticle, castsArticle, sharedArticles } from '../shared-articles.ts'
import type { CardContent, CardCtx } from '../spec.ts'
import type { OwnPull } from './report.ts'
import type { SpecRules } from './rules.ts'

type Ctx = CardCtx<OwnPull, SpecRules>

const STRIKE = 'Stormstrike'

// A Maelstrom that was up when the pull began starts before 0.
const at = (s: number) => (s < 0 ? 'before the pull' : `${f1(s)} s`)

const holdsTable = (columns: string[], rows: string[][]): Table => ({
  class: 'holds',
  columns: columns.map((label) => ({ label, left: true })),
  rows: rows.map((r) => r.map((text) => ({ class: 'num left', text }))),
})

// The spells with a cooldown, without the trinkets nobody used that night: the player may not own them.
const cooldownSpells = ({ report, rules }: Ctx): string[] =>
  Object.keys(rules.spec.cooldowns_s).filter((s) => !rules.spec.trinkets.includes(s) || report.pulls.some((p) => p.casts[s]))

function facts(c: Ctx): FactGroup[] {
  const { p, rules } = c
  const { spec } = rules
  const ofPossible = (casts: number, possible: number) => (p.boss_s > 0 ? `${casts} / ≤${possible}` : String(casts))
  const casts = cooldownSpells(c).map((s) => ({ label: s, icon: s, value: ofPossible(p.casts_on_boss[s], p.possible[s]) }))
  const shocks = { label: 'Shocks', icon: spec.findings['shock-idle'].icon, value: ofPossible(p.shocks.casts, p.shocks.possible) }
  const pct = (v: number | null) => (v === null ? '—' : pct1(Math.max(0, v)))
  const totems = new Map<string, number>()
  for (const { spell } of p.totems) totems.set(spell, (totems.get(spell) ?? 0) + 1)
  return [
    { title: 'Casts on the boss', rows: [...casts.slice(0, 1), shocks, ...casts.slice(1)] },
    { title: 'Casts in the whole pull', rows: spec.shocks.slot_spells.map((s) => ({ label: s, icon: s, value: String(p.casts[s] ?? 0) })) },
    {
      title: 'Mana',
      rows: [
        { label: 'Lowest', icon: 'Mana', value: pct(p.mana.min_pct) },
        { label: 'At the end', icon: 'Mana', value: pct(p.mana.end_pct) },
      ],
    },
    ...(totems.size ? [{ title: 'Totems', rows: [...totems].map(([s, n]) => ({ label: s, icon: s, value: String(n) })) }] : []),
    {
      title: 'Buffs on you',
      rows: spec.self_auras.map((a) => ({ label: a, icon: a, value: p.boss_s > 0 ? pct1(p.self_uptime_pct[a]) : '—' })),
    },
  ]
}

export const card: CardContent<OwnPull, SpecRules> = {
  kpis: ({ p }) => {
    const holds = p.maelstrom_holds.map((h) => h.held_s)
    return [
      { label: `${STRIKE} casts`, icon: STRIKE, value: String(p.casts_on_boss[STRIKE]), of: p.boss_s > 0 ? ` / ≤${p.possible[STRIKE]}` : undefined },
      { label: 'Mean Maelstrom hold', icon: 'Maelstrom', value: holds.length ? `${f1(mean(holds))} s` : '—' },
    ]
  },
  articles: {
    'stormstrike-held': ({ p, rules }, f) => {
      const { min_s } = rules.spec.findings['stormstrike-held']
      return {
        title: `${STRIKE} held ${f1(f.value ?? 0)} s`,
        body: [[`${plural(f.count, 'hold')} of ${min_s} s or more on the boss.`]],
        table: holdsTable(['Ready at', 'Held'], p.stormstrike_holds.filter((h) => h.held_s >= min_s).map((h) => [at(h.ready_s), `${f1(h.held_s)} s`])),
      }
    },
    'maelstrom-held': ({ p, rules }, f) => {
      const { min_s } = rules.spec.findings['maelstrom-held']
      const { spender } = rules.spec.maelstrom
      return {
        title: `Maelstrom held ${f1(f.value ?? 0)} s`,
        body: [[`${plural(f.count, 'hold')} of ${min_s} s or more on the boss.`]],
        table: holdsTable(
          ['Ready at', 'Held', `Spent by ${spender}`],
          p.maelstrom_holds.filter((h) => h.held_s >= min_s).map((h) => [at(h.from_s), `${f1(h.held_s)} s`, h.used ? 'yes' : 'no']),
        ),
      }
    },
    'flame-shock-uptime': ({ rules }, f) => {
      const { aura, min_pct } = rules.spec.findings['flame-shock-uptime']
      return { title: `Low ${aura} uptime: ${pct1(f.value ?? 0)}`, body: [[`The limit is ${min_pct}% of the time on the boss.`]] }
    },
    'shock-idle': ({ p, rules }, f) => {
      const { min_mana_pct } = rules.spec.findings['shock-idle']
      return {
        title: `Shock unused ${f1(f.value ?? 0)} s per minute`,
        body: [[`${f1(p.shock_idle_s[min_mana_pct])} s off cooldown at ${min_mana_pct}% mana or more, of ${f1(p.boss_s)} s on the boss.`]],
      }
    },
    'windfury-gap': ({ p }, f) => ({
      title: `No Windfury Totem proc for ${f1(f.value ?? 0)} s`,
      body: [[`${plural(p.windfury.procs, 'proc')} in the pull, counting every raid member's.`]],
    }),
    'avoidable-death': sharedArticles['avoidable-death'],
    'avoidable-hits': sharedArticles['avoidable-hits'],
    'tank-hit-while-tank-alive': sharedArticles['tank-hit-while-tank-alive'],
    'casts-vs-possible': castsArticle(cooldownSpells),
    'low-rank': sharedArticles['low-rank'],
    'add-time': addTimeArticle('uptimes, holds, possible casts, shock time, Windfury gaps and the score'),
  },
  // With no boss time, none of these can fire.
  unchecked: (p) => (p.boss_s > 0 ? [] : ['stormstrike-held', 'maelstrom-held', 'flame-shock-uptime', 'shock-idle', 'windfury-gap']),
  uptimeLine: ({ spec }) => ({ names: [spec.findings['flame-shock-uptime'].aura], min_pct: spec.findings['flame-shock-uptime'].min_pct }),
  scoreFormats: {
    stormstrike: { stormstrike_use: ratio },
    maelstrom: { maelstrom_mean_hold_s: f2 },
    flame_shock: { flame_shock_uptime: pct1 },
    shocks: { shock_idle_per_min: f2 },
  },
  skippedItem: 'Never ready',
  // The log has no event for Reincarnation, so this holds for it and for a battle-rez (Arnau).
  newLife: { marker: 'Resurrected', outcome: 'resurrected' },
  facts,
}
