import { mean } from '../../format.ts'
import { scoreOf, type Score } from '../score.ts'
import { idlePerMin } from './findings.ts'
import type { OwnPull } from './report.ts'
import type { Rules, ScoreRules } from './rules.ts'

type Groups = ScoreRules['groups']
export type ItemValues = { [G in keyof Groups]: Record<keyof Groups[G]['items'], number> }

// Each item's raw value, on boss time.
export function scoreItems(p: OwnPull, { spec }: Rules): ItemValues {
  const holds = p.maelstrom_holds.map((h) => h.held_s)
  return {
    stormstrike: { stormstrike_use: p.casts_on_boss.Stormstrike / p.possible.Stormstrike },
    maelstrom: { maelstrom_mean_hold_s: holds.length ? mean(holds) : 0 },
    flame_shock: { flame_shock_uptime: p.uptime_pct['Flame Shock'] },
    shocks: { shock_idle_per_min: idlePerMin(p, spec.findings['shock-idle'].min_mana_pct) },
  }
}

// Left out on a pull where Maelstrom never got ready: there was nothing to hold.
const MAELSTROM_ITEM: keyof Groups['maelstrom']['items'] = 'maelstrom_mean_hold_s'

export const scorePull = (p: OwnPull, rules: Rules): Score =>
  scoreOf(p.boss_s, scoreItems(p, rules), p.maelstrom_holds.length ? [] : [MAELSTROM_ITEM], rules.spec.score)
