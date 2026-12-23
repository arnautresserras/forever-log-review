import type { SpecModule } from '../spec.ts'
import { card } from './card.ts'
import { buildFindings, findings } from './findings.ts'
import { buildReport, type Pull } from './report.ts'
import rules from './rules.json' with { type: 'json' }
import type { SpecRules } from './rules.ts'
import { scorePull } from './score.ts'
import { buildTimelines, timelineKeys, type Timeline } from './timeline.ts'
import { timelineContent } from './timeline-view.ts'

export const deepSub: SpecModule<Pull, SpecRules, Timeline> = {
  id: 'deep-sub',
  rules: rules as SpecRules,
  buildReport,
  buildTimelines,
  timelineKeys,
  buildFindings,
  scorePull,
  findings,
  summary: {
    kpis: (pulls, { spec }) => {
      const { spell } = spec.findings['casts-vs-possible']
      return [{ label: `${spell} waits`, icon: spell, value: String(pulls.flatMap((p) => p.death_mark_waits).length) }]
    },
    auras: ({ spec }) => ({ names: spec.findings['bleed-uptime'].auras, min_pct: spec.findings['bleed-uptime'].min_pct }),
    castSpell: ({ spec }) => spec.findings['casts-vs-possible'].spell,
  },
  card,
  timeline: timelineContent,
}
