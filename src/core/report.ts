import { splitLine } from './line.ts'

export interface Pull {
  pull: number
  encounter: string
  kill: boolean
  duration_s: number
}

export interface Report {
  player: string
  guid: string
  pulls: Pull[]
}

export function buildReport(lines: Iterable<string>, playerName: string): Report {
  let guid: string | undefined
  let open: { t: number; name: string } | undefined
  const pulls: Pull[] = []

  for (const line of lines) {
    const { t, fields } = splitLine(line)
    if (guid === undefined && fields.length > 2 && fields[2] === playerName) guid = fields[1]
    if (fields[0] === 'ENCOUNTER_START') {
      open = { t, name: fields[2] }
    } else if (fields[0] === 'ENCOUNTER_END' && open) {
      pulls.push({
        pull: pulls.length + 1,
        encounter: open.name,
        kill: fields[5] === '1',
        duration_s: Math.round((t - open.t) / 100) / 10,
      })
      open = undefined
    }
  }

  if (guid === undefined) throw new Error(`player not found in log: ${playerName}`)
  return { player: playerName, guid, pulls }
}
