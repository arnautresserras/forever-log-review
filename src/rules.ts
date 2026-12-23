import type { EncounterRules } from './core/rules.ts'
import spec from './specs/deep-sub/rules.json'
import type { Rules, SpecRules } from './specs/deep-sub/rules.ts'
import { sourceIn, type EncounterFile, type Source } from './summary.ts'

// Sorted like the oracle's glob, so a later file wins for a repeated encounter ID (plan 003 D7).
const files = import.meta.glob<EncounterFile>('../rules/encounters/*.json', { eager: true, import: 'default' })
const paths = Object.keys(files).sort()

const encounters: Record<string, EncounterRules> = {}
for (const path of paths) Object.assign(encounters, files[path].encounters)

export const rules: Rules = { spec: spec as SpecRules, encounters }

export const encounterSource = (id: string, name: string): Source => sourceIn(files, id, name)
