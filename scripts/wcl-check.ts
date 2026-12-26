// Compares a spec's metrics on one night's pulls between Warcraft Logs and the combat log (plan 015 T02, plan 016 T02, T03).
// `SPEC` is deep-sub (default), enhancement or beast-mastery; `PLAYER` is the log's name of who to compare, by default the oracle's player.
// Local only: it needs fixtures/ and `WCL_REPORT`, set in .env.local or the environment; `FIXTURE` is that night's log. Exits 1 on a difference EXPLAINED does not cover.
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { createParser, findPlayer, type Encounter, type Facts } from '../src/core/parse.ts'
import { isOwnBuild } from '../src/core/build.ts'
import { overlap, selectPulls, without } from '../src/core/pull.ts'
import type { SharedPull } from '../src/core/shared.ts'
import { damage } from '../src/specs/beast-mastery/card.ts'
import type { OwnPull as BeastMasteryPull } from '../src/specs/beast-mastery/report.ts'
import { scoreItems as beastMasteryScoreItems } from '../src/specs/beast-mastery/score.ts'
import type { Timeline as BeastMasteryTimeline } from '../src/specs/beast-mastery/timeline.ts'
import type { Pull } from '../src/specs/deep-sub/report.ts'
import { scoreItems } from '../src/specs/deep-sub/score.ts'
import type { Timeline } from '../src/specs/deep-sub/timeline.ts'
import type { OwnPull as EnhancementPull } from '../src/specs/enhancement/report.ts'
import { scoreItems as enhancementScoreItems } from '../src/specs/enhancement/score.ts'
import type { Timeline as EnhancementTimeline } from '../src/specs/enhancement/timeline.ts'
import { fights } from '../src/wcl/api.ts'
import type { ComparableSpec } from '../src/wcl/compare.ts'
import { toFacts } from '../src/wcl/facts.ts'
import { loadBeastMasteryRules, loadBeastMasterySpec, loadEnhancementRules, loadEnhancementSpec, loadRules, loadSpec } from './rules.ts'
import { cached, cachedKill, printPoints } from './wcl-cache.ts'

const LOG = process.env.FIXTURE ?? 'fixtures/WoWCombatLog-121426_211114.txt'
// The oracle's output names the player, so no script has to.
const ORACLE = 'fixtures/oracle.json'

// `alone` is the pull computed from the fight's events only, without what the log holds from before it.
interface Side<P = SharedPull, T = unknown> { pull: P; timeline: T; alone: P }
type Metrics = Map<string, number | string>

// `holds` checks the cause against the pull's own data, so an entry cannot cover another difference.
interface Explained<S extends Side> { metric: string; cause: string; holds(log: S, wcl: S): boolean }

interface Check<S extends Side> { spec: ComparableSpec; metrics(p: S['pull']): Metrics; explained: Explained<S>[] }

const DEEP_SUB_EXPLAINED: Explained<Side<Pull, Timeline>>[] = [
  {
    metric: 'cp_check matched',
    cause: "combo points from before the pull are not in the fight's events, so its first finisher does not match",
    holds: (log, wcl) => {
      const [miss, ...rest] = wcl.pull.cp_check.misses
      const first = wcl.timeline.casts.find((c) => c.cp > 0)
      return log.timeline.cp[0].cp > 0 && wcl.timeline.cp[0].cp === 0 && miss !== undefined &&
        Math.abs(miss.t_s - (first?.t ?? Infinity)) <= 0.1 && rest.length === log.pull.cp_check.misses.length
    },
  },
]

const rules = loadRules()
const enhancementRules = loadEnhancementRules()
const beastMasteryRules = loadBeastMasteryRules()

const ENHANCEMENT_EXPLAINED: Explained<Side<EnhancementPull, EnhancementTimeline>>[] = [
  {
    metric: 'shock_idle_per_min',
    cause: "mana from before the pull is not in the fight's events, so the time to the first cast or swing is not counted",
    holds: (log, wcl) => {
      const { shocks } = enhancementRules.spec
      const slot = [...shocks.spells, ...shocks.slot_spells]
      const firstMana = wcl.timeline.mana[0]?.t ?? Infinity
      const firstShock = wcl.timeline.casts.find((c) => slot.includes(c.spell))?.t ?? Infinity
      const uncounted = overlap(0, Math.min(firstMana, firstShock), without(log.timeline.alive, log.timeline.adds))
      const min = enhancementRules.spec.findings['shock-idle'].min_mana_pct
      // Both are rounded to 0.1 s.
      return Math.abs(log.pull.shock_idle_s[min] - wcl.pull.shock_idle_s[min] - uncounted) <= 0.11
    },
  },
  {
    metric: 'totems count',
    cause: "totems from before the pull are not in the fight's events",
    holds: (log, wcl) => {
      const during = log.timeline.totems.filter((t) => t.t >= 0)
      return during.length < log.timeline.totems.length && during.length === wcl.timeline.totems.length &&
        during.every((t, i) => t.spell === wcl.timeline.totems[i].spell && Math.abs(t.t - wcl.timeline.totems[i].t) <= 0.1)
    },
  },
]

const BEAST_MASTERY_EXPLAINED: Explained<Side<BeastMasteryPull, BeastMasteryTimeline>>[] = [
  ...[
    'serpent_sting_uptime', 'bestial_wrath_hold_s', 'rapid_fire_hold_s', 'hawk_idle_per_min', 'hawk_idle_s',
    ...[beastMasteryRules.spec.aimed_shot.low_mana, beastMasteryRules.spec.aimed_shot.top_mana].map((cost) => `aimed_idle_s ${cost}`),
  ].map((metric): Explained<Side<BeastMasteryPull, BeastMasteryTimeline>> => ({
    metric,
    cause: "mana and casts from before the pull are not in the fight's events",
    holds: (log, wcl) => {
      const [a, b] = [log.alone, wcl.pull].map((p) => beastMasteryMetrics(p).get(metric))
      // Both are rounded to 0.1.
      return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 0.11
    },
  })),
  {
    metric: 'hunters_mark_pct',
    cause: 'a mark up all pull and never refreshed has no event in the report',
    holds: (log, wcl) => {
      const { mark } = beastMasteryRules.spec.support
      return !wcl.timeline.auras.some((a) => a.aura === mark) && [0, 100].includes(log.pull.support.hunters_mark_pct)
    },
  },
]

// Every compared value by metric name, flattened.
function deepSubMetrics(p: Pull): Metrics {
  const out: Metrics = new Map()
  for (const items of Object.values(scoreItems(p))) for (const [k, v] of Object.entries(items)) out.set(k, v)
  for (const [spell, n] of Object.entries(p.casts)) out.set(`casts ${spell}`, n)
  out.set('boss_dps_alive', p.boss_dps_alive)
  out.set('free_casts_s', p.free_casts_s)
  out.set('cp_check matched', p.cp_check.matched)
  out.set('cp_check total', p.cp_check.total)
  out.set('deadly avg_stacks', p.deadly.avg_stacks)
  out.set('deadly pct_at_5', p.deadly.pct_at_5)
  out.set('deadly drops', p.deadly.drops.length)
  p.deadly.drops.forEach((d, i) => {
    out.set(`deadly drop ${i + 1} at`, d.at)
    out.set(`deadly drop ${i + 1} off_s`, d.off_s)
    out.set(`deadly drop ${i + 1} cause`, d.cause)
  })
  return out
}

function enhancementMetrics(p: EnhancementPull): Metrics {
  const out: Metrics = new Map()
  for (const items of Object.values(enhancementScoreItems(p, enhancementRules))) for (const [k, v] of Object.entries(items)) out.set(k, v)
  for (const [spell, n] of Object.entries(p.casts)) out.set(`casts ${spell}`, n)
  out.set('boss_dps_alive', p.boss_dps_alive)
  out.set('stormstrike_holds count', p.stormstrike_holds.length)
  p.stormstrike_holds.forEach((h, i) => {
    out.set(`stormstrike_hold ${i + 1} ready_s`, h.ready_s)
    out.set(`stormstrike_hold ${i + 1} held_s`, h.held_s)
  })
  out.set('maelstrom_holds count', p.maelstrom_holds.length)
  p.maelstrom_holds.forEach((h, i) => {
    out.set(`maelstrom_hold ${i + 1} from_s`, h.from_s)
    out.set(`maelstrom_hold ${i + 1} held_s`, h.held_s)
    out.set(`maelstrom_hold ${i + 1} used`, String(h.used))
  })
  for (const [aura, pct] of Object.entries(p.self_uptime_pct)) out.set(`self_uptime_pct ${aura}`, pct)
  if (p.mana.end_pct !== null) out.set('mana end_pct', p.mana.end_pct)
  out.set('windfury procs count', p.windfury.procs)
  out.set('windfury longest_gap_s', p.windfury.longest_gap_s)
  out.set('totems count', p.totems.length)
  return out
}

function beastMasteryMetrics(p: BeastMasteryPull): Metrics {
  const out: Metrics = new Map()
  for (const items of Object.values(beastMasteryScoreItems(p))) for (const [k, v] of Object.entries(items)) if (v !== undefined) out.set(k, v)
  for (const [spell, n] of Object.entries(p.casts)) out.set(`casts ${spell}`, n)
  const { dps, share } = damage(p)
  out.set('shown dps', dps)
  for (const [source, pct] of Object.entries(share)) out.set(`shown damage_pct ${source}`, pct)
  out.set('pet damage_pct', p.pet.damage_pct)
  out.set('pet hawk_damage_pct', p.pet.hawk_damage_pct)
  out.set('pet deaths count', p.pet.deaths.length)
  p.pet.deaths.forEach((d, i) => {
    out.set(`pet death ${i + 1} at_s`, d.at_s)
    out.set(`pet death ${i + 1} back_s`, d.back_s ?? 'never')
  })
  out.set('pet idle_gaps count', p.pet.idle_gaps.length)
  p.pet.idle_gaps.forEach((g, i) => {
    out.set(`pet idle_gap ${i + 1} from_s`, g.from_s)
    out.set(`pet idle_gap ${i + 1} gap_s`, g.gap_s)
  })
  for (const [mana, s] of Object.entries(p.aimed_idle_s)) out.set(`aimed_idle_s ${mana}`, s)
  out.set('hawk_idle_s', p.hawk_idle_s)
  if (p.mana.end_pct !== null) out.set('mana end_pct', p.mana.end_pct)
  out.set('hunters_mark_pct', p.support.hunters_mark_pct)
  return out
}

const CHECKS: Record<string, Check<Side>> = {
  'deep-sub': { spec: { ...loadSpec(rules), rules }, metrics: deepSubMetrics, explained: DEEP_SUB_EXPLAINED } satisfies Check<Side<Pull, Timeline>>,
  enhancement: {
    spec: { ...loadEnhancementSpec(enhancementRules), rules: enhancementRules }, metrics: enhancementMetrics, explained: ENHANCEMENT_EXPLAINED,
  } satisfies Check<Side<EnhancementPull, EnhancementTimeline>>,
  'beast-mastery': {
    spec: { ...loadBeastMasterySpec(beastMasteryRules), rules: beastMasteryRules }, metrics: beastMasteryMetrics, explained: BEAST_MASTERY_EXPLAINED,
  } satisfies Check<Side<BeastMasteryPull, BeastMasteryTimeline>>,
}

const id = process.env.SPEC ?? 'deep-sub'
if (!Object.hasOwn(CHECKS, id)) {
  console.error(`Unknown SPEC '${id}'; known specs: ${Object.keys(CHECKS).join(', ')}`)
  process.exit(2)
}
const { spec, metrics, explained } = CHECKS[id]
const code = process.env.WCL_REPORT
if (!code || !existsSync(LOG) || !(process.env.PLAYER || (id === 'deep-sub' && existsSync(ORACLE)))) {
  console.error(`Needs WCL_REPORT in .env.local, ${LOG}, and PLAYER or, for Deep Sub, ${ORACLE}`)
  process.exit(2)
}

const COUNT = /^(casts |cp_check|deadly drops$)| count$/
function same(metric: string, a: number | string | undefined, b: number | string | undefined): boolean {
  if (typeof a !== 'number' || typeof b !== 'number') return a === b
  if (COUNT.test(metric)) return a === b
  return Math.abs(a - b) <= (/dps/.test(metric) ? Math.abs(a) * 0.01 : 0.5)
}

// As resourceMetrics, over the casts alone.
function cappedFromCasts(facts: Facts, guid: string, enc: Encounter, tl: Timeline): number {
  const castTimes = new Set(facts.events.slice(enc.first, enc.last + 1)
    .filter((e) => e.kind === 'SPELL_CAST_SUCCESS' && e.src === guid).map((e) => Math.round((e.t - enc.start) * 1e4) / 1e4))
  const samples = tl.energy.filter((s) => castTimes.has(s.t))
  let capped = 0
  for (let j = 1; j < samples.length; j++) {
    const [a, b] = [samples[j - 1], samples[j]]
    if (a.energy >= rules.spec.energy_cap && b.energy >= rules.spec.energy_cap && overlap(a.t, b.t, tl.alive) > 0) {
      capped += b.t - a.t - overlap(a.t, b.t, tl.adds) - overlap(a.t, b.t, tl.free)
    }
  }
  return capped
}

const fmt = (v: number | string | undefined) => (typeof v === 'number' ? String(+v.toFixed(3)) : v ?? 'none')

const player = process.env.PLAYER ?? (JSON.parse(readFileSync(ORACLE, 'utf8')).player as string)
const parser = createParser()
for await (const chunk of createReadStream(LOG, 'utf8')) parser.push(chunk)
const log = parser.finish()
const guid = findPlayer(log, player)
const { pulls: logPulls, builds } = spec.buildReport(log, guid, spec.rules)
const logTimelines = spec.buildTimelines(log, guid, spec.rules)
const logEncs = selectPulls(log, guid, spec.rules.spec.pulls.min_raid_size).pulls

// The log's First-Last-Server-Region is `First Last` on Warcraft Logs.
const name = player.split('-').slice(0, -2).join(' ')
const wclFights = (await cached(`fights-${code}`, (client) => fights(client, code))).filter((f) => f.encounterID)

let unexplained = 0
let compared = 0
let pulls = 0
const unmatched: string[] = []
const rows: string[][] = []
const energy: string[][] = []
for (const boss of new Set(logEncs.map((enc) => enc.id))) {
  const encs = logEncs.map((enc, i) => ({ enc, i })).filter(({ enc }) => enc.id === boss)
  // Warcraft Logs drops very short pulls, so pulls pair up by length, in order.
  const theirFights = wclFights.filter((f) => String(f.encounterID) === boss)
  const matches = encs.flatMap(({ enc, i }) => {
    const at = theirFights.findIndex((f) => Math.abs((f.endTime - f.startTime) / 1000 - (enc.end - enc.start)) < 0.5)
    if (at < 0) unmatched.push(`${i + 1} ${enc.name} (${(enc.end - enc.start).toFixed(1)} s)`)
    return at < 0 ? [] : [{ enc, i, fight: theirFights.splice(0, at + 1)[at] }]
    // Left out after the pairing, which goes by the order of all the pulls.
  }).filter(({ i }) => isOwnBuild(builds[i], spec.rules.spec))
  const kills = await Promise.all(matches.map(({ fight }) => cachedKill({ id, wcl: spec.rules.spec.compare.wcl }, code, fight.id, name)))
  for (const [k, { enc, i }] of matches.entries()) {
    const wcl = toFacts(kills[k], spec.rules.spec.compare.wcl)
    const pull = spec.buildReport(wcl.facts, wcl.guid, spec.rules).pulls[0]
    const fight: Facts = {
      ...log, start: enc.start, events: log.events.slice(enc.first, enc.last + 1), encounters: [{ ...enc, first: 0, last: enc.last - enc.first }],
    }
    const ours: Side = { pull: logPulls[i], timeline: logTimelines[i], alone: spec.buildReport(fight, guid, spec.rules).pulls[0] }
    const theirs: Side = { pull, alone: pull, timeline: spec.buildTimelines(wcl.facts, wcl.guid, spec.rules)[0] }
    pulls++
    const a = metrics(logPulls[i])
    const b = metrics(pull)
    for (const metric of new Set([...a.keys(), ...b.keys()])) {
      compared++
      if (same(metric, a.get(metric), b.get(metric))) continue
      const cause = explained.find((x) => x.metric === metric && x.holds(ours, theirs))?.cause
      if (!cause) unexplained++
      rows.push([String(i + 1), metric, fmt(a.get(metric)), fmt(b.get(metric)), cause ?? 'NOT EXPLAINED'])
    }
    if (id === 'deep-sub') {
      energy.push([
        `${i + 1} ${enc.name}`, fmt((logPulls[i] as Pull).energy_capped_s), fmt((pull as Pull).energy_capped_s),
        fmt(cappedFromCasts(log, guid, enc, ours.timeline as Timeline)),
        fmt(cappedFromCasts(wcl.facts, wcl.guid, wcl.facts.encounters[0], theirs.timeline as Timeline)),
      ])
    }
  }
}

function print(head: string[], body: string[][]): void {
  const width = head.map((h, c) => Math.max(h.length, ...body.map((r) => r[c].length)))
  for (const r of [head, ...body]) console.log(r.map((v, c) => v.padEnd(width[c])).join('  ').trimEnd())
}
console.log()
if (energy.length) {
  print(['pull', 'energy capped s: log', 'WCL', 'from casts: log', 'WCL'], energy)
  console.log()
}
if (rows.length) print(['pull', 'metric that differs', 'log', 'WCL', 'cause'], rows)
if (unmatched.length) console.log(`\nNot on Warcraft Logs: ${unmatched.join(', ')}`)
console.log(`\n${pulls} pulls, ${compared} values compared, ${rows.length} differ, ${unexplained} not explained`)
await printPoints()
process.exit(unexplained || !pulls ? 1 : 0)
