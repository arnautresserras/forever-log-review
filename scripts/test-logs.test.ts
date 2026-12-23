import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pullBuilds } from '../src/core/build.ts'
import { createParser, findPlayer, LogError } from '../src/core/parse.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { compare } from './compare.ts'
import { loadRules } from './rules.ts'

const rules = loadRules()
const txt = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()

function review(path: string) {
  const parser = createParser()
  parser.push(readFileSync(path, 'utf8'))
  const facts = parser.finish()
  const guid = findPlayer(facts, 'Testrogue-Realm-EU')
  return { ...buildReport(facts, guid, rules), builds: pullBuilds(facts, guid, rules.spec.pulls.min_raid_size) }
}

describe('synthetic logs match their committed oracle output', () => {
  it.each(txt('test-logs'))('%s', (f) => {
    const oracle = readFileSync(`test-logs/${f.replace(/\.txt$/, '.oracle.json')}`, 'utf8')
    const r = compare(oracle, review(`test-logs/${f}`), true)
    expect(r.mismatches).toEqual([])
    expect(r.unexpected).toEqual([])
    expect(r.notImplemented).toEqual([])
    expect(r.ok).toBe(true)
  })
})

describe('error logs raise the LogError their file names', () => {
  it.each(txt('test-logs/errors'))('%s', (f) => {
    let error: unknown
    try {
      review(`test-logs/errors/${f}`)
    } catch (e) {
      error = e
    }
    expect(error).toBeInstanceOf(LogError)
    expect((error as LogError).code).toBe(f.replace(/\.txt$/, ''))
  })
})
