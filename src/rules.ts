import type { EncounterRules } from './core/rules.ts'
import { specs as modules } from './specs/index.ts'
import { withEncounters, type Spec } from './specs/spec.ts'
import { sourceIn, type EncounterFile, type Source } from './summary.ts'

// Sorted like the oracle's glob, so a later file wins for a repeated encounter ID (plan 003 D7).
const files = import.meta.glob<EncounterFile>('../rules/encounters/*.json', { eager: true, import: 'default' })
const paths = Object.keys(files).sort()

const encounters: Record<string, EncounterRules> = {}
for (const path of paths) Object.assign(encounters, files[path].encounters)

// Every spec by ID, ready to review with.
export const specs: Record<string, Spec> = Object.fromEntries(Object.entries(modules).map(([id, m]) => [id, withEncounters(m, encounters)]))

export const encounterSource = (id: string, name: string): Source => sourceIn(files, id, name)
