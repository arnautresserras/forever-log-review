import { f1, sum } from '../../format.ts'
import type { SpecModule } from '../spec.ts'
import { card, damage } from './card.ts'
import { autoShotGapS, buildFindings, findings, hawkSlotCasts } from './findings.ts'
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
