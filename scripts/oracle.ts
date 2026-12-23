import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { pullBuilds } from '../src/core/build.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import type { Report } from '../src/specs/deep-sub/report.ts'
import type { Timeline } from '../src/specs/deep-sub/timeline.ts'
import { compare } from './compare.ts'
import { loadRules, loadSpec } from './rules.ts'
import { checkTimelines } from './timeline-check.ts'

const fixture = process.env.FIXTURE ?? 'fixtures/WoWCombatLog-121426_211114.txt'
const player = process.env.PLAYER ?? 'Karg-Threepeaks-PvP-EU'
const python = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3')
const script = 'oracle/reference_metrics.py'
const specsDir = 'oracle/specs'
const rulesDirs = ['rules/encounters', 'rules/classes']
const specRules = loadRules()
const spec = loadSpec(specRules)
// One cache per fixture and player: a shared file is judged fresh by mtime alone and would hold another
// run's output. Appended, never replacing the extension, so the cache can't overwrite the log.
// The default keeps its name because docs and task commands read fixtures/oracle.json.
const oracleJson = process.env.FIXTURE || process.env.PLAYER ? `${fixture}.${player}.oracle.json` : 'fixtures/oracle.json'
const strict = process.argv.includes('--strict')

if (!existsSync(fixture)) {
  console.error(`Oracle gate needs the private fixture at ${fixture} (gitignored, see docs/plans/ROADMAP.md D2)`)
  process.exit(2)
}

const testPlayer = 'Testrogue-Realm-EU'
const testLogs = 'test-logs'

// Python writes \r\n on Windows; committed oracle output must not depend on the OS.
function runOracle(log: string, name: string, out: string): boolean {
  const run = spawnSync(python, ['-I', script, log, name, spec.id], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (run.status !== 0) {
    console.error(`${log}: oracle failed\n${run.error?.message ?? run.stderr}`)
    return false
  }
  writeFileSync(out, run.stdout.replace(/\r\n/g, '\n'))
  return true
}

async function check(log: string, name: string, oracleOut: string): Promise<boolean> {
  const parser = createParser()
  for await (const chunk of createReadStream(log, 'utf8')) parser.push(chunk)
  const facts = parser.finish()
  const guid = findPlayer(facts, name)
  const report = spec.buildReport(facts, guid, spec.rules)
  const builds = pullBuilds(facts, guid, spec.rules.spec.pulls.min_raid_size)
  const r = compare(readFileSync(oracleOut, 'utf8'), { ...report, builds }, strict)
  const file = log.split('/').pop()
  console.log(`${file}: checked ${r.checked} · mismatches ${r.mismatches.length} · not implemented ${r.notImplemented.length} · unexpected ${r.unexpected.length}`)
  for (const m of r.mismatches) console.log(`  mismatch ${m}`)
  for (const u of r.unexpected) console.log(`  unexpected ${u}`)
  if (strict) {
    for (const key of new Set(r.notImplemented.map((p) => p.replace(/\[\d+\]/g, '[]')))) console.log(`  not implemented ${key}`)
  }
  // Plan 007 D9: the timeline primitives agree with the oracle-checked report.
  const timelines = spec.buildTimelines(facts, guid, spec.rules)
  // The check reads Deep Sub's own pull and timeline keys, which the registry's Spec erases.
  const failures = checkTimelines(report as Report, timelines as Timeline[], specRules)
  const kb = Math.round(JSON.stringify(timelines).length / 1024)
  console.log(`${file}: timelines ${timelines.length} pulls · ${kb} KB · failures ${failures.length}`)
  for (const f of failures) console.log(`  timeline ${f}`)
  return r.ok && failures.length === 0
}

const mtime = (p: string) => statSync(p).mtimeMs
const sources = [script, 'oracle/shared.py', ...readdirSync(specsDir).filter((f) => f.endsWith('.py')).map((f) => `${specsDir}/${f}`)]
const rules = [...rulesDirs.flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`)), `src/specs/${spec.id}/rules.json`]
if (!existsSync(oracleJson) || mtime(oracleJson) < Math.max(mtime(fixture), ...[...sources, ...rules].map(mtime))) {
  console.log(`Regenerating ${oracleJson} with ${python}...`)
  if (!runOracle(fixture, player, oracleJson)) process.exit(1)
}

let ok = await check(fixture, player, oracleJson)
for (const f of readdirSync(testLogs).filter((f) => f.endsWith('.txt')).sort()) {
  const log = `${testLogs}/${f}`
  const out = log.replace(/\.txt$/, '.oracle.json')
  ok = runOracle(log, testPlayer, out) && (await check(log, testPlayer, out)) && ok
}
process.exit(ok ? 0 : 1)
