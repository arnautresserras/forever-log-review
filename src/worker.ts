import { createParser, detectRogues, LogError, type Facts, type LogErrorCode } from './core/parse.ts'
import { unclassifiedAbilities, type UnclassifiedEncounter } from './core/unclassified.ts'
import { buildFindings, type Finding } from './specs/deep-sub/findings.ts'
import { buildReport, type Report } from './specs/deep-sub/report.ts'
import spec from './specs/deep-sub/rules.json'
import type { EncounterRules, Rules, SpecRules } from './specs/deep-sub/rules.ts'

export type ToWorker = { type: 'open'; file: File } | { type: 'review'; guid: string }

export type FromWorker =
  | { type: 'progress'; bytes: number; total: number }
  | { type: 'rogues'; rogues: { guid: string; name: string }[]; startedAt?: number }
  | { type: 'review'; report: Report; findings: Finding[]; unclassified: UnclassifiedEncounter[]; ms: number }
  | { type: 'error'; code: LogErrorCode | 'unexpected'; line?: number; pull?: number; message: string }

// Sorted like the oracle's glob, so a later file wins for a repeated encounter ID (plan 003 D7).
const files = import.meta.glob<{ encounters: Record<string, EncounterRules> }>('../rules/encounters/*.json', {
  eager: true,
  import: 'default',
})
const encounters: Record<string, EncounterRules> = {}
for (const path of Object.keys(files).sort()) Object.assign(encounters, files[path].encounters)
const rules: Rules = { spec: spec as SpecRules, encounters }

const post = (msg: FromWorker) => postMessage(msg)

let facts: Facts | undefined

async function open(file: File): Promise<void> {
  const parser = createParser()
  let bytes = 0
  const counted = file.stream().pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, BufferSource>({
      transform(chunk, out) {
        bytes += chunk.byteLength
        out.enqueue(chunk)
      },
    }),
  )
  const reader = counted.pipeThrough(new TextDecoderStream()).getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parser.push(value)
    post({ type: 'progress', bytes, total: file.size })
  }
  facts = parser.finish()
  post({ type: 'rogues', rogues: detectRogues(facts, rules.spec.detect_spells), startedAt: facts.encounters[0]?.start })
}

function review(guid: string): void {
  const t0 = performance.now()
  const report = buildReport(facts as Facts, guid, rules)
  const findings = buildFindings(report, rules)
  const unclassified = unclassifiedAbilities(facts as Facts, rules.encounters)
  post({ type: 'review', report, findings, unclassified, ms: Math.round(performance.now() - t0) })
}

onmessage = async (e: MessageEvent<ToWorker>) => {
  try {
    if (e.data.type === 'open') await open(e.data.file)
    else review(e.data.guid)
  } catch (err) {
    if (err instanceof LogError) {
      post({ type: 'error', code: err.code, line: err.line, pull: err.pull, message: err.message })
    } else {
      post({ type: 'error', code: 'unexpected', message: String(err) })
    }
  }
}
