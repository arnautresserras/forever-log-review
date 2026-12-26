import { describe, expect, it, vi } from 'vitest'
import { specs } from '../rules.ts'
import type { Client, Kill } from './api.ts'
import type { CastTimeline, ComparableSpec, Side } from './compare.ts'
import { toFacts } from './facts.ts'
import { createSession, type SessionState, type Target } from './session.ts'

const spec = specs['deep-sub'] as ComparableSpec
const ME = 1
const BOSS = 2
const HEMORRHAGE = 16511
const SUBTLETY = 105740
const ASSASSINATION = 105709

/** A two-minute kill by `name`, with `casts` Hemorrhages. */
function madeKill(name: string, casts = 4, node = SUBTLETY): Kill {
  const on = { sourceID: ME, targetID: BOSS, abilityGameID: HEMORRHAGE }
  return {
    reportStart: 0,
    fight: { id: 1, encounterID: 9001, name: 'Test Boss', startTime: 100_000, endTime: 220_000, kill: true, friendlyPlayers: [1, 11, 12, 13, 14, 15] },
    actors: [[ME, name, 'Player'], [BOSS, 'Test Boss', 'NPC']].map(([id, actor, type]) =>
      ({ id: id as number, name: actor as string, type: type as string, subType: '', server: null, petOwner: null })),
    abilities: [{ gameID: HEMORRHAGE, name: 'Hemorrhage' }],
    player: ME,
    raidEvents: [],
    events: [
      { timestamp: 100_000, type: 'combatantinfo', sourceID: ME, talentTree: [{ id: 5, nodeID: node, rank: 3 }] },
      { timestamp: 100_000, type: 'damage', ...on, amount: 1000 },
      ...Array.from({ length: casts }, (_, i) => ({
        timestamp: 101_000 + i * 1000, type: 'cast', ...on, resourceActor: 1, classResources: [{ type: 3, amount: 50, max: 100 }],
      })),
    ],
  }
}

function target(key = 'pull-1', pull: Partial<Side['pull']> = {}): Target {
  const { facts, guid } = toFacts(madeKill('Test Rogue', 2), spec.rules.spec.compare.wcl)
  const side = {
    pull: { ...spec.buildReport(facts, guid, spec.rules).pulls[0], ...pull },
    timeline: spec.buildTimelines(facts, guid, spec.rules)[0] as CastTimeline,
  }
  return { key, player: 'Test-Rogue-Realm-EU', side, spec }
}

const entry = (n: number, seconds = 120) => ({
  name: `Other ${n}`, class: 'Rogue', spec: 'Subtlety', amount: 1000, duration: seconds * 1000, startTime: 1_700_000_000_000,
  report: { code: `CODE${n}`, fightID: 1, startTime: 0 }, server: { id: 1, name: 'Realm', region: 'EU' }, bracketData: 60,
})
const five = [1, 2, 3, 4, 5].map((n) => entry(n))
const short = Array.from({ length: 100 }, (_, i) => entry(100 + i, 30))

interface Sent { encounter?: number; class?: string; spec?: string; page?: number; code?: string; start?: number }
type Answer = () => Response | Promise<Response>
const ok = (data: unknown) => Response.json({ data })
const status = (code: number): Answer => () => Response.json({}, { status: code })
const privateReport: Answer = () => Response.json({ errors: [{ message: 'You do not have permission to view this report.' }] })

const nameOf = (s: Sent) =>
  s.page !== undefined ? `page ${s.page}` : `${s.start === undefined ? 'fight' : `events ${s.start}`} ${s.code}`

/** Warcraft Logs with these ranking pages. A kill's events come in two pages. `odd` answers a request, by name, until deleted. */
function fake(pages: unknown[][], kills: Record<string, Kill> = {}) {
  const sent: Sent[] = []
  const inits: RequestInit[] = []
  const odd = new Map<string, Answer>()
  const fetch = async (_: unknown, init?: RequestInit) => {
    const s = JSON.parse(String(init?.body)).variables as Sent
    sent.push(s)
    inits.push(init as RequestInit)
    const answer = odd.get(nameOf(s))
    if (answer) return answer()
    if (s.page !== undefined) {
      const rankings = pages[s.page - 1]
      return ok({ worldData: { encounter: { characterRankings: { count: rankings.length, hasMorePages: s.page < pages.length, rankings } } } })
    }
    const code = s.code as string
    const { reportStart, fight, actors, abilities, events } = kills[code] ?? madeKill(code.replace('CODE', 'Other '))
    if (s.start === undefined) {
      return ok({ reportData: { report: { startTime: reportStart, fights: [fight], masterData: { actors, abilities } } } })
    }
    const first = s.start === fight.startTime
    return ok({ reportData: { report: { events: {
      data: events.filter((e) => (e.timestamp < 102_000) === first), nextPageTimestamp: first ? 102_000 : null,
    } } } })
  }
  const login = {
    client: vi.fn((): Client | null => ({ fetch: fetch as typeof globalThis.fetch, token: 'test-token' })),
    logout: vi.fn(),
  }
  const session = createSession(login)
  return { session, login, sent, inits, odd, names: () => sent.map(nameOf) }
}

type Done = Extract<SessionState, { step: 'done' }>
const done = (state: SessionState): Done => {
  expect(state.step).toBe('done')
  return state as Done
}
const ranksOf = (state: SessionState) => done(state).kills.map((k) => k.pick.rank)

describe('a comparison', () => {
  it('of 5 kills goes from idle through ranks and kills to done', async () => {
    const { session, inits } = fake([short, five])
    const seen: SessionState[] = []
    session.subscribe(() => seen.push(session.state('pull-1')))
    expect(session.state('pull-1')).toEqual({ step: 'idle' })
    await session.start(target())

    expect(seen.slice(0, -1)).toEqual([
      { step: 'ranks', read: 0, found: 0 },
      { step: 'ranks', read: 100, found: 0 },
      ...[1, 2, 3, 4, 5].map((n) => ({ step: 'kills', n, of: 5 })),
    ])
    const state = done(session.state('pull-1'))
    expect(seen.at(-1)).toBe(state)
    expect(state.read).toBe(105)
    expect(state.kills.map((k) => k.pick.name)).toEqual(['Other 1', 'Other 2', 'Other 3', 'Other 4', 'Other 5'])
    expect(state.kills[0].pull.casts).toEqual({ Hemorrhage: 4 })
    expect(state.kills[0].timeline.casts).toHaveLength(4)
    const row = state.rows.find((r) => r.key === 'Hemorrhage')
    expect(row).toMatchObject({ pull: 1, median: 2, kills: 5 })
    expect(state.notes.every((n) => state.rows.includes(n.row))).toBe(true)
    expect(inits.every((i) => i.cache === 'no-store')).toBe(true)
  })

  it('of 3 kills, when no more match', async () => {
    const { session } = fake([five.slice(0, 3)])
    await session.start(target())
    expect(ranksOf(session.state('pull-1'))).toEqual([1, 2, 3])
  })

  it('is none when no kill matches', async () => {
    const { session } = fake([short])
    await session.start(target())
    expect(session.state('pull-1')).toEqual({ step: 'none', read: 100 })
  })

  it('drops a refused kill and one of another build, and keeps each pick with its own kill', async () => {
    const { session, odd } = fake([five], {
      CODE3: madeKill('Other 3', 4, ASSASSINATION),
      CODE4: madeKill('Other 4', 9),
    })
    odd.set('fight CODE1', privateReport)
    odd.set('events 102000 CODE2', privateReport)
    await session.start(target())
    const { kills, rows } = done(session.state('pull-1'))
    expect(kills.map((k) => [k.pick.rank, k.pull.casts.Hemorrhage])).toEqual([[4, 9], [5, 4]])
    expect(rows.find((r) => r.key === 'Hemorrhage')).toMatchObject({ kills: 2 })
  })

  it('is none when every kill is dropped', async () => {
    const { session, odd } = fake([five.slice(0, 2)], { CODE2: madeKill('Other 2', 4, ASSASSINATION) })
    odd.set('fight CODE1', privateReport)
    await session.start(target())
    expect(session.state('pull-1')).toEqual({ step: 'none', read: 2 })
  })

  it('uses the Warcraft Logs ID of Onyxia, and the log\'s for any other boss', async () => {
    const { session, sent } = fake([short])
    await session.start(target('onyxia', { encounter_id: '1084', encounter: 'Onyxia' }))
    await session.start(target('other', { encounter_id: '3491', encounter: 'Chillhowl' }))
    expect(sent.map((s) => s.encounter)).toEqual([251084, 3491])
  })
})

describe('a failure', () => {
  // Each request fails once; the retry repeats that one and no other.
  it.each(['page 2', 'fight CODE3', 'events 102000 CODE3'])('at the limit in "%s", then goes on from there', async (at) => {
    const { session, odd, names } = fake([short, five])
    odd.set('fight CODE2', privateReport)
    odd.set(at, status(429))
    await session.start(target())
    expect(session.state('pull-1')).toEqual({ step: 'failed', code: 'limit' })
    expect(names().at(-1)).toBe(at)

    odd.delete(at)
    await session.start(target())
    expect(ranksOf(session.state('pull-1'))).toEqual([101, 103, 104, 105])
    const count = new Map<string, number>()
    for (const n of names()) count.set(n, (count.get(n) ?? 0) + 1)
    expect([...count].filter(([, n]) => n > 1)).toEqual([[at, 2]])
    expect(done(session.state('pull-1')).kills[1].pull.casts).toEqual({ Hemorrhage: 4 })
  })

  const nulls = (at: string, data: unknown): [string, string, Answer, string] => [`a null in ${at}`, at, () => ok(data), 'unavailable']
  const event = (events: unknown) => ({ reportData: { report: { events } } })
  it.each<[string, string, Answer, string]>([
    ['a 401', 'page 1', status(401), 'auth'],
    ['a 401 in a kill', 'fight CODE1', status(401), 'auth'],
    ['no answer', 'page 1', () => { throw new TypeError('Failed to fetch') }, 'unavailable'],
    ['a 404 in a kill', 'fight CODE1', status(404), 'unavailable'],
    ['refused rankings', 'page 1', () => ok({ worldData: { encounter: null } }), 'unavailable'],
    nulls('page 1', { worldData: null }),
    nulls('page 1', { worldData: { encounter: { characterRankings: null } } }),
    nulls('page 1', { worldData: { encounter: { characterRankings: { hasMorePages: false, rankings: null } } } }),
    nulls('page 1', { worldData: { encounter: { characterRankings: { hasMorePages: false, rankings: [null] } } } }),
    nulls('page 1', { worldData: { encounter: { characterRankings: { hasMorePages: false, rankings: [{ ...entry(1), report: null }] } } } }),
    nulls('fight CODE1', { reportData: null }),
    nulls('fight CODE1', { reportData: { report: { startTime: 0, fights: null, masterData: null } } }),
    nulls('fight CODE1', { reportData: { report: { startTime: 0, fights: [madeKill('Other 1').fight], masterData: null } } }),
    nulls('fight CODE1', { reportData: { report: {
      startTime: 0, fights: [madeKill('Other 1').fight], masterData: { actors: madeKill('Other 1').actors, abilities: [null] },
    } } }),
    ['errors that are no list', 'fight CODE1', () => Response.json({ errors: 'Internal error' }), 'unavailable'],
    nulls('events 100000 CODE1', event(null)),
    nulls('events 100000 CODE1', event({ data: null, nextPageTimestamp: null })),
    nulls('events 100000 CODE1', event({ data: [null], nextPageTimestamp: null })),
    nulls('events 100000 CODE1', event({ data: [] })),
  ])('%s: "%s"', async (_, at, answer, code) => {
    const { session, odd } = fake([five])
    odd.set(at, answer)
    await session.start(target())
    expect(session.state('pull-1')).toEqual({ step: 'failed', code })
    odd.delete(at)
    await session.start(target())
    expect(ranksOf(session.state('pull-1'))).toEqual([1, 2, 3, 4, 5])
  })

  it('without a login is auth, and sends nothing', async () => {
    const { session, login, sent } = fake([five])
    login.client.mockReturnValue(null)
    await session.start(target())
    expect(session.state('pull-1')).toEqual({ step: 'failed', code: 'auth' })
    expect(sent).toEqual([])
  })
})

describe('the session', () => {
  it('ignores a double click, and a click on a compared pull', async () => {
    const { session, sent } = fake([five])
    await Promise.all([session.start(target()), session.start(target())])
    const state = done(session.state('pull-1'))
    expect(sent).toHaveLength(1 + 5 * 3)
    await session.start(target())
    expect(session.state('pull-1')).toBe(state)
    expect(sent).toHaveLength(1 + 5 * 3)
  })

  it('reads no page twice for a second pull on the same boss', async () => {
    const { session, names } = fake([short, five])
    await session.start(target('pull-1'))
    await session.start(target('pull-2'))
    expect(done(session.state('pull-2')).read).toBe(105)
    expect(names().filter((n) => n.startsWith('page'))).toEqual(['page 1', 'page 2'])
  })

  it('reads the rankings of each spec on one boss', async () => {
    const { session, sent } = fake([five])
    const { compare } = spec.rules.spec
    const wcl = { ...compare.wcl, class: 'Testclass', spec: 'Testspec' }
    const other: ComparableSpec = { ...spec, rules: { ...spec.rules, spec: { ...spec.rules.spec, compare: { ...compare, wcl } } } }
    await session.start(target('pull-1'))
    await session.start({ ...target('pull-2'), spec: other })
    done(session.state('pull-2'))
    expect(sent.filter((s) => s.page !== undefined)).toEqual([
      { encounter: 9001, class: 'Rogue', spec: 'Subtlety', page: 1 },
      { encounter: 9001, class: 'Testclass', spec: 'Testspec', page: 1 },
    ])
  })

  it('stops the running comparison when another pull starts', async () => {
    const { session, odd, sent } = fake([five])
    let answer: (r: Response) => void = () => {}
    odd.set('fight CODE1', () => new Promise((resolve) => { answer = resolve }))
    const first = session.start(target('pull-1'))
    await vi.waitFor(() => expect(sent).toHaveLength(2))
    odd.delete('fight CODE1')
    await session.start(target('pull-2'))
    answer(Response.json({}, { status: 429 }))
    await first
    expect(session.state('pull-1')).toEqual({ step: 'idle' })
    done(session.state('pull-2'))
  })

  it.each(['page 1', 'fight CODE1'])('stops and forgets everything on a log out during "%s"', async (at) => {
    const { session, login, odd, names, inits } = fake([five])
    await session.start(target('pull-0', { encounter_id: '9002' }))
    let answer = () => {}
    odd.set(at, () => new Promise((resolve) => { answer = () => resolve(ok({ worldData: { encounter: null } })) }))
    const running = session.start(target())
    await vi.waitFor(() => expect(names().at(-1)).toBe(at))
    const changed = vi.fn()
    session.subscribe(changed)
    session.logout()
    expect(login.logout).toHaveBeenCalledOnce()
    expect(inits.at(-1)?.signal?.aborted).toBe(true)
    answer()
    await running
    expect(changed).toHaveBeenCalledOnce()
    expect(session.state('pull-0')).toEqual({ step: 'idle' })
    expect(session.state('pull-1')).toEqual({ step: 'idle' })

    odd.delete(at)
    const before = names().length
    await session.start(target())
    done(session.state('pull-1'))
    expect(names().slice(before)).toHaveLength(1 + 5 * 3)
  })

  it('tells a listener nothing after it stops listening', async () => {
    const { session } = fake([five])
    const heard = vi.fn()
    session.subscribe(heard)()
    await session.start(target())
    expect(heard).not.toHaveBeenCalled()
  })
})
