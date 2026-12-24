import { sum } from '../../format.ts'
import { scoreOf, type Score } from '../score.ts'
import type { Pull } from './report.ts'
import type { Rules, ScoreRules } from './rules.ts'

type Groups = ScoreRules['groups']
export type ScoreGroupKey = keyof Groups
export type ItemValues = { [G in ScoreGroupKey]: Record<keyof Groups[G]['items'], number> }

// No possible cast means nothing was missed.
function use(p: Pull, spell: string): number {
  const possible = p.possible[spell]
  return possible === 0 ? 1 : p.casts_on_boss[spell] / possible
}

// Boss time in which abilities cost energy. Free casts can fill all of it, and then no energy was wasted.
export const paidTime = (p: Pull) => p.boss_s - p.free_casts_s

// Each item's raw value. Rates are per minute, so long and short pulls compare (plan 008 D1): of boss
// time, except wasted CP, which add time also earns and spends (plan 011 D4).
export function scoreItems(p: Pull): ItemValues {
  const perMin = (x: number, s: number) => x / (s / 60)
  return {
    uptimes: {
      garrote_uptime: p.uptime_pct['Garrote'],
      rupture_uptime: p.uptime_pct['Rupture'],
      hemorrhage_uptime: p.uptime_pct['Hemorrhage'],
      death_mark_uptime: p.uptime_pct['Death Mark'],
      deadly_at_5: p.deadly.pct_at_5,
    },
    cooldowns: { death_mark_use: use(p, 'Death Mark'), shank_use: use(p, 'Shank') },
    dm_timing: {
      held_4cp_per_min: perMin(sum(p.death_mark_waits.map((w) => w.ready_4cp_s)), p.boss_s),
      rupture_while_ready_per_min: perMin(p.death_mark_waits.filter((w) => w.rupture_while_ready).length, p.boss_s),
      first_death_mark_s: p.first_death_mark_s,
    },
    waste: {
      energy_capped_pct: paidTime(p) > 0 ? (p.energy_capped_s / paidTime(p)) * 100 : 0,
      cp_wasted_per_min: perMin(sum(Object.values(p.cp_wasted)), p.alive_s),
    },
  }
}

// Left out on a pull played with Crippling Poison instead, a team call (plan 011 D6).
const DEADLY_ITEM: keyof Groups['uptimes']['items'] = 'deadly_at_5'

// The pull's 0–100 score against the sim baseline (plan 008 D3).
export const scorePull = (p: Pull, rules: Rules): Score =>
  scoreOf(p.boss_s, scoreItems(p), p.crippling_only ? [DEADLY_ITEM] : [], rules.spec.score)
