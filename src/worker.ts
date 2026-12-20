import { createParser, detectRogues, LogError, type Facts, type LogErrorCode } from './core/parse.ts'
import { selectPulls } from './core/pull.ts'
import { unclassifiedAbilities, type UnclassifiedEncounter } from './core/unclassified.ts'
import { buildFindings, type Finding } from './specs/deep-sub/findings.ts'
import { rules } from './rules.ts'
import { buildReport, type Report } from './specs/deep-sub/report.ts'
import { buildTimelines, type Timeline } from './specs/deep-sub/timeline.ts'

export type ToWorker = { type: 'open'; file: File } | { type: 'review'; guid: string }

export type FromWorker =
  | { type: 'progress'; bytes: number; total: number }
  | { type: 'rogues'; rogues: { guid: string; name: string }[]; startedAt?: number }
  | {
      type: 'review'
      report: Report
      timelines: Timeline[]
      starts: number[]
      findings: Finding[]
      unclassified: UnclassifiedEncounter[]
      ms: number
    }
  | { type: 'error'; code: LogErrorCode | 'unexpected'; line?: number; pull?: number; message: string }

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
  post({ type: 'rogues', rogues: detectRogues(facts, rules.spec.detect_spells, rules.spec.pulls.min_raid_size), startedAt: facts.encounters[0]?.start })
}

function review(guid: string): void {
  const t0 = performance.now()
  const report = buildReport(facts as Facts, guid, rules)
  const timelines = buildTimelines(facts as Facts, guid, rules)
  const findings = buildFindings(report, rules)
  const { pulls } = selectPulls(facts as Facts, guid, rules.spec.pulls.min_raid_size)
  const unclassified = unclassifiedAbilities(facts as Facts, pulls, rules.encounters)
  // One start per reviewed pull, as toRecords pairs them (plan 009 D4).
  const starts = pulls.map((e) => e.start)
  post({ type: 'review', report, timelines, starts, findings, unclassified, ms: Math.round(performance.now() - t0) })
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
