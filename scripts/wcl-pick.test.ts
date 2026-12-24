import { describe, expect, it } from 'vitest'
import type { Ranking, RankingsPage } from '../src/wcl/api.ts'
import { pickKills } from '../src/wcl/pick.ts'

const PULL = { player: 'Test-Rogue-Realm-EU', duration_s: 167.4, kill: true }

let n = 0
const entry = (seconds: number, name = `Other ${++n}`, server = 'Realm', region = 'EU'): Ranking => ({
  name, class: 'Rogue', spec: 'Subtlety', amount: 1000, duration: Math.round(seconds * 1000), startTime: 1_700_000_000_000,
  report: { code: `CODE${name}`, fightID: 4, startTime: 1_699_999_000_000 }, server: { id: 1, name: server, region }, bracketData: 60,
})
const short = (count: number) => Array.from({ length: count }, () => entry(60))

/** Serves the pages in order and records which were asked for. */
function pages(...lists: Ranking[][]) {
  const asked: number[] = []
  const next = async (page: number): Promise<RankingsPage> => {
    asked.push(page)
    const rankings = lists[page - 1]
    if (!rankings) throw new Error('asked past the last page')
    return { count: rankings.length, hasMorePages: page < lists.length, rankings }
  }
  return { next, asked }
}

describe('pickKills', () => {
  it('finds a match on a later page and gives it its overall rank', async () => {
    const { next } = pages(short(100), [...short(3), entry(170, 'Late Match', 'Far', 'US')])
    expect(await pickKills(next, PULL)).toEqual({
      picks: [{
        rank: 104, name: 'Late Match', server: 'Far', region: 'US', startTime: 1_700_000_000_000, duration_s: 170,
        code: 'CODELate Match', fightID: 4,
      }],
      read: 104,
    })
  })

  it('takes a kill exactly 15% off and none further', async () => {
    const { next } = pages([entry(142.289), entry(142.29), entry(192.51), entry(192.511)])
    expect((await pickKills(next, PULL)).picks.map((p) => p.rank)).toEqual([2, 3])
  })

  it('stops at 5 matches without asking for another page', async () => {
    const { next, asked } = pages(Array.from({ length: 7 }, () => entry(167)), short(5))
    const { picks, read } = await pickKills(next, PULL)
    expect(picks.map((p) => p.rank)).toEqual([1, 2, 3, 4, 5])
    expect(read).toBe(5)
    expect(asked).toEqual([1])
  })

  it('gives fewer than 5 when the pages run out, and none when nothing matches', async () => {
    const few = await pickKills(pages([entry(167), ...short(9)], [entry(168)]).next, PULL)
    expect(few.picks).toHaveLength(2)
    expect(few.read).toBe(11)
    expect(await pickKills(pages(short(4)).next, PULL)).toEqual({ picks: [], read: 4 })
  })

  it('stops at rank 2,000', async () => {
    const lists = Array.from({ length: 21 }, () => short(100))
    lists[19][99] = entry(167, 'Rank 2000')
    lists[20][0] = entry(167, 'Rank 2001')
    const { next, asked } = pages(...lists)
    const { picks, read } = await pickKills(next, PULL)
    expect(picks.map((p) => p.name)).toEqual(['Rank 2000'])
    expect(read).toBe(2000)
    expect(asked).toHaveLength(20)
  })

  it('takes for a wipe the kills at least as long', async () => {
    const { next } = pages([entry(167.399), entry(167.4), entry(500)])
    expect((await pickKills(next, { ...PULL, kill: false })).picks.map((p) => p.rank)).toEqual([2, 3])
  })

  it('skips a hidden entry, which has no server, and still counts its rank', async () => {
    const hidden: Ranking = { ...entry(167), server: undefined, hidden: true }
    expect(await pickKills(pages([hidden, entry(167)]).next, PULL)).toMatchObject({ picks: [{ rank: 2 }], read: 2 })
  })

  it('skips the reviewed player and a player already picked, not a namesake elsewhere', async () => {
    const { next } = pages([
      entry(167, 'Test Rogue'), entry(167, 'Twice'), entry(168, 'Twice'),
      entry(167, 'Test Rogue', 'Realm', 'US'), entry(167, 'Twice', 'Far'),
    ])
    expect((await pickKills(next, PULL)).picks.map((p) => p.rank)).toEqual([2, 4, 5])
  })
})
