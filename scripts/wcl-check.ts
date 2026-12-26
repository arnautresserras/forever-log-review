// Compares the app's Deep Sub metrics on one night's pulls between Warcraft Logs and the combat log (plan 015 T02).
// Local only: it needs fixtures/ and `WCL_REPORT`, set in .env.local or the environment; `FIXTURE` is that night's log. Exits 1 on a difference EXPLAINED does not cover.
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { createParser, findPlayer, type Encounter, type Facts } from '../src/core/parse.ts'
import { overlap, selectPulls } from '../src/core/pull.ts'
import { buildReport, type Pull } from '../src/specs/deep-sub/report.ts'
import { scoreItems } from '../src/specs/deep-sub/score.ts'
import { buildTimelines, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { fights } from '../src/wcl/api.ts'
import { toFacts } from '../src/wcl/facts.ts'
import { loadRules } from './rules.ts'
import { cached, cachedKill, printPoints } from './wcl-cache.ts'

const LOG = process.env.FIXTURE ?? 'fixtures/WoWCombatLog-121426_211114.txt'
// The oracle's output names the player, so no script has to.
const ORACLE = 'fixtures/oracle.json'

interface Side { pull: Pull; timeline: Timeline }

// `holds` checks the cause against the pull's own data, so an entry cannot cover another difference.
const EXPLAINED: { metric: string; cause: string; holds: (log: Side, wcl: Side) => boolean }[] = [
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

const code = process.env.WCL_REPORT
if (!code || !existsSync(LOG) || !existsSync(ORACLE)) {
  console.error(`Needs WCL_REPORT in .env.local, ${LOG} and ${ORACLE}`)
  process.exit(2)
}
const rules = loadRules()

// Every compared value by metric name, flattened.
function metrics(p: Pull): Map<string, number | string> {
  const out = new Map<string, number | string>()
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

const COUNT = /^(casts |cp_check|deadly drops$)/
function same(metric: string, a: number | string | undefined, b: number | string | undefined): boolean {
  if (typeof a !== 'number' || typeof b !== 'number') return a === b
  if (COUNT.test(metric)) return a === b
  return Math.abs(a - b) <= (metric === 'boss_dps_alive' ? Math.abs(a) * 0.01 : 0.5)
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

const player = JSON.parse(readFileSync(ORACLE, 'utf8')).player as string
const parser = createParser()
for await (const chunk of createReadStream(LOG, 'utf8')) parser.push(chunk)
const log = parser.finish()
const guid = findPlayer(log, player)
const logPulls = buildReport(log, guid, rules).pulls as Pull[]
const logTimelines = buildTimelines(log, guid, rules) as Timeline[]
const logEncs = selectPulls(log, guid, rules.spec.pulls.min_raid_size).pulls

// The log's First-Last-Server-Region is `First Last` on Warcraft Logs.
const name = player.split('-').slice(0, -2).join(' ')
const wclFights = (await cached(`fights-${code}`, (client) => fights(client, code))).filter((f) => f.encounterID)

let unexplained = 0
let compared = 0
const unmatched: string[] = []
const rows: string[][] = []
const energy: string[][] = []
for (const id of new Set(logEncs.map((enc) => enc.id))) {
  const encs = logEncs.map((enc, i) => ({ enc, i })).filter(({ enc }) => enc.id === id)
  // Warcraft Logs drops very short pulls, so pulls pair up by length, in order.
  const theirFights = wclFights.filter((f) => String(f.encounterID) === id)
  const matches = encs.flatMap(({ enc, i }) => {
    const at = theirFights.findIndex((f) => Math.abs((f.endTime - f.startTime) / 1000 - (enc.end - enc.start)) < 0.5)
    if (at < 0) unmatched.push(`${i + 1} ${enc.name} (${(enc.end - enc.start).toFixed(1)} s)`)
    return at < 0 ? [] : [{ enc, i, fight: theirFights.splice(0, at + 1)[at] }]
  })
  const kills = await Promise.all(matches.map(({ fight }) => cachedKill({ id: 'deep-sub', wcl: rules.spec.compare.wcl }, code, fight.id, name)))
  for (const [k, { enc, i }] of matches.entries()) {
    const wcl = toFacts(kills[k])
    const pull = buildReport(wcl.facts, wcl.guid, rules).pulls[0] as Pull
    const ours: Side = { pull: logPulls[i], timeline: logTimelines[i] }
    const theirs: Side = { pull, timeline: buildTimelines(wcl.facts, wcl.guid, rules)[0] as Timeline }
    const a = metrics(logPulls[i])
    const b = metrics(pull)
    for (const metric of new Set([...a.keys(), ...b.keys()])) {
      compared++
      if (same(metric, a.get(metric), b.get(metric))) continue
      const cause = EXPLAINED.find((x) => x.metric === metric && x.holds(ours, theirs))?.cause
      if (!cause) unexplained++
      rows.push([String(i + 1), metric, fmt(a.get(metric)), fmt(b.get(metric)), cause ?? 'NOT EXPLAINED'])
    }
    energy.push([
      `${i + 1} ${enc.name}`, fmt(logPulls[i].energy_capped_s), fmt(pull.energy_capped_s),
      fmt(cappedFromCasts(log, guid, enc, ours.timeline)), fmt(cappedFromCasts(wcl.facts, wcl.guid, wcl.facts.encounters[0], theirs.timeline)),
    ])
  }
}

function print(head: string[], body: string[][]): void {
  const width = head.map((h, c) => Math.max(h.length, ...body.map((r) => r[c].length)))
  for (const r of [head, ...body]) console.log(r.map((v, c) => v.padEnd(width[c])).join('  ').trimEnd())
}
console.log()
print(['pull', 'energy capped s: log', 'WCL', 'from casts: log', 'WCL'], energy)
console.log()
if (rows.length) print(['pull', 'metric that differs', 'log', 'WCL', 'cause'], rows)
if (unmatched.length) console.log(`\nNot on Warcraft Logs: ${unmatched.join(', ')}`)
console.log(`\n${energy.length} pulls, ${compared} values compared, ${rows.length} differ, ${unexplained} not explained`)
await printPoints()
process.exit(unexplained || !energy.length ? 1 : 0)
