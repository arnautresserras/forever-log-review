import { scoreOf, type Score } from '../score.ts'
import { autoShotGapS, judgedStingPct, perMin } from './findings.ts'
import type { OwnPull } from './report.ts'
import type { Rules, ScoreRules } from './rules.ts'

type Groups = ScoreRules['groups']
type Item = { [G in keyof Groups]: keyof Groups[G]['items'] }[keyof Groups]
// Undefined when the item does not apply to the pull.
export type ItemValues = { [G in keyof Groups]: Record<keyof Groups[G]['items'], number | undefined> }

// A cooldown that was never ready has no hold.
const longestHold = (p: OwnPull, spell: string) => {
  const holds = p.cooldown_holds[spell].map((h) => h.affordable_s)
  return holds.length ? Math.max(...holds) : undefined
}

// Each item's raw value, on boss time.
export const scoreItems = (p: OwnPull): ItemValues => ({
  auto_shot: { auto_shot_gap_per_min: perMin(p, autoShotGapS(p)) },
  serpent_sting: { serpent_sting_uptime: judgedStingPct(p) },
  cooldowns: { bestial_wrath_hold_s: longestHold(p, 'Bestial Wrath'), rapid_fire_hold_s: longestHold(p, 'Rapid Fire') },
  hawk_slot: { hawk_idle_per_min: perMin(p, p.hawk_idle_s) },
})

export function scorePull(p: OwnPull, rules: Rules): Score {
  const skipped: Item[] = []
  const values = Object.fromEntries(
    Object.entries(scoreItems(p)).map(([group, items]) => [
      group,
      Object.fromEntries(
        Object.entries(items as Record<Item, number | undefined>).map(([item, value]) => {
          if (value === undefined) skipped.push(item as Item)
          return [item, value ?? 0]
        }),
      ),
    ]),
  )
  return scoreOf(p.boss_s, values, skipped, rules.spec.score)
}
