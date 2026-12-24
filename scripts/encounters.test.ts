import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { EncounterFile } from '../src/summary.ts'

const dir = 'rules/encounters'
const encounters = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => Object.entries((JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as EncounterFile).encounters).map(([key, enc]) => ({ where: `${f} ${key}`, key, enc })))

const TAGS = ['avoidable', 'tank', 'unavoidable']

describe('the encounter rules files', () => {
  it.each(encounters)('$where is well formed', ({ key, enc }) => {
    if (!/^\d+$/.test(key)) expect(enc.name).toBe(key)
    for (const [id, a] of Object.entries(enc.abilities)) {
      expect(id).toMatch(/^\d+$/)
      expect(TAGS, a.name).toContain(a.tag)
    }
    for (const id of Object.keys(enc.free_cast_auras ?? {})) expect(id).toMatch(/^\d+$/)
    for (const [name, g] of Object.entries(enc.guide ?? {})) {
      expect(TAGS, name).toContain(g.tag)
      expect(g.source, name).toMatch(/^https:\/\//)
    }
  })

  it('lists each encounter key once', () => {
    const keys = encounters.map((e) => e.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
