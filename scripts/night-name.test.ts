import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Pull, Report } from '../src/specs/deep-sub/report.ts'
import { buildSummary, nightName, type Source } from '../src/summary.ts'
import { loadRules, loadSpec } from './rules.ts'

const source = (id: string): Source =>
  ({ '3491': { path: 'rules/encounters/barrow-deeps.json', instance: 'The Barrow Deeps' } })[id]
const pull = (zone: string | undefined, encounterId: string) => ({ zone, encounterId, encounter: 'Testboss' })

describe('nightName', () => {
  it('a log zone wins over the rules name', () => {
    expect(nightName([pull('Frozen Halls', '3491')], source)).toBe('Frozen Halls')
  })

  it('a pull with no zone takes the rules name', () => {
    expect(nightName([pull(undefined, '3491')], source)).toBe('The Barrow Deeps')
  })

  it('no name at all gives Raid night', () => {
    expect(nightName([pull(undefined, '3486')], source)).toBe('Raid night')
    expect(nightName([], source)).toBe('Raid night')
  })

  it('two instances give "A and B" in pull order', () => {
    expect(nightName([pull('Frozen Halls', '1'), pull(undefined, '3491')], source)).toBe('Frozen Halls and The Barrow Deeps')
  })

  it('repeated names appear once', () => {
    expect(nightName([pull('The Barrow Deeps', '3484'), pull(undefined, '3491'), pull('The Barrow Deeps', '3486')], source)).toBe(
      'The Barrow Deeps',
    )
  })
})

describe('night summary title', () => {
  const rules = loadRules()
  const spec = loadSpec(rules)
  const sim = (JSON.parse(readFileSync('test-logs/sim-deep-sub.oracle.json', 'utf8')) as Report).pulls[0]
  const report: Report = {
    player: 'Testrogue-Realm-EU',
    guid: 'Player-1-0000000A',
    pulls: [1, 2].map((n): Pull => ({ ...sim, pull: n })),
    left_out: [],
    builds: [null, null],
  }
  const title = (zones?: (string | undefined)[]) =>
    buildSummary({ report, findings: [], unclassified: [], spec, source: () => undefined, zones }).title

  it('names the night from its zones, not its bosses', () => {
    expect(title(['The Barrow Deeps', undefined])).toBe('The Barrow Deeps')
    expect(title()).toBe('Raid night')
  })
})
