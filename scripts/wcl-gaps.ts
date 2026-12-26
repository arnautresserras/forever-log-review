// Compares one pull of a local log with the best similar kills on Warcraft Logs (plan 015 T03).
//   npm run wcl-gaps -- <log> <player> <pull>
// `SPEC` is deep-sub (default), enhancement or beast-mastery.
// Local only: it needs .env.local. Writes fixtures/wcl/gaps-<encounter>-<pull>.json, with the spec after `gaps-` for all but Deep Sub, which holds names; prints none.
import { createReadStream, writeFileSync } from 'node:fs'
import { isOwnBuild } from '../src/core/build.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { WclError } from '../src/wcl/api.ts'
import { compare, notes, type CastTimeline, type ComparableSpec } from '../src/wcl/compare.ts'
import { pickKills } from '../src/wcl/pick.ts'
import {
  loadBeastMasteryRules, loadBeastMasterySpec, loadEnhancementRules, loadEnhancementSpec, loadRules, loadSpec,
} from './rules.ts'
import { cachedKill, cachedRankings, prefix, printPoints } from './wcl-cache.ts'

const [log, player, n] = process.argv.slice(2).filter((a) => a !== '--fresh')
if (!log || !player || !Number.isInteger(Number(n))) {
  console.error('Usage: npm run wcl-gaps -- <log> <player> <pull> [--fresh]')
  process.exit(2)
}

const rules = loadRules()
const enhancementRules = loadEnhancementRules()
const beastMasteryRules = loadBeastMasteryRules()
const SPECS: Record<string, ComparableSpec> = {
  'deep-sub': { ...loadSpec(rules), rules },
  enhancement: { ...loadEnhancementSpec(enhancementRules), rules: enhancementRules },
  'beast-mastery': { ...loadBeastMasterySpec(beastMasteryRules), rules: beastMasteryRules },
}
const specID = process.env.SPEC ?? 'deep-sub'
if (!Object.hasOwn(SPECS, specID)) {
  console.error(`Unknown SPEC '${specID}'; known specs: ${Object.keys(SPECS).join(', ')}`)
  process.exit(2)
}

const fmt = (v: number | null) => (v === null ? '-' : String(+v.toFixed(2)))

async function main() {
  const spec = SPECS[specID]
  const { rules } = spec
  const source = { id: spec.id, wcl: rules.spec.compare.wcl }
  const parser = createParser()
  for await (const chunk of createReadStream(log, 'utf8')) parser.push(chunk)
  const facts = parser.finish()
  const guid = findPlayer(facts, player)
  const report = spec.buildReport(facts, guid, rules)
  const at = Number(n) - 1
  const pull = report.pulls[at]
  if (!pull) throw new Error(`The log has ${report.pulls.length} pulls, not ${n}`)
  if (!isOwnBuild(report.builds[at], rules.spec)) throw new Error(`Pull ${n} was played in another build`)
  const timeline = spec.buildTimelines(facts, guid, rules)[at] as CastTimeline

  const id = Number(pull.encounter_id)
  const { picks, read } = await pickKills(
    (page) => cachedRankings(source, id, page),
    { player, duration_s: pull.duration_s, kill: pull.kill })
  const kills = []
  for (const p of picks) kills.push(await cachedKill(source, p.code, p.fightID, p.name))
  const comparison = compare({ pull, timeline }, kills, spec)
  const { rows, used, dropped } = comparison
  const tiers = new Map(notes(comparison, spec).map((note) => [note.row, note.tier]))

  const path = `fixtures/wcl/gaps-${prefix(source)}${id}-${n}.json`
  writeFileSync(path, JSON.stringify({
    encounter: pull.encounter, pull: pull.pull, kill: pull.kill, duration_s: pull.duration_s, read, picks, rows, used, dropped,
  }, null, 1))

  console.log(`\n${pull.encounter}, pull ${n}: ${pull.kill ? 'kill' : 'wipe'} of ${pull.duration_s} s. ${read} ranks read, ${picks.length} kills picked, ${dropped.length} dropped`)
  picks.forEach((p, i) =>
    console.log(`  rank ${p.rank}, ${p.duration_s.toFixed(1)} s${dropped.filter((d) => d.index === i).map((d) => `, dropped: ${d.reason}`).join('')}`))
  const table = [
    ['row', '', 'pull', 'median', 'min', 'max', 'kills', 'better', 'note'],
    ...rows.map((r) => [r.kind, r.key, fmt(r.pull), fmt(r.median), fmt(r.min), fmt(r.max), String(r.kills), r.better ?? '', tiers.get(r) ?? '']),
  ]
  const width = table[0].map((_, c) => Math.max(...table.map((r) => r[c].length)))
  console.log()
  for (const r of table) console.log(r.map((v, c) => v.padEnd(width[c])).join('  ').trimEnd())
  console.log(`\nWrote ${path}`)
  await printPoints()
}

try {
  await main()
} catch (e) {
  console.error(e instanceof WclError ? `${e.code}: ${e.message}` : (e as Error).message)
  process.exit(1)
}
