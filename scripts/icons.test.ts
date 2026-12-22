import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { loadRules } from './rules.ts'

const icons: Record<string, string> = JSON.parse(readFileSync('src/icons.json', 'utf8'))
const { spec } = loadRules()

// Fix a failure here with `npm run icons`. Boss abilities are left out on purpose: tagging one must not
// need the script, and until it runs the ability shows the question mark.
test('every name the rules give an icon has one', () => {
  const names = [
    spec.class,
    spec.tree,
    ...Object.values(spec.findings).map((f) => f.icon),
    ...Object.values(spec.score.groups).flatMap((g) => Object.values(g.items).map((i: { icon: string }) => i.icon)),
    ...Object.keys(spec.top_rank),
    ...spec.timeline.lanes,
    'Unknown',
  ]
  expect(names.filter((n) => !(n in icons))).toEqual([])
})

test('icons.json and src/icons/ hold the same icons', () => {
  const used = new Set(Object.values(icons).map((i) => `${i}.jpg`))
  expect([...used].filter((f) => !existsSync(`src/icons/${f}`))).toEqual([])
  expect(readdirSync('src/icons').filter((f) => !used.has(f))).toEqual([])
})
