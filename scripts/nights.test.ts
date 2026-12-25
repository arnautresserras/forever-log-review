import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { loadRules } from './rules.ts'

const rules = loadRules()

function review(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  return buildReport(facts, findPlayer(facts, 'Testrogue-Realm-EU'), rules)
}

const dmWaitPulls = (name: string) =>
  buildFindings(review(name), rules).filter((f) => f.kind === 'dm-wait-near').map((f) => f.pull)

describe('the two synthetic nights', () => {
  it('night A holds Death Mark in every pull', () => {
    expect(dmWaitPulls('night-a')).toEqual([1, 2, 3])
  })

  it('night B holds Death Mark only in pull 2', () => {
    expect(dmWaitPulls('night-b')).toEqual([2])
  })

  it('both nights are the same rogue', () => {
    expect(review('night-a').guid).toBe(review('night-b').guid)
  })
})
