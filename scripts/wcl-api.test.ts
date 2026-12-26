import { describe, expect, it } from 'vitest'
import { fights, kill, noProgress, rankings, WclError, type Client } from '../src/wcl/api.ts'

interface Sent { url: string; headers: Record<string, string>; variables: Record<string, unknown> }

/** Answers each request with the next response and records what was sent. */
function fake(...answers: (Response | Error)[]) {
  const sent: Sent[] = []
  const fetch = async (url: unknown, init?: RequestInit) => {
    sent.push({
      url: String(url),
      headers: init?.headers as Record<string, string>,
      variables: JSON.parse(String(init?.body)).variables,
    })
    const answer = answers.shift()
    if (!answer) throw new Error('unexpected request')
    if (answer instanceof Error) throw answer
    return answer
  }
  return { client: { fetch, token: 'test-token' } as Client, sent }
}

const SPEC = { class: 'Testclass', spec: 'Testspec' }
const ok = (data: unknown) => Response.json({ data })
const ranked = (characterRankings: unknown) => ok({ worldData: { encounter: { characterRankings } } })
const code = (p: Promise<unknown>) => p.then(() => 'no error', (e) => e instanceof WclError ? e.code : e)

const actor = (id: number, name: string) => ({ id, name, type: 'Player', subType: 'Rogue', server: 'Realm', petOwner: null })
const fight = { id: 3, encounterID: 9001, name: 'Test Boss', startTime: 1000, endTime: 9000, kill: true, friendlyPlayers: [7, 8, 9] }
const report = (fights = [fight]) => ok({ reportData: { report: {
  startTime: 1_700_000_000_000,
  fights,
  masterData: {
    actors: [actor(6, 'Testrogue'), actor(7, 'Testrogue'), actor(8, 'Twin'), actor(9, 'Twin')],
    abilities: [{ gameID: 1, name: 'Melee' }],
  },
} } })
const events = (timestamps: number[], nextPageTimestamp: number | null) => ok({ reportData: { report: { events: {
  data: timestamps.map((timestamp) => ({ timestamp, type: 'cast' })), nextPageTimestamp,
} } } })

describe('rankings', () => {
  it('returns the page and sends the query as JSON with the token', async () => {
    const page = { count: 0, hasMorePages: false, rankings: [] }
    const { client, sent } = fake(ranked(page))
    expect(await rankings(client, SPEC, 9001, 2)).toEqual(page)
    expect(sent[0].url).toBe('https://forever.warcraftlogs.com/api/v2/client')
    expect(sent[0].headers).toMatchObject({ accept: 'application/json', authorization: 'Bearer test-token' })
    expect(sent[0].variables).toEqual({ encounter: 9001, class: 'Testclass', spec: 'Testspec', page: 2 })
  })

  it('refuses rankings that come back as { error } with status 200', async () => {
    const { client } = fake(ranked({ error: 'Invalid spec' }))
    await expect(rankings(client, SPEC, 9001, 1)).rejects.toMatchObject({ code: 'refused', message: 'Invalid spec' })
  })

  it('refuses an unknown encounter', async () => {
    expect(await code(rankings(fake(ok({ worldData: { encounter: null } })).client, SPEC, 1, 1))).toBe('refused')
  })
})

describe('fights', () => {
  it('lists the fights of a report and refuses a missing report', async () => {
    expect(await fights(fake(report()).client, 'TESTCODE')).toEqual([fight])
    expect(await code(fights(fake(ok({ reportData: { report: null } })).client, 'TESTCODE'))).toBe('refused')
  })
})

describe('failures', () => {
  it.each<[string, Response | Error, string]>([
    ['status 401', Response.json({ error: 'Unauthenticated.' }, { status: 401 }), 'auth'],
    ['status 429', Response.json({}, { status: 429 }), 'limit'],
    ['status 404 with an HTML body', new Response('<html></html>', { status: 404 }), 'unavailable'],
    ['status 503', Response.json({}, { status: 503 }), 'unavailable'],
    ['status 200 with an HTML body', new Response('<html></html>'), 'unavailable'],
    ['a network failure', new TypeError('fetch failed'), 'unavailable'],
    ['GraphQL errors', Response.json({ errors: [{ message: 'No such report' }] }), 'refused'],
  ])('%s', async (_, answer, expected) => {
    expect(await code(rankings(fake(answer).client, SPEC, 9001, 1))).toBe(expected)
  })
})

describe('kill', () => {
  it('joins two event pages in order', async () => {
    const { client, sent } = fake(report(), events([1000, 2000], 5000), events([5000, 6000], null))
    const k = await kill(client, 'TESTCODE', 3, 'Testrogue', [])
    expect(k.events.map((e) => e.timestamp)).toEqual([1000, 2000, 5000, 6000])
    expect(k).toMatchObject({ player: 7, reportStart: 1_700_000_000_000, fight, abilities: [{ gameID: 1, name: 'Melee' }] })
    expect(sent.slice(1).map((s) => s.variables)).toEqual([
      { code: 'TESTCODE', fight: 3, start: 1000, end: 9000, source: 7 },
      { code: 'TESTCODE', fight: 3, start: 5000, end: 9000, source: 7 },
    ])
  })

  it('takes a report actor ID', async () => {
    expect((await kill(fake(report(), events([], null)).client, 'TESTCODE', 3, 9, [])).player).toBe(9)
  })

  it('refuses a missing fight, a player not in the fight and a name two players share', async () => {
    expect(await code(kill(fake(report([])).client, 'TESTCODE', 4, 'Testrogue', []))).toBe('refused')
    expect(await code(kill(fake(report()).client, 'TESTCODE', 3, 'Nobody', []))).toBe('refused')
    expect(await code(kill(fake(report()).client, 'TESTCODE', 3, 'Twin', []))).toBe('refused')
  })

  describe('with raid spells', () => {
    const on = (timestamp: number, sourceID: number, targetID: number) => ({ timestamp, type: 'damage', abilityGameID: 501, sourceID, targetID })
    const raid = (data: unknown[], nextPageTimestamp: number | null) =>
      ok({ reportData: { report: { events: { data, nextPageTimestamp } } } })

    it('joins two raid-wide pages in order, without the events by and on the player', async () => {
      const { client, sent } = fake(
        report(), events([1000], null),
        raid([on(1000, 8, 20), on(1500, 7, 20), on(2000, 9, 20)], 5000), raid([on(5000, 9, 7), on(6000, 8, 20)], null))
      const k = await kill(client, 'TESTCODE', 3, 'Testrogue', [501, 502])
      expect(k.events.map((e) => e.timestamp)).toEqual([1000])
      expect(k.raidEvents).toEqual([on(1000, 8, 20), on(2000, 9, 20), on(6000, 8, 20)])
      expect(sent.slice(2).map((s) => s.variables)).toEqual([
        { code: 'TESTCODE', fight: 3, start: 1000, end: 9000, filter: 'ability.id IN (501, 502)' },
        { code: 'TESTCODE', fight: 3, start: 5000, end: 9000, filter: 'ability.id IN (501, 502)' },
      ])
    })

    it('goes on after the limit from the raid-wide page that failed', async () => {
      const { client, sent } = fake(
        report(), events([1000], null), raid([on(1000, 8, 20)], 5000), Response.json({}, { status: 429 }),
        raid([on(6000, 8, 20)], null))
      const progress = noProgress()
      expect(await code(kill(client, 'TESTCODE', 3, 'Testrogue', [501], progress))).toBe('limit')
      expect(sent).toHaveLength(4)
      const k = await kill(client, 'TESTCODE', 3, 'Testrogue', [501], progress)
      expect(sent.slice(4).map((s) => s.variables)).toEqual([sent[3].variables])
      expect(k.events.map((e) => e.timestamp)).toEqual([1000])
      expect(k.raidEvents).toEqual([on(1000, 8, 20), on(6000, 8, 20)])
    })
  })

  it('sends no raid-wide request without raid spells', async () => {
    const { client, sent } = fake(report(), events([1000], null))
    expect((await kill(client, 'TESTCODE', 3, 'Testrogue', [])).raidEvents).toEqual([])
    expect(sent).toHaveLength(2)
  })
})
