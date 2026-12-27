import { f1, mean } from '../../format.ts'
import type { SpecModule } from '../spec.ts'
import { card } from './card.ts'
import { buildFindings, findings } from './findings.ts'
import { buildReport, type OwnPull } from './report.ts'
import rules from './rules.json' with { type: 'json' }
import type { SpecRules } from './rules.ts'
import { scorePull } from './score.ts'
import { buildTimelines, timelineKeys, type Timeline } from './timeline.ts'
import { timelineContent } from './timeline-view.ts'

export const enhancement: SpecModule<OwnPull, SpecRules, Timeline> = {
  id: 'enhancement',
  rules: rules as SpecRules,
  buildReport,
  buildTimelines,
  timelineKeys,
  buildFindings,
  scorePull,
  findings,
  extras: (p, _rules, side) => ({
    stormstrike_longest_hold_s: p.stormstrike_holds.length ? Math.max(...p.stormstrike_holds.map((h) => h.held_s)) : null,
    // A kill whose raid had no Windfury Totem would stretch the range to its whole length (plan 016 D4).
    windfury_longest_gap_s: p.boss_s > 0 && (side === 'own' || p.windfury.procs > 0) ? p.windfury.longest_gap_s : null,
    flurry_uptime: p.boss_s > 0 ? p.self_uptime_pct.Flurry : null,
    // The log lists a spell's base cost, not the lower one paid, so the stored value can dip below 0 (plan 016 D10).
    mana_end_pct: p.mana.end_pct === null ? null : Math.max(0, p.mana.end_pct),
  }),
  summary: {
    kpis: (pulls) => {
      const holds = pulls.flatMap((p) => p.maelstrom_holds.map((h) => h.held_s))
      return [{ label: 'Mean Maelstrom hold', icon: 'Maelstrom', value: holds.length ? `${f1(mean(holds))} s` : '—' }]
    },
    auras: ({ spec }) => ({ names: [spec.findings['flame-shock-uptime'].aura], min_pct: spec.findings['flame-shock-uptime'].min_pct }),
    castSpell: ({ spec }) => spec.findings['casts-vs-possible'].spell,
  },
  card,
  timeline: timelineContent,
}
