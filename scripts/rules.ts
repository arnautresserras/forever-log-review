import { readdirSync, readFileSync } from 'node:fs'
import type { EncounterRules } from '../src/core/rules.ts'
import type { Rules } from '../src/specs/deep-sub/rules.ts'
import { specs } from '../src/specs/index.ts'
import type { Spec } from '../src/specs/spec.ts'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

// Sorted like the oracle's glob, so a later file wins for a repeated encounter ID.
export function loadRules(): Rules {
  const encounters: Record<string, EncounterRules> = {}
  for (const f of readdirSync('rules/encounters').filter((f) => f.endsWith('.json')).sort()) {
    Object.assign(encounters, read(`rules/encounters/${f}`).encounters)
  }
  return { spec: read('src/specs/deep-sub/rules.json'), encounters }
}

export const loadSpec = (rules: Rules = loadRules()): Spec => ({ ...specs['deep-sub'], rules })
