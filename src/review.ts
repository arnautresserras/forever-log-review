import type { Facts } from './core/parse.ts'
import { selectPulls, type LeftOut } from './core/pull.ts'
import type { Report } from './core/shared.ts'
import { unclassifiedAbilities, type UnclassifiedEncounter } from './core/unclassified.ts'
import { nightOf } from './history.ts'
import { abilityLookup } from './core/rules.ts'
import type { Finding, Spec } from './specs/spec.ts'
import { nightName, type Source } from './summary.ts'

// A left-out pull with its start, read from the encounter at its `index` (plan 009 D2).
export interface LeftOutPull extends LeftOut {
  start: number
}

// The worker's review of one rogue over the whole file (plan 009 D5). Findings are built per
// night by nightReview, as the stored-night route builds them.
export interface FileReview {
  report: Report
  // Aligned with `report.pulls`; undefined for a pull in another build.
  timelines: (object | undefined)[]
  // One per `report.pulls` (plan 009 D4).
  starts: number[]
  // The log's zone name of each pull, aligned with `starts` (plan 010 D1).
  zones: (string | undefined)[]
  leftOut: LeftOutPull[]
  // Keyed by night, each from that night's reviewed pulls only.
  unclassified: Record<string, UnclassifiedEncounter[]>
}

export interface FileNight {
  night: string
  name: string
  pulls: number
}

export interface NightReview {
  night: string | undefined
  report: Report
  timelines: (object | undefined)[]
  starts: number[]
  zones: (string | undefined)[]
  findings: Finding[]
  unclassified: UnclassifiedEncounter[]
  leftOut: LeftOutPull[]
}

export function buildReview(facts: Facts, guid: string, spec: Spec): FileReview {
  const report = spec.buildReport(facts, guid, spec.rules)
  const { pulls } = selectPulls(facts, guid, spec.rules.spec.pulls.min_raid_size)
  const byNight = new Map<string, typeof pulls>()
  for (const enc of pulls) {
    const night = nightOf(enc.start)
    byNight.set(night, [...(byNight.get(night) ?? []), enc])
  }
  return {
    report,
    timelines: spec.buildTimelines(facts, guid, spec.rules),
    starts: pulls.map((e) => e.start),
    zones: pulls.map((e) => e.zone),
    leftOut: report.left_out.map((l) => ({ ...l, start: facts.encounters[l.index - 1].start })),
    unclassified: Object.fromEntries([...byNight].map(([night, encs]) => [night, unclassifiedAbilities(facts, encs, abilityLookup(spec.rules))])),
  }
}

// Every pull of a file without a raid pull that has a roster, for the picker's empty state (plan 009
// D7); undefined when the file has none at all or holds a raid pull with a roster.
export function noRaidPulls(facts: Facts, spec: Spec): LeftOutPull[] | undefined {
  const { left_out } = selectPulls(facts, '', spec.rules.spec.pulls.min_raid_size)
  if (facts.encounters.length === 0 || left_out.some((l) => l.reason === 'not-in-roster')) return undefined
  return left_out.map((l) => ({ ...l, start: facts.encounters[l.index - 1].start }))
}

// The nights of the file's reviewed pulls, newest first, under History's night rule (plan 009 D5).
export function reviewNights(review: FileReview, source: (id: string, name: string) => Source): FileNight[] {
  const nights = new Map<string, { zone: string | undefined; encounterId: string; encounter: string }[]>()
  review.report.pulls.forEach((p, i) => {
    const night = nightOf(review.starts[i])
    nights.set(night, [...(nights.get(night) ?? []), { zone: review.zones[i], encounterId: p.encounter_id, encounter: p.encounter }])
  })
  return [...nights]
    .map(([night, pulls]) => ({ night, name: nightName(pulls, source), pulls: pulls.length }))
    .sort((a, b) => (a.night < b.night ? 1 : -1))
}

// One night of the file: its pulls renumbered 1…n, findings rebuilt under the current rules, and
// the left-out pulls that fall on it. With no night, no pulls and every left-out pull.
export function nightReview(review: FileReview, night: string | undefined, spec: Spec): NightReview {
  const keep = review.starts.map((s, i) => (nightOf(s) === night ? i : -1)).filter((i) => i >= 0)
  const onNight = (l: LeftOutPull) => night === undefined || nightOf(l.start) === night
  const leftOut = review.leftOut.filter(onNight)
  const report: Report = {
    ...review.report,
    pulls: keep.map((i, k) => ({ ...review.report.pulls[i], pull: k + 1 })),
    builds: keep.map((i) => review.report.builds[i]),
    left_out: review.report.left_out.filter((_, i) => onNight(review.leftOut[i])),
  }
  return {
    night,
    report,
    timelines: keep.map((i) => review.timelines[i]),
    starts: keep.map((i) => review.starts[i]),
    zones: keep.map((i) => review.zones[i]),
    findings: spec.buildFindings(report, spec.rules),
    unclassified: night === undefined ? [] : (review.unclassified[night] ?? []),
    leftOut,
  }
}
