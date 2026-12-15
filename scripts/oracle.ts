import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { compare } from './compare.ts'
import { loadRules } from './rules.ts'

const fixture = process.env.FIXTURE ?? 'fixtures/WoWCombatLog-121426_211114.txt'
const player = process.env.PLAYER ?? 'Karg-Threepeaks-PvP-EU'
const python = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3')
const script = 'oracle/reference_metrics.py'
const rulesDir = 'rules/encounters'
const oracleJson = 'fixtures/oracle.json'
const strict = process.argv.includes('--strict')

if (!existsSync(fixture)) {
  console.error(`Oracle gate needs the private fixture at ${fixture} (gitignored, see docs/plans/ROADMAP.md D2)`)
  process.exit(2)
}

const testPlayer = 'Testrogue-Realm-EU'
const testLogs = 'test-logs'

// Python writes \r\n on Windows; committed oracle output must not depend on the OS.
function runOracle(log: string, name: string, out: string): boolean {
  const run = spawnSync(python, ['-I', script, log, name], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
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
  const r = compare(readFileSync(oracleOut, 'utf8'), buildReport(facts, findPlayer(facts, name), loadRules()), strict)
  const file = log.split('/').pop()
  console.log(`${file}: checked ${r.checked} · mismatches ${r.mismatches.length} · not implemented ${r.notImplemented.length} · unexpected ${r.unexpected.length}`)
  for (const m of r.mismatches) console.log(`  mismatch ${m}`)
  for (const u of r.unexpected) console.log(`  unexpected ${u}`)
  if (strict) {
    for (const key of new Set(r.notImplemented.map((p) => p.replace(/\[\d+\]/g, '[]')))) console.log(`  not implemented ${key}`)
  }
  return r.ok
}

const mtime = (p: string) => statSync(p).mtimeMs
const rules = [...readdirSync(rulesDir).map((f) => `${rulesDir}/${f}`), 'src/specs/deep-sub/rules.json']
if (!existsSync(oracleJson) || mtime(oracleJson) < Math.max(mtime(fixture), mtime(script), ...rules.map(mtime))) {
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
