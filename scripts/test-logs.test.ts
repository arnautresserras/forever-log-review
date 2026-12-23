import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pullBuilds } from '../src/core/build.ts'
import { createParser, findPlayer, LogError } from '../src/core/parse.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { buildReport as buildEnhancementReport } from '../src/specs/enhancement/report.ts'
import { compare } from './compare.ts'
import { loadEnhancementRules, loadRules } from './rules.ts'

const rules = loadRules()
const enhancementRules = loadEnhancementRules()
const txt = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()

function parse(path: string, player: string) {
  const parser = createParser()
  parser.push(readFileSync(path, 'utf8'))
  const facts = parser.finish()
  return { facts, guid: findPlayer(facts, player) }
}

function review(path: string) {
  const { facts, guid } = parse(path, 'Testrogue-Realm-EU')
  return { ...buildReport(facts, guid, rules), builds: pullBuilds(facts, guid, rules.spec.pulls.min_raid_size) }
}

function reviewEnhancement(path: string) {
  const { facts, guid } = parse(path, 'Testshaman-Realm-EU')
  return {
    ...buildEnhancementReport(facts, guid, enhancementRules),
    builds: pullBuilds(facts, guid, enhancementRules.spec.pulls.min_raid_size),
  }
}

function expectOracle(path: string, report: unknown) {
  const r = compare(readFileSync(path.replace(/\.txt$/, '.oracle.json'), 'utf8'), report, true)
  expect(r.mismatches).toEqual([])
  expect(r.unexpected).toEqual([])
  expect(r.notImplemented).toEqual([])
  expect(r.ok).toBe(true)
}

describe('synthetic logs match their committed oracle output', () => {
  it.each(txt('test-logs'))('%s', (f) => expectOracle(`test-logs/${f}`, review(`test-logs/${f}`)))
})

describe('Enhancement logs match their committed oracle output', () => {
  it.each(txt('test-logs/enhancement'))('%s', (f) =>
    expectOracle(`test-logs/enhancement/${f}`, reviewEnhancement(`test-logs/enhancement/${f}`)))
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
