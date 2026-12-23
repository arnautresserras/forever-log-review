import { detectPlayers, type Player } from './core/build.ts'
import { createParser, LogError, type Facts, type LogErrorCode } from './core/parse.ts'
import { buildReview, noRaidPulls, type FileReview, type LeftOutPull } from './review.ts'
import { specs } from './rules.ts'

export type ToWorker = { type: 'open'; file: File } | { type: 'review'; guid: string; spec: string }

export type FromWorker =
  | { type: 'progress'; bytes: number; total: number }
  | { type: 'players'; players: Player[]; noRaid?: LeftOutPull[] }
  | ({ type: 'review'; ms: number; spec: string } & FileReview)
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
  const all = Object.values(specs)
  const minRaidSize = Math.min(...all.map((s) => s.rules.spec.pulls.min_raid_size))
  post({ type: 'players', players: detectPlayers(facts, all), noRaid: noRaidPulls(facts, minRaidSize) })
}

// Every night of the file, without findings: the page slices a night and builds them (plan 009 D5).
function review(guid: string, spec: string): void {
  const t0 = performance.now()
  const payload = buildReview(facts as Facts, guid, specs[spec])
  post({ type: 'review', ...payload, spec, ms: Math.round(performance.now() - t0) })
}

onmessage = async (e: MessageEvent<ToWorker>) => {
  try {
    if (e.data.type === 'open') await open(e.data.file)
    else review(e.data.guid, e.data.spec)
  } catch (err) {
    if (err instanceof LogError) {
      post({ type: 'error', code: err.code, line: err.line, pull: err.pull, message: err.message })
    } else {
      post({ type: 'error', code: 'unexpected', message: String(err) })
    }
  }
}
