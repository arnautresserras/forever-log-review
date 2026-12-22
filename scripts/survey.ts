// Surveys the raid encounters in one or more logs: `npm run survey -- <file or folder>...`
// (default `fixtures/`). Writes docs/research/encounter-survey.md. Local only: it needs private logs.
import { createReadStream, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { loadRules } from './rules.ts'
import { createSurvey } from './survey-core.ts'

const OUT = 'docs/research/encounter-survey.md'
const inputs = process.argv.slice(2)
if (!inputs.length) inputs.push('fixtures')

const missing = inputs.filter((p) => !existsSync(p))
if (missing.length) {
  console.error(`Not found: ${missing.join(', ')}`)
  process.exit(2)
}
const files = inputs.flatMap((p) =>
  statSync(p).isDirectory() ? readdirSync(p).filter((f) => /^WoWCombatLog.*\.txt$/i.test(f)).map((f) => join(p, f)) : [p])
if (!files.length) {
  console.error(`No WoWCombatLog*.txt in ${inputs.join(', ')}`)
  process.exit(2)
}

const survey = createSurvey(loadRules().spec.pulls.min_raid_size)
for (const file of files) {
  console.log(`reading ${file}`)
  for await (const line of createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity })) survey.line(line)
}
const text = survey.markdown()
writeFileSync(OUT, text)
console.log(`wrote ${OUT} (${text.split('\n').filter((l) => l.startsWith('## ')).length} encounters)`)
