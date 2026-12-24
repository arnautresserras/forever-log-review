// Times the core on the private fixture against the D10 budget (roadmap): read, parse, detect
// players, build the report and the timelines, median of 3 runs ≤ 3000 ms. Local only, like the
// oracle runner.
import { createReadStream, existsSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { detectPlayers } from '../src/core/build.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { loadBeastMasterySpec, loadEnhancementSpec, loadSpec } from './rules.ts'

const fixture = process.env.FIXTURE ?? 'fixtures/WoWCombatLog-121426_211114.txt'
const player = process.env.PLAYER ?? 'Karg-Threepeaks-PvP-EU'
const BUDGET_MS = 3000

if (!existsSync(fixture)) {
  console.error(`Benchmark needs the private fixture at ${fixture} (gitignored, see docs/plans/ROADMAP.md D2)`)
  process.exit(2)
}

const spec = loadSpec()
const { rules } = spec
const runs: number[] = []
for (let i = 1; i <= 3; i++) {
  const start = performance.now()
  const parser = createParser()
  for await (const chunk of createReadStream(fixture, 'utf8')) parser.push(chunk)
  const facts = parser.finish()
  const players = detectPlayers(facts, [spec, loadEnhancementSpec(), loadBeastMasterySpec()])
  const guid = findPlayer(facts, player)
  spec.buildReport(facts, guid, rules)
  spec.buildTimelines(facts, guid, rules)
  const ms = performance.now() - start
  runs.push(ms)
  console.log(`run ${i}: ${Math.round(ms)} ms (${facts.events.length} events, ${players.length} players)`)
}
const median = [...runs].sort((a, b) => a - b)[1]
console.log(`median ${Math.round(median)} ms (budget ${BUDGET_MS} ms)`)
process.exit(median <= BUDGET_MS ? 0 : 1)
