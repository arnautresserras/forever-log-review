import spec from './specs/deep-sub/rules.json'
import type { EncounterRules, Rules, SpecRules } from './specs/deep-sub/rules.ts'

type EncounterFile = { instance?: { id: number; name: string }; encounters: Record<string, EncounterRules> }

// Sorted like the oracle's glob, so a later file wins for a repeated encounter ID (plan 003 D7).
const files = import.meta.glob<EncounterFile>('../rules/encounters/*.json', { eager: true, import: 'default' })
const paths = Object.keys(files).sort()

const encounters: Record<string, EncounterRules> = {}
for (const path of paths) Object.assign(encounters, files[path].encounters)

export const rules: Rules = { spec: spec as SpecRules, encounters }

// The file that tags an encounter's abilities, as a repo path, and its instance name.
export function encounterSource(id: string): { path: string; instance?: string } | undefined {
  const path = paths.findLast((p) => id in files[p].encounters)
  return path === undefined ? undefined : { path: path.replace(/^\.\.\//, ''), instance: files[path].instance?.name }
}
