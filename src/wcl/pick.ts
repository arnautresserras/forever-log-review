// Which ranked kills a pull is compared with (plan 015 D3, D4).
import type { Ranking, RankingsPage } from './api.ts'

export const WANTED = 5
const MAX_RANK = 2000
// How far a kill's length may be from the pull's, as a % of the pull's.
const LENGTH_PCT = 15

/** The pull to compare. `player` is the combat log's name, `First-Last-Server-Region`. */
export interface Reviewed { player: string; duration_s: number; kill: boolean }

export interface Pick {
  rank: number
  name: string
  server: string
  region: string
  /** Unix milliseconds. */
  startTime: number
  duration_s: number
  code: string
  fightID: number
}

const who = (name: string, server: string, region: string) => [name, server, region].join('|').toLowerCase()

// Warcraft Logs writes the log's First-Last-Server-Region as `First Last` on `Server`.
function reviewedKey(player: string): string {
  const parts = player.split('-')
  const [server, region] = parts.slice(-2)
  return who(parts.slice(0, -2).join(' '), server, region)
}

/** Reads ranking pages, from 1, until it has 5 kills, reaches rank 2,000 or runs out. `read` is how many ranks it looked at.
 *  `onPage` hears the ranks read and kills found so far, before each page but the first. */
export async function pickKills(
  nextPage: (page: number) => Promise<RankingsPage>, pull: Reviewed, onPage?: (read: number, found: number) => void,
): Promise<{ picks: Pick[]; read: number }> {
  // Whole milliseconds, so a kill exactly 15% off matches.
  const length = Math.round(pull.duration_s * 1000)
  const matches = (r: Ranking) =>
    pull.kill ? Math.abs(r.duration - length) * 100 <= length * LENGTH_PCT : r.duration >= length

  const seen = new Set([reviewedKey(pull.player)])
  const picks: Pick[] = []
  let read = 0
  for (let page = 1; ; page++) {
    const { rankings, hasMorePages } = await nextPage(page)
    for (const r of rankings) {
      read++
      // A hidden entry names no player, so its kill can't be fetched.
      if (r.server && !r.hidden && matches(r)) {
        const { name: server, region } = r.server
        const key = who(r.name, server, region)
        if (!seen.has(key)) {
          seen.add(key)
          picks.push({
            rank: read, name: r.name, server, region,
            startTime: r.startTime, duration_s: r.duration / 1000, code: r.report.code, fightID: r.report.fightID,
          })
        }
      }
      if (picks.length === WANTED || read === MAX_RANK) return { picks, read }
    }
    if (!hasMorePages) return { picks, read }
    onPage?.(read, picks.length)
  }
}
