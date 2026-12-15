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

const mtime = (p: string) => statSync(p).mtimeMs
const rules = [...readdirSync(rulesDir).map((f) => `${rulesDir}/${f}`), 'src/specs/deep-sub/rules.json']
if (!existsSync(oracleJson) || mtime(oracleJson) < Math.max(mtime(fixture), mtime(script), ...rules.map(mtime))) {
  console.log(`Regenerating ${oracleJson} with ${python}...`)
  const run = spawnSync(python, ['-I', script, fixture, player], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (run.status !== 0) {
    console.error(run.error?.message ?? run.stderr)
    process.exit(1)
  }
  writeFileSync(oracleJson, run.stdout)
}

const parser = createParser()
for await (const chunk of createReadStream(fixture, 'utf8')) parser.push(chunk)
const facts = parser.finish()

const r = compare(readFileSync(oracleJson, 'utf8'), buildReport(facts, findPlayer(facts, player), loadRules()), strict)
console.log(`checked ${r.checked} · mismatches ${r.mismatches.length} · not implemented ${r.notImplemented.length} · unexpected ${r.unexpected.length}`)
for (const m of r.mismatches) console.log(`  mismatch ${m}`)
for (const u of r.unexpected) console.log(`  unexpected ${u}`)
if (strict) {
  for (const key of new Set(r.notImplemented.map((p) => p.replace(/\[\d+\]/g, '[]')))) console.log(`  not implemented ${key}`)
}
process.exit(r.ok ? 0 : 1)
