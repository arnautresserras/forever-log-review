import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createParser, findPlayer, type Facts } from '../src/core/parse.ts'
import { buildReport as beastMasteryReport } from '../src/specs/beast-mastery/report.ts'
import { buildTimelines as beastMasteryTimelines } from '../src/specs/beast-mastery/timeline.ts'
import { buildReport as enhancementReport } from '../src/specs/enhancement/report.ts'
import { buildTimelines as enhancementTimelines } from '../src/specs/enhancement/timeline.ts'
import type { Report } from '../src/core/shared.ts'
import type { Timeline } from '../src/specs/deep-sub/timeline.ts'
import { compare } from './compare.ts'
import { loadBeastMasteryRules, loadEnhancementRules, loadRules, loadSpec } from './rules.ts'
import { checkBeastMasteryTimelines, checkEnhancementTimelines, checkTimelines } from './timeline-check.ts'

const SPEC_IDS = ['deep-sub', 'enhancement', 'beast-mastery'] as const
type SpecId = (typeof SPEC_IDS)[number]

const fixture = process.env.FIXTURE ?? 'fixtures/WoWCombatLog-121426_211114.txt'
const player = process.env.PLAYER ?? 'Karg-Threepeaks-PvP-EU'
// The spec the fixture's player is reviewed as; the test logs are always checked, each as its folder's.
const fixtureSpec = (process.env.SPEC ?? 'deep-sub') as SpecId
const python = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3')
const script = 'oracle/reference_metrics.py'
const specsDir = 'oracle/specs'
const rulesDirs = ['rules/encounters', 'rules/classes']
const deepSubRules = loadRules()
const deepSub = loadSpec(deepSubRules)
const enhancementRules = loadEnhancementRules()
const beastMasteryRules = loadBeastMasteryRules()
// One cache per fixture, player and spec: a shared file is judged fresh by mtime alone and would hold another
// run's output. Appended, never replacing the extension, so the cache can't overwrite the log.
// The default keeps its name because docs and task commands read fixtures/oracle.json.
const oracleJson = process.env.FIXTURE || process.env.PLAYER || process.env.SPEC
  ? `${fixture}.${player}${process.env.SPEC ? `.${fixtureSpec}` : ''}.oracle.json`
  : 'fixtures/oracle.json'
const strict = process.argv.includes('--strict')

if (!SPEC_IDS.includes(fixtureSpec)) {
  console.error(`Unknown SPEC '${fixtureSpec}'; known specs: ${SPEC_IDS.join(', ')}`)
  process.exit(2)
}
if (!existsSync(fixture)) {
  console.error(`Oracle gate needs the private fixture at ${fixture} (gitignored, see docs/plans/ROADMAP.md D2)`)
  process.exit(2)
}

// Test logs by folder: each folder's logs are one player's, reviewed as one spec (plan 013 D4).
const testLogs: { dir: string; player: string; spec: SpecId }[] = [
  { dir: 'test-logs', player: 'Testrogue-Realm-EU', spec: 'deep-sub' },
  { dir: 'test-logs/enhancement', player: 'Testshaman-Realm-EU', spec: 'enhancement' },
  { dir: 'test-logs/beast-mastery', player: 'Testhunter-Realm-EU', spec: 'beast-mastery' },
]

// Python writes \r\n on Windows; committed oracle output must not depend on the OS.
function runOracle(log: string, name: string, spec: SpecId, out: string): boolean {
  const run = spawnSync(python, ['-I', script, log, name, spec], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (run.status !== 0) {
    console.error(`${log}: oracle failed\n${run.error?.message ?? run.stderr}`)
    return false
  }
  writeFileSync(out, run.stdout.replace(/\r\n/g, '\n'))
  return true
}

// Plan 007 D9: the timeline primitives agree with the oracle-checked report.
function timelinesOk(file: string | undefined, facts: Facts, guid: string, report: Report, spec: SpecId): boolean {
  let timelines, failures
  if (spec === 'beast-mastery') {
    timelines = beastMasteryTimelines(facts, guid, beastMasteryRules)
    failures = checkBeastMasteryTimelines(report, timelines, beastMasteryRules)
  } else if (spec === 'enhancement') {
    timelines = enhancementTimelines(facts, guid, enhancementRules)
    failures = checkEnhancementTimelines(report, timelines, enhancementRules)
  } else {
    timelines = deepSub.buildTimelines(facts, guid, deepSub.rules)
    // The check reads Deep Sub's own timeline keys, which the registry's Spec erases.
    failures = checkTimelines(report, timelines as (Timeline | undefined)[], deepSubRules)
  }
  const kb = Math.round(JSON.stringify(timelines).length / 1024)
  console.log(`${file}: timelines ${timelines.length} pulls · ${kb} KB · failures ${failures.length}`)
  for (const f of failures) console.log(`  timeline ${f}`)
  return failures.length === 0
}

async function check(log: string, name: string, spec: SpecId, oracleOut: string): Promise<boolean> {
  const parser = createParser()
  for await (const chunk of createReadStream(log, 'utf8')) parser.push(chunk)
  const facts = parser.finish()
  const guid = findPlayer(facts, name)
  const report = spec === 'beast-mastery'
    ? beastMasteryReport(facts, guid, beastMasteryRules)
    : spec === 'enhancement'
      ? enhancementReport(facts, guid, enhancementRules)
      : deepSub.buildReport(facts, guid, deepSub.rules)
  const r = compare(readFileSync(oracleOut, 'utf8'), report, strict)
  const file = log.split('/').pop()
  console.log(`${file}: checked ${r.checked} · mismatches ${r.mismatches.length} · not implemented ${r.notImplemented.length} · unexpected ${r.unexpected.length}`)
  for (const m of r.mismatches) console.log(`  mismatch ${m}`)
  for (const u of r.unexpected) console.log(`  unexpected ${u}`)
  if (strict) {
    for (const key of new Set(r.notImplemented.map((p) => p.replace(/\[\d+\]/g, '[]')))) console.log(`  not implemented ${key}`)
  }
  return timelinesOk(file, facts, guid, report, spec) && r.ok
}

const mtime = (p: string) => statSync(p).mtimeMs
const sources = [script, 'oracle/shared.py', ...readdirSync(specsDir).filter((f) => f.endsWith('.py')).map((f) => `${specsDir}/${f}`)]
const rules = [...rulesDirs.flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`)), `src/specs/${fixtureSpec}/rules.json`]
if (!existsSync(oracleJson) || mtime(oracleJson) < Math.max(mtime(fixture), ...[...sources, ...rules].map(mtime))) {
  console.log(`Regenerating ${oracleJson} with ${python}...`)
  if (!runOracle(fixture, player, fixtureSpec, oracleJson)) process.exit(1)
}

let ok = await check(fixture, player, fixtureSpec, oracleJson)
for (const t of testLogs) {
  for (const f of readdirSync(t.dir).filter((f) => f.endsWith('.txt')).sort()) {
    const log = `${t.dir}/${f}`
    const out = log.replace(/\.txt$/, '.oracle.json')
    ok = runOracle(log, t.player, t.spec, out) && (await check(log, t.player, t.spec, out)) && ok
  }
}
process.exit(ok ? 0 : 1)
