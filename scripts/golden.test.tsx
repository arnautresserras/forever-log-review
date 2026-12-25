// Every rendered page and stored record of the test logs, byte for byte (plan 012 D5). A diff is a
// visible change: fix the code. The files are updated only by a plan that intends the change.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import type { VNode } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it, vi } from 'vitest'
import { buildCard } from '../src/card.ts'
import { isOwnBuild } from '../src/core/build.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { HistoryView } from '../src/history-view.tsx'
import { historyGrid, lastNight, nightOf, toRecords, type PullRecord } from '../src/history.ts'
import { Night } from '../src/night.tsx'
import { PullCard } from '../src/pull.tsx'
import { buildReview, nightReview, reviewNights } from '../src/review.ts'
import { encounterSource, specs } from '../src/rules.ts'
import { similarPull } from '../src/similar.tsx'
import type { Spec } from '../src/specs/spec.ts'
import { buildSummary } from '../src/summary.ts'

const FIXTURE = 'fixtures/WoWCombatLog-121426_211114.txt'
const ORACLE = 'fixtures/oracle.json'
const none = () => {}
// What the similar kills card looks for a login in: there is none.
vi.stubGlobal('location', { href: 'http://localhost/' })
vi.stubGlobal('localStorage', { getItem: () => null })
const spec = specs['deep-sub']

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12)
const html = (page: VNode) =>
  renderToString(page).replace(/data:[^"]+/g, (uri) => `data:${hash(uri)}`).replaceAll('><', '>\n<')

const sorted = (_key: string, v: unknown) =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
    : v

function review(path: string, player: string, spec: Spec = specs['deep-sub']) {
  const parser = createParser()
  parser.push(readFileSync(path, 'utf8'))
  const facts = parser.finish()
  const file = buildReview(facts, findPlayer(facts, player), spec)
  const records = toRecords(file.report, file.starts, file.zones, { savedAt: '2026-01-01T00:00:00.000Z', commit: 'golden' }, file.timelines, spec.id)
  return { file, records }
}

// As the app shows a dropped log: each night with every boss unfolded, its pull cards, then History.
function pages({ file, records }: ReturnType<typeof review>, stored: PullRecord[] = records, spec: Spec = specs['deep-sub']): string {
  const { guid, player } = file.report
  const nights = reviewNights(file, encounterSource).map((n) => n.night)
  const out: string[] = []
  for (const night of nights.length ? nights : [undefined]) {
    const shown = nightReview(file, night, spec)
    const startedAt = shown.starts[0]
    const previous = startedAt === undefined ? undefined : lastNight(stored, guid, nightOf(startedAt), spec)
    const summary = buildSummary({ ...shown, spec, source: encounterSource, startedAt, previous })
    const open = new Set(summary.sections.map((s) => s.encounterId))
    out.push(html(<Night summary={summary} prefix="" open={open} onToggle={none} onOpen={none} focus={undefined} onFocused={none} />))
    shown.report.pulls.forEach(({ pull }, i) => {
      const card = buildCard({ ...shown, spec, pull })
      // A pull in another build has none (plan 013 D12).
      if ((card !== undefined) !== isOwnBuild(shown.report.builds[i], spec.rules.spec)) throw new Error(`pull ${pull} ${card ? 'has a' : 'has no'} card`)
      if (card) out.push(html(<PullCard card={card} prefix="" similar={similarPull({ ...shown, spec, pull })} />))
    })
  }
  out.push(html(<HistoryView grid={historyGrid(stored, guid, spec)} player={player} spec={spec} />))
  return `${out.join('\n\n')}\n`
}

async function check(path: string, player: string, out: string, spec: Spec = specs['deep-sub']) {
  const r = review(path, player, spec)
  const drawn = pages(r, r.records, spec)
  expect(drawn).not.toMatch(/NaN|undefined|Infinity/)
  await expect(drawn).toMatchFileSnapshot(`${out}.html`)
  await expect(`${JSON.stringify(r.records, sorted, 1)}\n`).toMatchFileSnapshot(`${out}.records.json`)
}

const PLAYER = 'Testrogue-Realm-EU'

it('a card draws without windows, a tall lane or points in a chart', () => {
  const { file } = review('test-logs/night-a.txt', PLAYER)
  const card = buildCard({ ...nightReview(file, nightOf(file.starts[0]), spec), spec, pull: 1 })!
  const timeline: typeof card.timeline = {
    ...card.timeline,
    lanes: [{ name: 'Casts', kind: 'icons', marks: [{ t: 1, spell: 'Garrote', title: 'Garrote', highlight: false }] }],
    windows: [],
    charts: [{ label: 'Mana', icon: 'Mage', class: 'tl-mana', max: 100, scale: [{ value: 0 }], points: [], toEnd: true, spans: [] }],
  }
  const page = html(<PullCard card={{ ...card, timeline }} prefix="" />)
  expect(page).toContain('Mana</text>')
  expect(page).toMatch(/<path class="tl-mana" d(="")?[ />]/)
  expect(page).not.toMatch(/NaN|undefined|tl-window|tl-dm/)
})

it('a night of only other-build pulls draws', () => {
  const { file } = review('test-logs/night-a.txt', PLAYER)
  const shown = nightReview(file, nightOf(file.starts[0]), spec)
  const report = { ...shown.report, builds: shown.report.pulls.map(() => ({ class: 'Rogue', tree: 'Combat' })) }
  const summary = buildSummary({ ...shown, report, findings: spec.buildFindings(report, spec.rules), spec, source: encounterSource })
  const open = new Set(summary.sections.map((s) => s.encounterId))
  const page = html(<Night summary={summary} prefix="" open={open} onToggle={none} onOpen={none} focus={undefined} onFocused={none} />)
  expect(page).toContain('3 pulls')
  expect(page.match(/Combat · not reviewed/g)).toHaveLength(3)
  expect(page).toMatch(/Night score<\/span>\s*<span class="kpi-value num">\s*<span class="dim">—</)
  expect(page.match(/<table/g)).toHaveLength(2) // The overview and the pulls.
  expect(page).not.toContain('#pull-')
  expect(page).not.toMatch(/NaN|undefined|Infinity/)
})

const logsIn = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()

describe('pages and records match their golden files', () => {
  it.each(logsIn('test-logs'))('%s', async (f) => {
    await check(`test-logs/${f}`, PLAYER, `../test-logs/golden/${f.replace(/\.txt$/, '')}`)
  })

  it.each(logsIn('test-logs/enhancement'))('enhancement/%s', async (f) => {
    await check(`test-logs/enhancement/${f}`, 'Testshaman-Realm-EU', `../test-logs/golden/enhancement/${f.replace(/\.txt$/, '')}`, specs.enhancement)
  })

  it.each(logsIn('test-logs/beast-mastery'))('beast-mastery/%s', async (f) => {
    await check(`test-logs/beast-mastery/${f}`, 'Testhunter-Realm-EU', `../test-logs/golden/beast-mastery/${f.replace(/\.txt$/, '')}`, specs['beast-mastery'])
  })

  it('night-b.txt with night-a.txt stored, for the last-night comparison', async () => {
    const a = review('test-logs/night-a.txt', PLAYER)
    const b = review('test-logs/night-b.txt', PLAYER)
    await expect(pages(b, [...a.records, ...b.records])).toMatchFileSnapshot('../test-logs/golden/compared/night-b.html')
  })

  it('night-a.txt folded, and its cards without stored timelines', async () => {
    const { file, records } = review('test-logs/night-a.txt', PLAYER)
    const shown = { ...nightReview(file, nightOf(file.starts[0]), spec), timelines: [] }
    const summary = buildSummary({ ...shown, spec, source: encounterSource, startedAt: records[0].start })
    const out = [html(<Night summary={summary} prefix="" open={new Set()} onToggle={none} onOpen={none} focus={undefined} onFocused={none} />)]
    for (const { pull } of shown.report.pulls) {
      const card = buildCard({ ...shown, spec, pull })
      if (!card) throw new Error(`no card for pull ${pull}`)
      out.push(html(<PullCard card={card} prefix="" similar={similarPull({ ...shown, spec, pull })} />))
    }
    await expect(`${out.join('\n\n')}\n`).toMatchFileSnapshot('../test-logs/golden/compared/night-a-bare.html')
  })

  // The oracle's cached output names the fixture's player, so the name stays out of this file (roadmap D1).
  it.skipIf(!existsSync(FIXTURE) || !existsSync(ORACLE))('the private fixture', async () => {
    await check(FIXTURE, JSON.parse(readFileSync(ORACLE, 'utf8')).player, '../fixtures/golden/fixture')
  })
})
