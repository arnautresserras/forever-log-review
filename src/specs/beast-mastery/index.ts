import { f1, sum } from '../../format.ts'
import type { SpecModule } from '../spec.ts'
import { card, damage } from './card.ts'
import { aimedIdlePerMin, autoShotGapS, buildFindings, findings, hawkSlotCasts, petIdlePerMin } from './findings.ts'
import { buildReport, type OwnPull } from './report.ts'
import rules from './rules.json' with { type: 'json' }
import type { SpecRules } from './rules.ts'
import { scorePull } from './score.ts'
import { buildTimelines, timelineKeys, type Timeline } from './timeline.ts'
import { timelineContent } from './timeline-view.ts'

export const beastMastery: SpecModule<OwnPull, SpecRules, Timeline> = {
  id: 'beast-mastery',
  rules: rules as SpecRules,
  buildReport,
  buildTimelines,
  timelineKeys,
  buildFindings,
  scorePull,
  findings,
  damage,
  extras: (p, rules, side) => {
    const { damage_pct, hawk_damage_pct, idle_gaps } = p.pet
    return {
      // A pull with no pet out has no gaps either, and is not one of a pet that never stopped.
      pet_idle_per_min: damage_pct > 0 || idle_gaps.length ? petIdlePerMin(p, rules) ?? null : null,
      aimed_idle_per_min: aimedIdlePerMin(p, rules) ?? null,
      pet_hawk_damage_pct: damage_pct + hawk_damage_pct,
      // Without an event of the mark, a kill may have been marked throughout.
      hunters_mark_uptime: p.boss_s > 0 && (side === 'own' || p.support.hunters_mark_pct > 0) ? p.support.hunters_mark_pct : null,
    }
  },
  summary: {
    kpis: (pulls, { spec }) => {
      const { spell } = spec.auto_shot
      const boss = sum(pulls.map((p) => p.boss_s))
      return [{ label: `${spell} gaps`, icon: spell, value: boss > 0 ? `${f1(sum(pulls.map(autoShotGapS)) / (boss / 60))} s/min` : '—' }]
    },
    auras: ({ spec }) => ({ names: [spec.sting], finding: 'sting-uptime' }),
    castSpell: ({ spec }) => spec.hawk_slot[0],
    castCounts: { label: 'Hawk + Arcane casts', of: hawkSlotCasts },
  },
  card,
  timeline: timelineContent,
}
