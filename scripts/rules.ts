import { readdirSync, readFileSync } from 'node:fs'
import type { EncounterRules } from '../src/core/rules.ts'
import type { Rules as BeastMasteryRules } from '../src/specs/beast-mastery/rules.ts'
import type { Rules } from '../src/specs/deep-sub/rules.ts'
import type { Rules as EnhancementRules } from '../src/specs/enhancement/rules.ts'
import { specs } from '../src/specs/index.ts'
import type { Spec } from '../src/specs/spec.ts'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

// Sorted like the oracle's glob, so a later file wins for a repeated encounter ID.
function loadEncounters(): Record<string, EncounterRules> {
  const encounters: Record<string, EncounterRules> = {}
  for (const f of readdirSync('rules/encounters').filter((f) => f.endsWith('.json')).sort()) {
    Object.assign(encounters, read(`rules/encounters/${f}`).encounters)
  }
  return encounters
}

export const loadRules = (): Rules => ({ spec: read('src/specs/deep-sub/rules.json'), encounters: loadEncounters() })

export const loadEnhancementRules = (): EnhancementRules =>
  ({ spec: read('src/specs/enhancement/rules.json'), encounters: loadEncounters() })

export const loadBeastMasteryRules = (): BeastMasteryRules =>
  ({ spec: read('src/specs/beast-mastery/rules.json'), encounters: loadEncounters() })

export const loadSpec = (rules: Rules = loadRules()): Spec => ({ ...specs['deep-sub'], rules })

export const loadBeastMasterySpec = (rules: BeastMasteryRules = loadBeastMasteryRules()): Spec => ({ ...specs['beast-mastery'], rules })

export const loadEnhancementSpec = (rules: EnhancementRules = loadEnhancementRules()): Spec => ({ ...specs.enhancement, rules })
