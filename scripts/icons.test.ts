import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { buildCard } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { nightOf } from '../src/history.ts'
import { buildReview, nightReview } from '../src/review.ts'
import { loadEnhancementRules, loadEnhancementSpec, loadRules } from './rules.ts'

const icons: Record<string, string> = JSON.parse(readFileSync('src/icons.json', 'utf8'))
const enhancement = loadEnhancementRules().spec

// Fix a failure here with `npm run icons`. Boss abilities are left out on purpose: tagging one must not
// need the script, and until it runs the ability shows the question mark.
test.each([['deep-sub', loadRules().spec], ['enhancement', enhancement]])('every name the %s rules give an icon has one', (_id, spec) => {
  const names = [
    spec.class,
    spec.tree,
    ...Object.values(spec.findings).map((f) => f.icon),
    ...Object.values(spec.score.groups).flatMap((g) => Object.values<{ icon: string }>(g.items).map((i) => i.icon)),
    ...Object.keys(spec.top_rank),
    ...spec.timeline.lanes,
    'Unknown',
    'Combat log',
  ]
  expect(names.filter((n) => !(n in icons))).toEqual([])
})

test('every name the Enhancement rules and card use besides those has one', () => {
  const names = new Set([
    ...Object.keys(enhancement.cooldowns_s), ...enhancement.uptime_auras, ...enhancement.self_auras, ...enhancement.shocks.spells,
    ...enhancement.shocks.slot_spells, enhancement.maelstrom.aura, enhancement.maelstrom.spender, enhancement.totems.recall,
  ])
  const spec = loadEnhancementSpec()
  for (const f of ['sim-enhancement', 'edges', 'other-build']) {
    const parser = createParser()
    parser.push(readFileSync(`test-logs/enhancement/${f}.txt`, 'utf8'))
    const facts = parser.finish()
    const file = buildReview(facts, findPlayer(facts, 'Testshaman-Realm-EU'), spec)
    const card = buildCard({ ...nightReview(file, nightOf(file.starts[0]), spec), spec, pull: 1 })!
    const { lanes, charts, auras, selfAuras, eventLane } = card.timeline
    for (const n of [
      ...card.kpis.flatMap((k) => k.icon ?? []),
      ...card.facts.flatMap((g) => g.rows.map((r) => r.icon)),
      ...card.articles.filter((a) => !a.kind.startsWith('avoidable')).flatMap((a) => a.icons),
      ...card.passed.map((p) => p.icon),
      // Boss abilities can reach neither: the lanes hold the player's casts.
      ...lanes.flatMap((l) => l.marks.map((m) => m.spell)),
      ...charts.map((c) => c.icon),
      ...[...auras, ...(selfAuras ?? [])].map((a) => a.aura),
      eventLane!.icon, ...eventLane!.marks.map((m) => m.spell),
    ]) names.add(n)
  }
  // Every totem a shaman can put down in the logs so far.
  for (const t of ['Searing', 'Stoneskin', 'Strength of Earth', 'Magma', 'Mana Spring', 'Mana Tide', 'Frost Resistance', 'Poison Cleansing', 'Disease Cleansing', 'Tremor', 'Earthbind', 'Windfury']) names.add(`${t} Totem`)
  names.add('Totemic Call')
  expect([...names].filter((n) => !(n in icons))).toEqual([])
})

test('icons.json and src/icons/ hold the same icons', () => {
  const used = new Set(Object.values(icons).map((i) => `${i}.jpg`))
  expect([...used].filter((f) => !existsSync(`src/icons/${f}`))).toEqual([])
  expect(readdirSync('src/icons').filter((f) => !used.has(f))).toEqual([])
})
